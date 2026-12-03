"use client";
import { Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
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
import { api } from "../../app/api";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { generateId } from "../../app/utils";
import { explainCorrelation } from "../../app/zabbixKeyGlossary";
import { ConfirmDelete, type Correlation, SectionHeader, StatusChip } from "./shared";

type CorrCondition = { _key: string; type: number; operator: number; tag: string; value: string };
const COND_TYPE_LABELS: Record<number, string> = {
  0: "Old event tag",
  1: "New event tag",
  2: "New event tag value",
  3: "Old event tag value",
};
const COND_OP_LABELS: Record<number, string> = {
  0: "equals",
  1: "does not equal",
  2: "contains",
  3: "does not contain",
};
const EMPTY_CONDITION: Omit<CorrCondition, "_key"> = { type: 1, operator: 0, tag: "", value: "" };
const newCondition = (): CorrCondition => ({ _key: generateId(), ...EMPTY_CONDITION });

export const CorrelationTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [items, setItems] = useState<Correlation[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Correlation | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    status: 0,
    evaltype: 0,
    operation_type: 0,
  });
  const [conditions, setConditions] = useState<CorrCondition[]>([newCondition()]);
  const tick = useRefreshTick();

  const resetForm = () => {
    setForm({ name: "", description: "", status: 0, evaltype: 0, operation_type: 0 });
    setConditions([newCondition()]);
  };

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listCorrelations();
        setItems(r.correlations);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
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
      await api.createCorrelation({
        ...form,
        conditions: conditions.map(({ type, operator, tag, value }) => ({
          type,
          operator,
          tag,
          value,
        })),
      });
      showToast("Correlation created.", "success");
      setAddOpen(false);
      resetForm();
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
      await api.deleteCorrelation(deleteTarget.correlationid);
      showToast("Correlation deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const updateCond = (i: number, patch: Partial<CorrCondition>) =>
    setConditions((cs) => cs.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  return (
    <>
      <SectionHeader
        title="Event Correlation"
        description="Define conditions under which Zabbix correlates and closes related events."
        count={items.length}
        loading={loading}
        onRefresh={load}
        onAdd={() => {
          resetForm();
          setAddOpen(true);
        }}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Conditions</TableHead>
            <TableHead>Operations</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="w-[60px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-4 text-text-muted">
                No correlations found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((c) => {
              const explanation = explainCorrelation(c.conditions, c.evaltype);
              return (
                <TableRow key={c.correlationid}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell>
                    <StatusChip status={c.status} />
                  </TableCell>
                  <TableCell className="max-w-[260px] text-text-muted">
                    {explanation ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="block truncate text-xs">{explanation}</span>
                        </TooltipTrigger>
                        <TooltipContent>{explanation}</TooltipContent>
                      </Tooltip>
                    ) : (
                      c.condition_count
                    )}
                  </TableCell>
                  <TableCell className="text-text-muted">{c.operation_count}</TableCell>
                  <TableCell className="max-w-[200px] truncate text-text-muted">
                    {c.description || "—"}
                  </TableCell>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Delete ${c.name}`}
                          onClick={() => setDeleteTarget(c)}
                          className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                        >
                          <Trash2 className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create correlation</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name *</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex items-end gap-6">
              <div className="flex items-center gap-2.5 pb-2">
                <Switch
                  checked={form.status === 0}
                  onCheckedChange={(v) => setForm((f) => ({ ...f, status: v ? 0 : 1 }))}
                />
                <Label>Enabled</Label>
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Operation</Label>
                <Select
                  value={String(form.operation_type)}
                  onValueChange={(v) => setForm((f) => ({ ...f, operation_type: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Close new event</SelectItem>
                    <SelectItem value="1">Close old events</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-sm font-semibold text-text">Conditions</p>
              <div className="flex items-center gap-2">
                {conditions.length > 1 && (
                  <Select
                    value={String(form.evaltype)}
                    onValueChange={(v) => setForm((f) => ({ ...f, evaltype: Number(v) }))}
                  >
                    <SelectTrigger aria-label="Match" className="h-8 w-[110px] text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">AND / OR</SelectItem>
                      <SelectItem value="1">AND</SelectItem>
                      <SelectItem value="2">OR</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConditions((cs) => [...cs, newCondition()])}
                >
                  + Add
                </Button>
              </div>
            </div>
            {conditions.map((cond, i) => (
              <div
                key={cond._key}
                className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-border p-3"
              >
                <div className="flex items-center gap-2">
                  <Select
                    value={String(cond.type)}
                    onValueChange={(v) => updateCond(i, { type: Number(v) })}
                  >
                    <SelectTrigger aria-label="Type" className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(COND_TYPE_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select
                    value={String(cond.operator)}
                    onValueChange={(v) => updateCond(i, { operator: Number(v) })}
                  >
                    <SelectTrigger aria-label="Operator" className="flex-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(COND_OP_LABELS).map(([k, v]) => (
                        <SelectItem key={k} value={k}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {conditions.length > 1 && (
                    <button
                      type="button"
                      aria-label="Remove condition"
                      onClick={() => setConditions((cs) => cs.filter((_, idx) => idx !== i))}
                      className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="size-[15px]" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <Input
                    aria-label="Tag name"
                    placeholder="Tag name, e.g. service"
                    value={cond.tag}
                    onChange={(e) => updateCond(i, { tag: e.target.value })}
                  />
                  <Input
                    aria-label="Tag value"
                    placeholder="Tag value, e.g. nginx"
                    value={cond.value}
                    onChange={(e) => updateCond(i, { value: e.target.value })}
                  />
                </div>
              </div>
            ))}
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={saving || !form.name.trim()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
