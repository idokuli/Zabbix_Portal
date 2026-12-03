"use client";
import { Loader2, Plus, RefreshCw, Trash2 } from "lucide-react";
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
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete } from "./shared";

type Script = {
  scriptid: string;
  name: string;
  command: string;
  execute_on_label: string;
  scope_label: string;
  description: string;
};

export const ScriptsTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<Script[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Script | null>(null);
  const [form, setForm] = useState({
    name: "",
    command: "",
    execute_on: 1,
    scope: 2,
    description: "",
  });

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listScripts();
        setItems(r.scripts);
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
      await api.createScript(form);
      showToast("Script created.", "success");
      setAddOpen(false);
      setForm({ name: "", command: "", execute_on: 1, scope: 2, description: "" });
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
      await api.deleteScript(deleteTarget.scriptid);
      showToast("Script deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title="Scripts"
        description="Custom scripts that can be executed manually or as part of actions."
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
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Command</TableHead>
            <TableHead className="w-[110px]">Execute on</TableHead>
            <TableHead className="w-[130px]">Scope</TableHead>
            <TableHead className="w-[60px]">Delete</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-3 text-sm text-text-faint">
                No scripts found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((s) => (
              <TableRow key={s.scriptid}>
                <TableCell className="text-sm font-medium text-text">{s.name}</TableCell>
                <TableCell className="truncate font-mono text-xs text-text-muted">
                  {s.command}
                </TableCell>
                <TableCell className="text-sm text-text-muted">{s.execute_on_label}</TableCell>
                <TableCell className="text-sm text-text-muted">{s.scope_label}</TableCell>
                <TableCell>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Delete ${s.name}`}
                        onClick={() => setDeleteTarget(s)}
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
      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create script</DialogTitle>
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
              <Label>Command *</Label>
              <Textarea
                value={form.command}
                onChange={(e) => setForm((f) => ({ ...f, command: e.target.value }))}
                rows={3}
                placeholder="sh -c 'ping -c 3 {HOST.CONN}'"
              />
            </div>
            <div className="flex gap-3">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Execute on</Label>
                <Select
                  value={String(form.execute_on)}
                  onValueChange={(v) => setForm((f) => ({ ...f, execute_on: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Agent</SelectItem>
                    <SelectItem value="1">Server</SelectItem>
                    <SelectItem value="2">Proxy or server</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Scope</Label>
                <Select
                  value={String(form.scope)}
                  onValueChange={(v) => setForm((f) => ({ ...f, scope: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Action operation</SelectItem>
                    <SelectItem value="2">Manual host</SelectItem>
                    <SelectItem value="4">Manual event</SelectItem>
                  </SelectContent>
                </Select>
              </div>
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
            <Button
              onClick={() => void onSave()}
              disabled={saving || !form.name.trim() || !form.command.trim()}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
