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
import { ConfirmDelete, MembersDialog, SectionHeader, type TemplateGroup } from "./shared";

type TemplateOption = { templateid: string; name: string };

export const TemplateGroupsTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [groups, setGroups] = useState<TemplateGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<TemplateGroup | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TemplateGroup | null>(null);
  const [viewGroup, setViewGroup] = useState<TemplateGroup | null>(null);
  const [members, setMembers] = useState<
    Array<{ templateid: string; name: string; description: string }>
  >([]);
  const [membersLoading, setMembersLoading] = useState(false);

  // For the add/edit dialog
  const [allTemplates, setAllTemplates] = useState<TemplateOption[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);
  const [selectedTemplates, setSelectedTemplates] = useState<TemplateOption[]>([]);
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
        const r = await api.listTemplateGroups();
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

  const openDialog = async (target: TemplateGroup | null) => {
    const requestId = ++openRequestRef.current;
    setEditTarget(target);
    setNameInput(target?.name ?? "");
    setSelectedTemplates([]);
    setAddOpen(true);

    setTemplatesLoading(true);
    try {
      const [templatesRes, membersRes] = await Promise.all([
        api.listDcTemplates(),
        target ? api.getTemplateGroupMembers(target.groupid) : Promise.resolve({ templates: [] }),
      ]);
      if (requestId !== openRequestRef.current) {
        return;
      }
      const opts: TemplateOption[] = templatesRes.templates.map((t) => ({
        templateid: t.templateid,
        name: t.name,
      }));
      setAllTemplates(opts);
      const memberIds = new Set(membersRes.templates.map((t) => t.templateid));
      setSelectedTemplates(opts.filter((t) => memberIds.has(t.templateid)));
    } catch {
      if (requestId === openRequestRef.current) {
        setAllTemplates([]);
      }
    } finally {
      if (requestId === openRequestRef.current) {
        setTemplatesLoading(false);
      }
    }
  };

  const openView = async (g: TemplateGroup) => {
    setViewGroup(g);
    setMembersLoading(true);
    try {
      const r = await api.getTemplateGroupMembers(g.groupid);
      setMembers(r.templates);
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
        await api.updateTemplateGroup(editTarget.groupid, name);
        groupid = editTarget.groupid;
        showToast("Template group updated.", "success");
      } else {
        const r = await api.createTemplateGroup(name);
        groupid = r.groupid;
        showToast("Template group created.", "success");
      }
      await api.setTemplateGroupMembers(
        groupid,
        selectedTemplates.map((t) => t.templateid),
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
      await api.deleteTemplateGroup(deleteTarget.groupid);
      showToast("Template group deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <>
      <SectionHeader
        title="Template Groups"
        description="Organize monitoring templates into logical groups."
        count={groups.length}
        loading={loading}
        onRefresh={load}
        onAdd={() => openDialog(null)}
      />
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Templates</TableHead>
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
                  ? "Failed to load template groups — click refresh to retry."
                  : "No template groups found."}
              </TableCell>
            </TableRow>
          ) : (
            groups.map((g) => (
              <TableRow key={g.groupid} className="cursor-pointer" onClick={() => openView(g)}>
                <TableCell className="font-medium">{g.name}</TableCell>
                <TableCell>
                  <Badge variant="neutral">{g.template_count}</Badge>
                </TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`View templates in ${g.name}`}
                          onClick={() => openView(g)}
                          className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                        >
                          <Eye className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>View templates</TooltipContent>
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
        title={`Templates in "${viewGroup?.name ?? ""}"`}
        items={members}
        loading={membersLoading}
        onClose={() => setViewGroup(null)}
        renderSecondary={(t) => (t as { description: string }).description || ""}
      />

      <Dialog open={addOpen} onOpenChange={(v) => !v && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editTarget ? "Edit template group" : "Add template group"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name</Label>
              <Input
                autoFocus
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !templatesLoading && onSave()}
              />
              <p className="text-xs text-text-muted">
                Use / to create sub-groups, e.g. Templates/Applications
              </p>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Assign templates</Label>
              <MultiSelect
                options={allTemplates.map((h) => ({ value: h.templateid, label: h.name }))}
                value={selectedTemplates.map((h) => h.templateid)}
                onChange={(ids) =>
                  setSelectedTemplates(allTemplates.filter((h) => ids.includes(h.templateid)))
                }
                placeholder={
                  templatesLoading ? "Loading templates…" : "Select templates to add to this group"
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>
              Cancel
            </Button>
            <Button
              onClick={() => void onSave()}
              disabled={saving || templatesLoading || !nameInput.trim()}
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
          deleteTarget && deleteTarget.template_count > 0
            ? `This action cannot be undone. ${deleteTarget.template_count} template${deleteTarget.template_count === 1 ? " is" : "s are"} in this group and will be removed from it. Zabbix refuses if that would leave a template without any group.`
            : undefined
        }
        onConfirm={onDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
