"use client";
import {
  FileCode,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  Package,
  Pencil,
  Plus,
  PowerOff,
  RefreshCw,
  ToggleRight,
  Trash2,
} from "lucide-react";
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
import { ConfirmDelete, StatusChip } from "./shared";

// ── Media Types ───────────────────────────────────────────────────────

type MediaType = {
  mediatypeid: string;
  name: string;
  type: number;
  type_label: string;
  status: number;
  description: string;
};

// Zabbix mediatype.type: 0 email, 1 script, 2 SMS, 4 webhook.
const TYPE_ICONS: Record<number, typeof Mail> = {
  0: Mail,
  1: FileCode,
  2: MessageSquare,
  4: Link2,
};

export const MediaTypesTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<MediaType[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MediaType | null>(null);
  const [editTarget, setEditTarget] = useState<MediaType | null>(null);
  const [editForm, setEditForm] = useState({
    name: "",
    type: 0,
    description: "",
    smtp_server: "",
    smtp_email: "",
    script: "",
    webhook_script: "",
  });
  const [editSaving, setEditSaving] = useState(false);
  const [form, setForm] = useState({
    name: "",
    type: 0,
    description: "",
    smtp_server: "",
    smtp_email: "",
    script: "",
    webhook_script: "",
  });

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listMediaTypes();
        setItems(r.media_types);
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
      await api.createMediaType(form);
      showToast("Media type created.", "success");
      setAddOpen(false);
      setForm({
        name: "",
        type: 0,
        description: "",
        smtp_server: "",
        smtp_email: "",
        script: "",
        webhook_script: "",
      });
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };
  const openEdit = (m: MediaType) => {
    setEditTarget(m);
    setEditForm({
      name: m.name,
      type: m.type,
      description: m.description,
      smtp_server: "",
      smtp_email: "",
      script: "",
      webhook_script: "",
    });
  };

  const onEditSave = async () => {
    if (!editTarget) {
      return;
    }
    setEditSaving(true);
    try {
      await api.updateMediaType(editTarget.mediatypeid, editForm);
      showToast("Media type updated.", "success");
      setEditTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setEditSaving(false);
    }
  };

  const onDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    try {
      await api.deleteMediaType(deleteTarget.mediatypeid);
      showToast("Media type deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };
  const onToggle = async (m: MediaType) => {
    try {
      await api.toggleMediaType(m.mediatypeid, m.status === 0 ? 1 : 0);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const typeFieldsFor = (
    type: number,
    values: typeof form,
    setValues: React.Dispatch<React.SetStateAction<typeof form>>,
  ) => (
    <>
      {type === 0 && (
        <>
          <div className="flex flex-col gap-1.5">
            <Label>SMTP server</Label>
            <Input
              value={values.smtp_server}
              onChange={(e) => setValues((f) => ({ ...f, smtp_server: e.target.value }))}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>SMTP email (from)</Label>
            <Input
              value={values.smtp_email}
              onChange={(e) => setValues((f) => ({ ...f, smtp_email: e.target.value }))}
            />
          </div>
        </>
      )}
      {type === 1 && (
        <div className="flex flex-col gap-1.5">
          <Label>Script path</Label>
          <Input
            value={values.script}
            onChange={(e) => setValues((f) => ({ ...f, script: e.target.value }))}
            placeholder="/usr/local/bin/notify.sh"
          />
        </div>
      )}
      {type === 4 && (
        <div className="flex flex-col gap-1.5">
          <Label>Webhook script</Label>
          <Textarea
            value={values.webhook_script}
            onChange={(e) => setValues((f) => ({ ...f, webhook_script: e.target.value }))}
            rows={3}
            placeholder="var params = JSON.parse(value); ..."
          />
        </div>
      )}
    </>
  );

  return (
    <>
      <TabHeader
        title="Media Types"
        description="Notification channels — email, SMS, webhooks — used to deliver action alerts."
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
            <TableHead className="w-[110px]">Type</TableHead>
            <TableHead className="w-[100px]">Status</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="w-[90px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-3 text-sm text-text-faint">
                No media types found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((m) => {
              const TypeIcon = TYPE_ICONS[m.type] ?? Package;
              return (
                <TableRow key={m.mediatypeid}>
                  <TableCell className="text-sm font-medium text-text">{m.name}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5 text-sm text-text-muted">
                      <TypeIcon className="size-[15px] text-text-faint" />
                      {m.type_label}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StatusChip status={m.status} />
                  </TableCell>
                  <TableCell className="max-w-[240px] truncate text-xs text-text-muted">
                    {m.description || "—"}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-0.5">
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={m.status === 0 ? `Disable ${m.name}` : `Enable ${m.name}`}
                            onClick={() => void onToggle(m)}
                            className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                          >
                            {m.status === 0 ? (
                              <ToggleRight className="size-4 text-success" />
                            ) : (
                              <PowerOff className="size-4" />
                            )}
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>{m.status === 0 ? "Disable" : "Enable"}</TooltipContent>
                      </Tooltip>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Edit ${m.name}`}
                            onClick={() => openEdit(m)}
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
                            aria-label={`Delete ${m.name}`}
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
              );
            })
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create media type</DialogTitle>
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
              <Label>Type *</Label>
              <Select
                value={String(form.type)}
                onValueChange={(v) => setForm((f) => ({ ...f, type: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Email</SelectItem>
                  <SelectItem value="1">Script</SelectItem>
                  <SelectItem value="4">Webhook</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {typeFieldsFor(form.type, form, setForm)}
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
            <Button onClick={() => void onSave()} disabled={saving || !form.name.trim()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!editTarget} onOpenChange={(v) => !v && setEditTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit media type — {editTarget?.name}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label>Name *</Label>
              <Input
                value={editForm.name}
                onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Type *</Label>
              <Select
                value={String(editForm.type)}
                onValueChange={(v) => setEditForm((f) => ({ ...f, type: Number(v) }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">Email</SelectItem>
                  <SelectItem value="1">Script</SelectItem>
                  <SelectItem value="4">Webhook</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {typeFieldsFor(editForm.type, editForm, setEditForm)}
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
            <Button
              onClick={() => void onEditSave()}
              disabled={editSaving || !editForm.name.trim()}
            >
              {editSaving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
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
