"use client";
import { Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import { useRefreshTick } from "../../app/context/RefreshContext";
import {
  defaultSchedule,
  ScheduleFields,
  type ScheduleForm,
  scheduleError,
  scheduleToPayload,
} from "./ScheduleFields";
import { ConfirmDelete, fmtTs, type HostGroup, type Maintenance, SectionHeader } from "./shared";

type MaintState = "active" | "recurring" | "upcoming" | "finished";

const stateOf = (m: Maintenance, now: number): MaintState => {
  if (m.active_till < now) {
    return "finished";
  }
  if (m.active_since > now) {
    return "upcoming";
  }
  return m.recurring ? "recurring" : "active";
};

const STATE_ORDER: Record<MaintState, number> = {
  active: 0,
  recurring: 1,
  upcoming: 2,
  finished: 3,
};

const relative = (seconds: number): string => {
  const s = Math.abs(seconds);
  if (s < 3600) {
    return `${Math.max(1, Math.round(s / 60))} min`;
  }
  if (s < 86400) {
    return `${Math.round(s / 3600)} h`;
  }
  return `${Math.round(s / 86400)} d`;
};

const StateChip = ({ m, now }: { m: Maintenance; now: number }) => {
  const state = stateOf(m, now);
  const label: Record<MaintState, string> = {
    active: "Active now",
    recurring: "Recurring",
    upcoming: `Starts in ${relative(m.active_since - now)}`,
    finished: "Finished",
  };
  const dot: Record<MaintState, string> = {
    active: "var(--ov-success)",
    recurring: "var(--ov-info)",
    upcoming: "var(--ov-warning)",
    finished: "var(--ov-text-faint)",
  };
  const detail: Record<MaintState, string> = {
    active: `Alerts for its hosts are held back. Ends in ${relative(m.active_till - now)}.`,
    recurring:
      "Repeats on a schedule between these dates, so it may or may not be in effect right now.",
    upcoming: "Not started yet.",
    finished: "Over — nothing is held back any more.",
  };
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex cursor-default items-center gap-1.5 whitespace-nowrap text-xs font-medium text-text">
          <span className="size-2 rounded-full" style={{ backgroundColor: dot[state] }} />
          {label[state]}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-[240px]">{detail[state]}</TooltipContent>
    </Tooltip>
  );
};

export const MaintenanceTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [items, setItems] = useState<Maintenance[]>([]);
  const [hostGroups, setHostGroups] = useState<HostGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Maintenance | null>(null);
  const [showFinished, setShowFinished] = useState(false);
  const tick = useRefreshTick();
  const now = Math.floor(Date.now() / 1000);

  const nowIso = () => new Date(Date.now() + 60000).toISOString().slice(0, 16);
  const laterIso = () => new Date(Date.now() + 3600000).toISOString().slice(0, 16);

  const [form, setForm] = useState({
    name: "",
    maintenance_type: 0,
    active_since_str: nowIso(),
    active_till_str: laterIso(),
    groupids: [] as string[],
    description: "",
  });
  const [schedule, setSchedule] = useState<ScheduleForm>(defaultSchedule());
  const scheduleProblem = scheduleError(schedule);
  // A repeating schedule runs inside the date range, so a one-hour default range would end it at once.
  const changeSchedule = (next: ScheduleForm) => {
    if (schedule.kind === "once" && next.kind !== "once") {
      const year = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 16);
      setForm((f) => ({ ...f, active_till_str: year }));
    }
    setSchedule(next);
  };

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [mr, gr] = await Promise.all([api.listMaintenances(), api.listHostGroups()]);
        setItems(mr.maintenances);
        setHostGroups(gr.groups);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  const finishedCount = items.filter((m) => stateOf(m, now) === "finished").length;
  const visible = items
    .filter((m) => showFinished || stateOf(m, now) !== "finished")
    .sort(
      (a, b) =>
        STATE_ORDER[stateOf(a, now)] - STATE_ORDER[stateOf(b, now)] ||
        (stateOf(a, now) === "finished"
          ? b.active_till - a.active_till
          : a.active_since - b.active_since),
    );

  useEffect(() => {
    void load();
  }, [load]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const onSave = async () => {
    setSaving(true);
    try {
      const since = Math.floor(new Date(form.active_since_str).getTime() / 1000);
      const till = Math.floor(new Date(form.active_till_str).getTime() / 1000);
      await api.createMaintenance({
        name: form.name,
        maintenance_type: form.maintenance_type,
        active_since: since,
        active_till: till,
        groupids: form.groupids,
        description: form.description,
        schedule: scheduleToPayload(schedule),
      });
      showToast("Maintenance created.", "success");
      setAddOpen(false);
      setSchedule(defaultSchedule());
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await api.deleteMaintenance(deleteTarget.maintenanceid);
      showToast("Maintenance deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <SectionHeader
        title="Maintenance Windows"
        description="Schedule maintenance periods to suppress alerts during planned downtime."
        count={items.length}
        loading={loading}
        onRefresh={load}
        onAdd={() => {
          setForm({
            name: "",
            maintenance_type: 0,
            active_since_str: nowIso(),
            active_till_str: laterIso(),
            groupids: [],
            description: "",
          });
          setAddOpen(true);
        }}
      />
      {finishedCount > 0 && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            aria-pressed={showFinished}
            onClick={() => setShowFinished((v) => !v)}
            className={cn(
              "cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              showFinished
                ? "border-accent bg-accent-soft text-accent"
                : "border-border text-text-muted hover:bg-surface-raised",
            )}
          >
            Show finished ({finishedCount})
          </button>
        </div>
      )}
      <div className="ov-scrollbar max-h-[480px] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Active from</TableHead>
              <TableHead>Active till</TableHead>
              <TableHead>Scope</TableHead>
              <TableHead className="w-[60px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 && !loading ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="py-4 text-text-muted">
                  {items.length === 0
                    ? "No maintenances found."
                    : "No current or upcoming maintenance windows."}
                </TableCell>
              </TableRow>
            ) : (
              visible.map((m) => (
                <TableRow key={m.maintenanceid}>
                  <TableCell className="font-medium">{m.name}</TableCell>
                  <TableCell>
                    <StateChip m={m} now={now} />
                  </TableCell>
                  <TableCell>
                    <Badge variant={m.maintenance_type === "0" ? "info" : "warning"}>
                      {m.maintenance_type === "0" ? "With data" : "No data"}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{fmtTs(m.active_since)}</TableCell>
                  <TableCell className="whitespace-nowrap">{fmtTs(m.active_till)}</TableCell>
                  <TableCell className="text-xs text-text-muted">
                    {[...m.hosts.map((h) => h.name), ...m.groups.map((g) => g.name)].join(", ") ||
                      "—"}
                  </TableCell>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Delete ${m.name}`}
                          onClick={() => setDeleteTarget(m)}
                          className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                        >
                          <Trash2 className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create maintenance</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Type</Label>
              <Select
                value={String(form.maintenance_type)}
                onValueChange={(v) => setForm((f) => ({ ...f, maintenance_type: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">With data collection</SelectItem>
                  <SelectItem value="1">No data collection</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <ScheduleFields value={schedule} onChange={changeSchedule} />
            <div className="flex gap-3">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>{schedule.kind === "once" ? "Active from" : "Schedule starts"}</Label>
                <Input
                  type="datetime-local"
                  value={form.active_since_str}
                  onChange={(e) => setForm((f) => ({ ...f, active_since_str: e.target.value }))}
                />
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>{schedule.kind === "once" ? "Active till" : "Schedule ends"}</Label>
                <Input
                  type="datetime-local"
                  value={form.active_till_str}
                  onChange={(e) => setForm((f) => ({ ...f, active_till_str: e.target.value }))}
                />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Host groups</Label>
              <MultiSelect
                options={hostGroups.map((g) => ({ value: g.groupid, label: g.name }))}
                value={form.groupids}
                onChange={(next) => setForm((f) => ({ ...f, groupids: next }))}
                placeholder="Select host groups…"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          {scheduleProblem && <p className="text-sm text-danger">{scheduleProblem}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void onSave()}
              disabled={saving || !form.name.trim() || !!scheduleProblem}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={
          deleteTarget && stateOf(deleteTarget, now) !== "finished"
            ? "This action cannot be undone. Alerts for the hosts and groups in this window will no longer be held back."
            : undefined
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
