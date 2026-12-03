"use client";
import { Loader2, Pencil, Plus, PowerOff, RefreshCw, ToggleRight, Trash2 } from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import type { ZabbixAction } from "../../app/api/actions";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ActionBuilderDialog } from "./ActionBuilderDialog";
import { summarizeAction, uiEditable } from "./actionSummary";
import { ConfirmDelete, StatusChip } from "./shared";
import { useActionLookups } from "./useActionLookups";

type Action = ZabbixAction;

export const ActionsPanel = ({
  eventsource,
  title,
  description,
  showToast,
}: {
  eventsource: number;
  title: string;
  description: string;
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<Action[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Action | null>(null);
  const [form, setForm] = useState({ name: "", esc_period: "1h" });
  // Trigger actions get the full builder (conditions, recipients, escalation); other sources keep
  // the simple name-only dialog.
  const isTrigger = eventsource === 0;
  const { data: lookups, reload: reloadLookups } = useActionLookups(isTrigger);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderEditing, setBuilderEditing] = useState<Action | null>(null);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listActions(eventsource);
        setItems(r.actions);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [eventsource, showToast],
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
      await api.createAction({ name: form.name, eventsource, esc_period: form.esc_period });
      showToast("Action created.", "success");
      setAddOpen(false);
      setForm({ name: "", esc_period: "1h" });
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
      await api.deleteAction(deleteTarget.actionid);
      showToast("Action deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const onToggle = async (a: Action) => {
    try {
      await api.toggleAction(a.actionid, a.status === 0 ? 1 : 0);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title={title}
        description={description}
        count={items.length}
        loading={loading}
        actions={
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Refresh"
                  onClick={() => void load()}
                  disabled={loading}
                  className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:opacity-50"
                >
                  <RefreshCw className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Refresh</TooltipContent>
            </Tooltip>
            <Button
              size="sm"
              className="normal-case"
              onClick={() => {
                if (isTrigger) {
                  setBuilderEditing(null);
                  setBuilderOpen(true);
                } else {
                  setAddOpen(true);
                }
              }}
            >
              <Plus className="size-4" />
              Add
            </Button>
          </>
        }
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="w-[100px]">Status</TableHead>
            <TableHead className="w-[80px]">Escalation</TableHead>
            <TableHead className="w-[90px]">Conditions</TableHead>
            <TableHead className="w-[90px]">Operations</TableHead>
            <TableHead className="w-[80px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-3 text-sm text-text-faint">
                No {title.toLowerCase()} found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((a) => (
              <TableRow key={a.actionid}>
                <TableCell>
                  <p className="text-sm font-medium text-text">{a.name}</p>
                  {isTrigger && (
                    <p className="mt-0.5 max-w-[520px] text-xs text-text-muted">
                      {summarizeAction(a.detail, a.esc_period, lookups.lookups)}
                    </p>
                  )}
                </TableCell>
                <TableCell>
                  <StatusChip status={a.status} />
                </TableCell>
                <TableCell className="text-sm text-text-muted">{a.esc_period}</TableCell>
                <TableCell className="text-sm text-text-muted">{a.condition_count}</TableCell>
                <TableCell className="text-sm text-text-muted">{a.operation_count}</TableCell>
                <TableCell>
                  <div className="flex gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={a.status === 0 ? `Disable ${a.name}` : `Enable ${a.name}`}
                          onClick={() => void onToggle(a)}
                          className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                        >
                          {a.status === 0 ? (
                            <ToggleRight className="size-4 text-success" />
                          ) : (
                            <PowerOff className="size-4" />
                          )}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>{a.status === 0 ? "Disable" : "Enable"}</TooltipContent>
                    </Tooltip>
                    {isTrigger && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <button
                              type="button"
                              aria-label={`Edit ${a.name}`}
                              disabled={!uiEditable(a.detail).ok}
                              onClick={() => {
                                setBuilderEditing(a);
                                setBuilderOpen(true);
                              }}
                              className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <Pencil className="size-[15px]" />
                            </button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[260px]">
                          {uiEditable(a.detail).ok
                            ? "Edit"
                            : `Edit this one in Zabbix — it has ${uiEditable(a.detail).why}.`}
                        </TooltipContent>
                      </Tooltip>
                    )}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Delete ${a.name}`}
                          onClick={() => setDeleteTarget(a)}
                          className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                        >
                          <Trash2 className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Create {title.toLowerCase().replace(" actions", " action")}</DialogTitle>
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
              <Label>Escalation period</Label>
              <Input
                value={form.esc_period}
                onChange={(e) => setForm((f) => ({ ...f, esc_period: e.target.value }))}
              />
              <p className="text-xs text-text-faint">e.g. 1h, 30m</p>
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
      {isTrigger && (
        <ActionBuilderDialog
          open={builderOpen}
          editing={builderEditing}
          data={lookups}
          onClose={() => setBuilderOpen(false)}
          onSaved={() => {
            void load();
            void reloadLookups();
          }}
          showToast={showToast}
        />
      )}
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
