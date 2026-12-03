"use client";
import { Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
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
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete, type ProxyGroup } from "./shared";

export const ProxyGroupsTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [items, setItems] = useState<ProxyGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // The group being edited; null while creating a new one.
  const [editTarget, setEditTarget] = useState<ProxyGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProxyGroup | null>(null);
  const [form, setForm] = useState({
    name: "",
    failover_delay: "1m",
    min_online: 1,
    description: "",
  });
  const tick = useRefreshTick();

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listProxyGroups();
        setItems(r.proxy_groups);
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

  const openAdd = () => {
    setEditTarget(null);
    setForm({ name: "", failover_delay: "1m", min_online: 1, description: "" });
    setAddOpen(true);
  };

  const openEdit = (g: ProxyGroup) => {
    setEditTarget(g);
    setForm({
      name: g.name,
      failover_delay: g.failover_delay,
      min_online: g.min_online,
      description: g.description ?? "",
    });
    setAddOpen(true);
  };

  const onAdd = async () => {
    setSaving(true);
    try {
      if (editTarget) {
        await api.updateProxyGroup(editTarget.proxygroupid, form);
        showToast("Proxy group updated.", "success");
        setAddOpen(false);
        void load();
        return;
      }
      await api.createProxyGroup(form);
      showToast("Proxy group created.", "success");
      setAddOpen(false);
      setForm({ name: "", failover_delay: "1m", min_online: 1, description: "" });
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
      await api.deleteProxyGroup(deleteTarget.proxygroupid);
      showToast("Proxy group deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title="Proxy Groups"
        description="Group proxies for high-availability and load distribution."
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
            <Button size="sm" className="normal-case" onClick={openAdd}>
              <Plus className="size-4" />
              Add
            </Button>
          </>
        }
      />
      {items.length === 0 && !loading && (
        <div className="mb-3 rounded-[var(--radius-md)] border border-info/30 bg-info-soft px-3 py-2 text-sm text-info">
          Proxy groups require Zabbix 7.0 or later. No proxy groups found.
        </div>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead className="w-[120px]">Failover period</TableHead>
            <TableHead className="w-[90px]">Min proxies</TableHead>
            <TableHead className="w-[70px]">Proxies</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="w-[90px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((g) => (
            <TableRow key={g.proxygroupid}>
              <TableCell className="text-sm font-medium text-text">{g.name}</TableCell>
              <TableCell className="text-sm text-text-muted">{g.failover_delay}</TableCell>
              <TableCell className="text-sm text-text-muted">{g.min_online}</TableCell>
              <TableCell className="text-sm text-text-muted">{g.proxy_count}</TableCell>
              <TableCell className="text-xs text-text-muted">{g.description || "—"}</TableCell>
              <TableCell className="whitespace-nowrap">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label={`Edit ${g.name}`}
                      onClick={() => openEdit(g)}
                      className="cursor-pointer rounded p-1 text-text-muted hover:bg-surface-raised hover:text-text"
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
                      aria-label={`Delete ${g.name}`}
                      onClick={() => setDeleteTarget(g)}
                      className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                    >
                      <Trash2 className="size-[15px]" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>Delete</TooltipContent>
                </Tooltip>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-xs">
          <DialogHeader>
            <DialogTitle>{editTarget ? `Edit ${editTarget.name}` : "New proxy group"}</DialogTitle>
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
              <Label>Failover period *</Label>
              <Input
                value={form.failover_delay}
                onChange={(e) => setForm((f) => ({ ...f, failover_delay: e.target.value }))}
              />
              <p className="text-xs text-text-faint">e.g. 1m, 30s, 5m</p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Minimum number of proxies *</Label>
              <Input
                type="number"
                min={1}
                value={form.min_online}
                onChange={(e) =>
                  setForm((f) => ({ ...f, min_online: Math.max(1, Number(e.target.value)) }))
                }
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Description</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void onAdd()}
              disabled={saving || !form.name.trim() || !form.failover_delay.trim()}
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : editTarget ? (
                "Save changes"
              ) : (
                "Add"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={`${deleteTarget?.proxy_count ?? 0} prox${deleteTarget?.proxy_count === 1 ? "y is" : "ies are"} in this group. Hosts that rely on the group for failover lose it, and Zabbix refuses if hosts are still assigned to the group. This cannot be undone.`}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
