"use client";
import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type ProxyConfig } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import {
  ConfirmDelete,
  DEFAULT_PROXY_FORM,
  fmtTs,
  // biome-ignore lint/suspicious/noShadowRestrictedNames: Zabbix domain type
  type Proxy,
  ProxyFormDialog,
  type ProxyGroup,
  proxyFormFromExisting,
} from "./shared";

// Online / offline / unknown. Offline is the one that matters, so it is the loud one.
const STATE_VARIANT: Record<number, "success" | "danger" | "neutral"> = {
  0: "neutral",
  1: "danger",
  2: "success",
};

export const ProxiesTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [items, setItems] = useState<Proxy[]>([]);
  const [proxyGroups, setProxyGroups] = useState<ProxyGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Proxy | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Proxy | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ProxyConfig>(DEFAULT_PROXY_FORM);
  const [editForm, setEditForm] = useState<ProxyConfig>(DEFAULT_PROXY_FORM);
  const tick = useRefreshTick();

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [r, g] = await Promise.all([api.listProxies(), api.listProxyGroups()]);
        setItems(r.proxies);
        setProxyGroups(g.proxy_groups);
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

  const onAdd = async () => {
    setSaving(true);
    try {
      await api.createProxy(form);
      showToast("Proxy created.", "success");
      setAddOpen(false);
      setForm(DEFAULT_PROXY_FORM);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };
  const onEdit = async () => {
    if (!editTarget) {
      return;
    }
    setSaving(true);
    try {
      await api.updateProxy(editTarget.proxyid, editForm);
      showToast("Proxy updated.", "success");
      setEditTarget(null);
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
      await api.deleteProxy(deleteTarget.proxyid);
      showToast("Proxy deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <TabHeader
        title="Proxies"
        description="Manage Zabbix proxies, their connection mode, and assigned hosts."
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
                setForm(DEFAULT_PROXY_FORM);
                setAddOpen(true);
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
            <TableHead className="w-[100px]">Mode</TableHead>
            <TableHead className="w-[110px]">State</TableHead>
            <TableHead className="w-[90px]">Version</TableHead>
            <TableHead className="w-[70px]">Hosts</TableHead>
            <TableHead className="w-[150px]">Last seen</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="w-[80px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={8} className="py-3 text-sm text-text-faint">
                No proxies configured.
              </TableCell>
            </TableRow>
          ) : (
            items.map((p) => (
              <TableRow key={p.proxyid}>
                <TableCell className="text-sm font-medium text-text">{p.name}</TableCell>
                <TableCell>
                  <Badge variant="neutral">{p.mode_label}</Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={STATE_VARIANT[p.state] ?? "neutral"}>{p.state_label}</Badge>
                </TableCell>
                <TableCell className="text-xs text-text-muted">{p.version || "—"}</TableCell>
                <TableCell className="text-sm text-text-muted">{p.host_count}</TableCell>
                <TableCell className="whitespace-nowrap text-sm text-text-muted">
                  {fmtTs(p.lastaccess)}
                </TableCell>
                <TableCell className="text-xs text-text-muted">{p.description || "—"}</TableCell>
                <TableCell>
                  <div className="flex gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => {
                            setEditTarget(p);
                            setEditForm(proxyFormFromExisting(p));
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
                          aria-label={`Delete ${p.name}`}
                          onClick={() => setDeleteTarget(p)}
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

      <ProxyFormDialog
        open={addOpen}
        title="New proxy"
        form={form}
        setForm={setForm}
        proxyGroups={proxyGroups}
        saving={saving}
        onCancel={() => setAddOpen(false)}
        onSubmit={onAdd}
        submitLabel="Add"
      />
      <ProxyFormDialog
        open={!!editTarget}
        title="Edit proxy"
        form={editForm}
        setForm={setEditForm}
        proxyGroups={proxyGroups}
        saving={saving}
        onCancel={() => setEditTarget(null)}
        onSubmit={onEdit}
        submitLabel="Save"
      />

      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={
          deleteTarget && deleteTarget.host_count > 0
            ? `${deleteTarget.host_count} host${deleteTarget.host_count === 1 ? " is" : "s are"} monitored through this proxy. Zabbix refuses to delete a proxy that hosts still use, so move them to another proxy or to the server first. This cannot be undone.`
            : "No host uses this proxy. This cannot be undone."
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
