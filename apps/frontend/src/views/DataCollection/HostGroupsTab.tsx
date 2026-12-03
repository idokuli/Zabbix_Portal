"use client";
import { Eye, Loader2, Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete, type HostGroup, MembersDialog, SectionHeader } from "./shared";

type HostOption = { hostid: string; host: string; name: string };

export const HostGroupsTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [groups, setGroups] = useState<HostGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<HostGroup | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HostGroup | null>(null);
  const [viewGroup, setViewGroup] = useState<HostGroup | null>(null);
  const [members, setMembers] = useState<
    Array<{ hostid: string; host: string; name: string; status: number }>
  >([]);
  const [membersLoading, setMembersLoading] = useState(false);

  // For the add/edit dialog
  const [allHosts, setAllHosts] = useState<HostOption[]>([]);
  const [hostsLoading, setHostsLoading] = useState(false);
  const [selectedHosts, setSelectedHosts] = useState<HostOption[]>([]);
  const tick = useRefreshTick();
  // Bumped whenever the dialog is closed so an in-flight openDialog() load can tell it's
  // stale and skip its setState after the dialog has closed.
  const openRequestRef = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listHostGroups();
        setGroups(r.groups);
        setLoadError(false);
      } catch (e) {
        setLoadError(true);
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

  const closeDialog = () => {
    openRequestRef.current += 1;
    setAddOpen(false);
  };

  const openDialog = async (target: HostGroup | null) => {
    const requestId = ++openRequestRef.current;
    setEditTarget(target);
    setNameInput(target?.name ?? "");
    setSelectedHosts([]);
    setAddOpen(true);

    // Load hosts lazily
    setHostsLoading(true);
    try {
      const [hostsRes, membersRes] = await Promise.all([
        api.listHosts(),
        target ? api.getHostGroupMembers(target.groupid) : Promise.resolve({ hosts: [] }),
      ]);
      if (requestId !== openRequestRef.current) {
        return;
      }
      const opts: HostOption[] = hostsRes.hosts.map((h) => ({
        hostid: h.hostid,
        host: h.host,
        name: h.name ?? "",
      }));
      setAllHosts(opts);
      const memberIds = new Set(membersRes.hosts.map((h) => h.hostid));
      setSelectedHosts(opts.filter((h) => memberIds.has(h.hostid)));
    } catch {
      if (requestId === openRequestRef.current) {
        setAllHosts([]);
      }
    } finally {
      if (requestId === openRequestRef.current) {
        setHostsLoading(false);
      }
    }
  };

  const openView = async (g: HostGroup) => {
    setViewGroup(g);
    setMembersLoading(true);
    try {
      const r = await api.getHostGroupMembers(g.groupid);
      setMembers(r.hosts);
    } catch {
      setMembers([]);
    } finally {
      setMembersLoading(false);
    }
  };

  const onSave = async () => {
    const name = nameInput.trim();
    if (!name) {
      return;
    }
    setSaving(true);
    try {
      let groupid: string;
      if (editTarget) {
        await api.updateHostGroup(editTarget.groupid, name);
        groupid = editTarget.groupid;
        showToast("Host group updated.", "success");
      } else {
        const r = await api.createHostGroup(name);
        groupid = r.groupid;
        showToast("Host group created.", "success");
      }
      await api.setHostGroupMembers(
        groupid,
        selectedHosts.map((h) => h.hostid),
      );
      setAddOpen(false);
      setEditTarget(null);
      setNameInput("");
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
      await api.deleteHostGroup(deleteTarget.groupid);
      showToast("Host group deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <SectionHeader
        title="Host Groups"
        description="Organize hosts into groups for easier management and permission assignment."
        count={groups.length}
        loading={loading}
        onRefresh={load}
        onAdd={() => openDialog(null)}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Hosts</TableHead>
            <TableHead className="w-[110px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {groups.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={3}
                className={loadError ? "py-4 text-danger" : "py-4 text-text-muted"}
              >
                {loadError
                  ? "Failed to load host groups — click refresh to retry."
                  : "No host groups found."}
              </TableCell>
            </TableRow>
          ) : (
            groups.map((g) => (
              <TableRow key={g.groupid} className="cursor-pointer" onClick={() => openView(g)}>
                <TableCell className="font-medium">{g.name}</TableCell>
                <TableCell>
                  <Badge variant="neutral">{g.host_count}</Badge>
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`View hosts in ${g.name}`}
                          onClick={() => openView(g)}
                          className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                        >
                          <Eye className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>View hosts</TooltipContent>
                    </Tooltip>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Edit ${g.name}`}
                          onClick={() => openDialog(g)}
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
                          aria-label={`Delete ${g.name}`}
                          onClick={() => setDeleteTarget(g)}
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

      <MembersDialog
        open={!!viewGroup}
        title={`Hosts in "${viewGroup?.name ?? ""}"`}
        items={members.map((h) => ({ ...h, name: h.host || h.name }))}
        loading={membersLoading}
        onClose={() => setViewGroup(null)}
        renderSecondary={(h) =>
          (h as { name: string; host: string; status: number }).status === 0
            ? "Monitored"
            : "Not monitored"
        }
      />

      <Dialog open={addOpen} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTarget ? "Edit host group" : "Add host group"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !hostsLoading && onSave()}
              />
              <p className="text-xs text-text-muted">
                Use / to create sub-groups, e.g. Linux servers/Web
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Assign hosts</Label>
              <MultiSelect
                options={allHosts.map((h) => ({ value: h.hostid, label: h.host || h.name }))}
                value={selectedHosts.map((h) => h.hostid)}
                onChange={(ids) => setSelectedHosts(allHosts.filter((h) => ids.includes(h.hostid)))}
                placeholder={hostsLoading ? "Loading hosts…" : "Select hosts to add to this group"}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              onClick={() => void onSave()}
              disabled={saving || hostsLoading || !nameInput.trim()}
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : editTarget ? (
                "Save"
              ) : (
                "Create"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description={
          deleteTarget && deleteTarget.host_count > 0
            ? `This action cannot be undone. ${deleteTarget.host_count} host${deleteTarget.host_count === 1 ? " is" : "s are"} in this group and will be removed from it. Zabbix refuses if that would leave a host without any group.`
            : undefined
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
