"use client";
import { Loader2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { api } from "../../app/api";
import type { ActionBuilderForm, ActionCondition, ZabbixAction } from "../../app/api/actions";
import { SEVERITIES } from "../../app/severity";
import { summarizeAction } from "./actionSummary";
import type { ActionData } from "./useActionLookups";

const ANY_SEVERITY = "any";
const ESC_PERIODS = ["5m", "10m", "15m", "30m", "1h", "2h", "4h"];

type StepForm = { userIds: string[]; groupIds: string[]; mediatypeid: string };
type FormState = {
  name: string;
  severity: string; // ANY_SEVERITY or "0".."5"
  severityOp: number; // 5 at least, 0 exactly, 6 at most
  hostGroupIds: string[];
  hostIds: string[];
  first: StepForm;
  escalate: boolean;
  escalation: StepForm;
  escPeriod: string;
  recovery: boolean;
};

const emptyStep = (): StepForm => ({ userIds: [], groupIds: [], mediatypeid: "0" });

const blank = (): FormState => ({
  name: "",
  severity: "3",
  severityOp: 5,
  hostGroupIds: [],
  hostIds: [],
  first: emptyStep(),
  escalate: false,
  escalation: emptyStep(),
  escPeriod: "15m",
  recovery: true,
});

const fromAction = (a: ZabbixAction): FormState => {
  const sev = a.detail.conditions.find((c) => c.type === "severity");
  const toStep = (i: number): StepForm => {
    const s = a.detail.steps[i];
    return s
      ? { userIds: s.user_ids, groupIds: s.group_ids, mediatypeid: s.mediatypeid }
      : emptyStep();
  };
  return {
    name: a.name,
    severity: sev ? sev.value : ANY_SEVERITY,
    severityOp: sev?.operator ?? 5,
    hostGroupIds: a.detail.conditions.filter((c) => c.type === "hostgroup").map((c) => c.value),
    hostIds: a.detail.conditions.filter((c) => c.type === "host").map((c) => c.value),
    first: toStep(0),
    escalate: a.detail.steps.length > 1,
    escalation: toStep(1),
    escPeriod: a.detail.steps.length > 1 ? a.esc_period : "15m",
    recovery: a.detail.recovery_message,
  };
};

const toForm = (f: FormState): ActionBuilderForm => {
  const conditions: ActionCondition[] = [
    ...(f.severity === ANY_SEVERITY
      ? []
      : [{ type: "severity" as const, operator: f.severityOp, value: f.severity }]),
    ...f.hostGroupIds.map((v) => ({ type: "hostgroup" as const, operator: 0, value: v })),
    ...f.hostIds.map((v) => ({ type: "host" as const, operator: 0, value: v })),
  ];
  const step = (s: StepForm) => ({
    user_ids: s.userIds,
    group_ids: s.groupIds,
    mediatypeid: s.mediatypeid,
  });
  return {
    name: f.name.trim(),
    esc_period: f.escalate ? f.escPeriod : "1h",
    conditions,
    steps: f.escalate ? [step(f.first), step(f.escalation)] : [step(f.first)],
    recovery_message: f.recovery,
  };
};

const hasRecipients = (s: StepForm) => s.userIds.length + s.groupIds.length > 0;

// People in a step who have no media that could receive it — they would silently get nothing.
const peopleWithoutMedia = (s: StepForm, data: ActionData): string[] => {
  const ids = new Set(s.userIds);
  for (const g of data.userGroups) {
    if (s.groupIds.includes(g.usrgrpid)) {
      for (const u of g.users) {
        ids.add(u.userid);
      }
    }
  }
  return [...ids]
    .filter((id) => {
      const medias = data.userMedia.find((u) => u.userid === id)?.medias ?? [];
      return !medias.some(
        (m) => m.active === 0 && (s.mediatypeid === "0" || m.mediatypeid === s.mediatypeid),
      );
    })
    .map((id) => data.lookups.users.get(id) ?? `#${id}`);
};

const StepEditor = ({
  step,
  onChange,
  data,
}: {
  step: StepForm;
  onChange: (s: StepForm) => void;
  data: ActionData;
}) => {
  const missing = peopleWithoutMedia(step, data);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label>People</Label>
          <MultiSelect
            placeholder="Choose people…"
            value={step.userIds}
            onChange={(userIds) => onChange({ ...step, userIds })}
            options={data.users.map((u) => ({ value: u.userid, label: u.display }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>User groups</Label>
          <MultiSelect
            placeholder="Choose groups…"
            value={step.groupIds}
            onChange={(groupIds) => onChange({ ...step, groupIds })}
            options={data.userGroups.map((g) => ({ value: g.usrgrpid, label: g.name }))}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Send via</Label>
        <Select
          value={step.mediatypeid}
          onValueChange={(v) => onChange({ ...step, mediatypeid: v })}
        >
          <SelectTrigger aria-label="Send via">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Any channel the person has</SelectItem>
            {data.mediaTypes.map((m) => (
              <SelectItem key={m.mediatypeid} value={m.mediatypeid}>
                {m.name} · {m.type_label}
                {m.status === 1 ? " (disabled)" : ""}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {missing.length > 0 && (
        <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-xs text-warning">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            No matching media for <strong>{missing.join(", ")}</strong> — they won't receive this.
            Add it under{" "}
            <Link href="/zabbix-access/media" className="underline">
              Zabbix access → Notification media
            </Link>
            .
          </span>
        </div>
      )}
    </div>
  );
};

export const ActionBuilderDialog = ({
  open,
  editing,
  data,
  onClose,
  onSaved,
  showToast,
}: {
  open: boolean;
  editing: ZabbixAction | null;
  data: ActionData;
  onClose: () => void;
  onSaved: () => void;
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [form, setForm] = useState<FormState>(blank);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setForm(editing ? fromAction(editing) : blank());
    }
  }, [open, editing]);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));
  const built = useMemo(() => toForm(form), [form]);
  const summary = summarizeAction(
    {
      conditions: built.conditions,
      steps: built.steps.map((s, i) => ({ ...s, step_from: i + 1, step_to: i + 1 })),
      recovery_message: built.recovery_message,
      simple: true,
      reasons: [],
    },
    form.escPeriod,
    data.lookups,
  );
  const valid =
    form.name.trim() !== "" &&
    hasRecipients(form.first) &&
    (!form.escalate || hasRecipients(form.escalation));

  const save = async () => {
    setSaving(true);
    try {
      if (editing) {
        await api.updateBuiltAction(editing.actionid, built);
      } else {
        await api.createBuiltAction(built);
      }
      showToast(editing ? "Action updated." : "Action created.", "success");
      onSaved();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit trigger action" : "Create trigger action"}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <Label>Name *</Label>
            <Input value={form.name} onChange={(e) => set({ name: e.target.value })} />
          </div>

          <section className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-text">When</p>
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label>Problem severity</Label>
                <div className="flex gap-2">
                  <Select
                    value={String(form.severityOp)}
                    onValueChange={(v) => set({ severityOp: Number(v) })}
                    disabled={form.severity === ANY_SEVERITY}
                  >
                    <SelectTrigger aria-label="Severity match" className="w-[130px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="5">at least</SelectItem>
                      <SelectItem value="0">exactly</SelectItem>
                      <SelectItem value="6">at most</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={form.severity} onValueChange={(v) => set({ severity: v })}>
                    <SelectTrigger aria-label="Severity" className="w-[170px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={ANY_SEVERITY}>Any severity</SelectItem>
                      {SEVERITIES.map((s) => (
                        <SelectItem key={s.value} value={String(s.value)}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label>Only on hosts in these groups (optional)</Label>
                <MultiSelect
                  placeholder="Any host group"
                  value={form.hostGroupIds}
                  onChange={(hostGroupIds) => set({ hostGroupIds })}
                  options={data.hostGroups.map((g) => ({ value: g.groupid, label: g.name }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Only on these hosts (optional)</Label>
                <MultiSelect
                  placeholder="Any host"
                  value={form.hostIds}
                  onChange={(hostIds) => set({ hostIds })}
                  options={data.hosts.map((h) => ({ value: h.hostid, label: h.host }))}
                />
              </div>
            </div>
            <p className="text-xs text-text-faint">
              Choosing both groups and hosts means a problem must match one of each.
            </p>
          </section>

          <section className="flex flex-col gap-3">
            <p className="text-sm font-semibold text-text">Notify straight away</p>
            <StepEditor step={form.first} onChange={(first) => set({ first })} data={data} />
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Switch
                id="esc-switch"
                checked={form.escalate}
                onCheckedChange={(escalate) => set({ escalate })}
              />
              <Label htmlFor="esc-switch">If it's still unresolved, also notify someone else</Label>
            </div>
            {form.escalate && (
              <>
                <div className="flex items-center gap-2 text-sm text-text-muted">
                  After
                  <Select value={form.escPeriod} onValueChange={(v) => set({ escPeriod: v })}>
                    <SelectTrigger aria-label="Escalate after" className="w-[100px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ESC_PERIODS.map((p) => (
                        <SelectItem key={p} value={p}>
                          {p}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <StepEditor
                  step={form.escalation}
                  onChange={(escalation) => set({ escalation })}
                  data={data}
                />
              </>
            )}
          </section>

          <div className="flex items-center gap-2">
            <Switch
              id="recovery-switch"
              checked={form.recovery}
              onCheckedChange={(recovery) => set({ recovery })}
            />
            <Label htmlFor="recovery-switch">Send a message when the problem is resolved</Label>
          </div>

          <div className="rounded-[var(--radius-md)] border border-border bg-surface-raised p-3">
            <p className="text-xs font-semibold text-text-muted">What this will do</p>
            <p className="mt-1 text-sm text-text">{summary}</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving || !valid}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : editing ? "Save" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
