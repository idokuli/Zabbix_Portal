"use client";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete } from "./shared";

type Macro = {
  globalmacroid: string;
  macro: string;
  value: string;
  /** 0 text, 1 secret (value never returned by Zabbix), 2 vault path. */
  type: number;
  type_label: string;
  description: string;
};

export const MacrosTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [items, setItems] = useState<Macro[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Macro | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Macro | null>(null);
  const [form, setForm] = useState({ macro: "", value: "", description: "", type: 0 });
  const [editForm, setEditForm] = useState({ value: "", description: "" });
  const tick = useRefreshTick();

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listMacros();
        setItems(r.macros);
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
      if (editTarget) {
        const keepSecret = editTarget.type === 1 && editForm.value === "";
        await api.updateMacro(editTarget.globalmacroid, {
          description: editForm.description,
          ...(keepSecret ? {} : { value: editForm.value }),
        });
        showToast("Macro updated.", "success");
        setEditTarget(null);
      } else {
        await api.createMacro(form);
        showToast("Macro created.", "success");
        setAddOpen(false);
        setForm({ macro: "", value: "", description: "", type: 0 });
      }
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
      await api.deleteMacro(deleteTarget.globalmacroid);
      showToast("Macro deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title="Global Macros"
        description="Define global macros available across all hosts and templates."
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
            <Button size="sm" className="normal-case" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add
            </Button>
          </>
        }
      />
      <div className="ov-scrollbar max-h-[480px] overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[220px]">Macro</TableHead>
              <TableHead>Value</TableHead>
              <TableHead className="w-[100px]">Type</TableHead>
              <TableHead>Description</TableHead>
              <TableHead className="w-[80px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 && !loading ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={5} className="py-3 text-sm text-text-faint">
                  No global macros found.
                </TableCell>
              </TableRow>
            ) : (
              items.map((m) => (
                <TableRow key={m.globalmacroid}>
                  <TableCell className="font-mono text-[0.78rem] font-semibold text-text">
                    {m.macro}
                  </TableCell>
                  <TableCell className="truncate font-mono text-xs text-text-muted">
                    {m.value}
                  </TableCell>
                  <TableCell>
                    <Badge variant="neutral">{m.type_label}</Badge>
                  </TableCell>
                  <TableCell className="text-xs text-text-muted">{m.description || "—"}</TableCell>
                  <TableCell>
                    <div className="flex gap-0.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Edit ${m.macro}`}
                            onClick={() => {
                              setEditTarget(m);
                              // A secret's real value is never sent to the browser (the list only has
                              // a placeholder), so start empty: empty means "keep the current secret".
                              setEditForm({
                                value: m.type === 1 ? "" : m.value,
                                description: m.description,
                              });
                            }}
                            className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                          >
                            <Pencil className="size-[15px]" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Edit</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Delete ${m.macro}`}
                            onClick={() => setDeleteTarget(m)}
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
      </div>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Add global macro</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Macro *</Label>
              <Input
                value={form.macro}
                onChange={(e) => setForm((f) => ({ ...f, macro: e.target.value }))}
                placeholder="{$MACRO_NAME}"
              />
              <p className="text-xs text-text-faint">Will be wrapped in {"{$ }"} if not already</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Type</Label>
              <Select
                value={String(form.type)}
                onValueChange={(v) => setForm((f) => ({ ...f, type: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Text</SelectItem>
                  <SelectItem value="1">Secret text</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Value</Label>
              <Input
                type={form.type === 1 ? "password" : "text"}
                value={form.value}
                onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Input
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={saving || !form.macro.trim()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(v) => !v && setEditTarget(null)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>Edit {editTarget?.macro}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>{editTarget?.type === 1 ? "New value" : "Value"}</Label>
              <Input
                type={editTarget?.type === 1 ? "password" : "text"}
                value={editForm.value}
                placeholder={editTarget?.type === 1 ? "Leave empty to keep the current secret" : ""}
                autoComplete="off"
                onChange={(e) => setEditForm((f) => ({ ...f, value: e.target.value }))}
              />
              {editTarget?.type === 1 && (
                <p className="text-xs text-text-faint">
                  Zabbix never shows a secret. Type a value only to replace it.
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Input
                value={editForm.description}
                onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.macro ?? ""}
        description={`Anything that uses ${deleteTarget?.macro ?? "this macro"} — hosts, templates, items and triggers — can no longer resolve it, which usually makes those checks fail. This cannot be undone.`}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
