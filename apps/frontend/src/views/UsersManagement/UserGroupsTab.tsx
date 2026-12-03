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
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { generateId } from "../../app/utils";
import { ConfirmDelete } from "./shared";

const SwitchRow = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) => (
  <div className="flex items-center gap-2.5">
    <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    <span className="text-sm text-text">{label}</span>
  </div>
);

// One editor for both host-group and template-group permissions — the two tabs
// were identical apart from their labels and which form field they write to.
const RightsEditor = ({
  intro,
  groupLabel,
  addLabel,
  rights,
  groups,
  onAdd,
  onPermission,
  onRemove,
}: {
  intro: string;
  groupLabel: string;
  addLabel: string;
  rights: HGRight[];
  groups: Array<{ groupid: string; name: string }>;
  onAdd: (id: string) => void;
  onPermission: (id: string, perm: number) => void;
  onRemove: (id: string) => void;
}) => (
  <div className="flex flex-col gap-3">
    <p className="text-sm text-text-muted">{intro}</p>
    {rights.length > 0 && (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{groupLabel}</TableHead>
            <TableHead className="w-[160px]">Permission</TableHead>
            <TableHead className="w-[40px]">
              <span className="sr-only">Remove</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rights.map((r) => {
            const grp = groups.find((g) => g.groupid === r.id);
            return (
              <TableRow key={r.id}>
                <TableCell>{grp?.name ?? r.id}</TableCell>
                <TableCell>
                  <Select
                    value={String(r.permission)}
                    onValueChange={(v) => onPermission(r.id, Number(v))}
                  >
                    <SelectTrigger aria-label="Permission" className="h-8">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Denied</SelectItem>
                      <SelectItem value="2">Read only</SelectItem>
                      <SelectItem value="3">Read-write</SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell>
                  <button
                    type="button"
                    aria-label={`Remove ${grp?.name ?? r.id}`}
                    onClick={() => onRemove(r.id)}
                    className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    )}
    <div className="w-[280px]">
      <Select value="" onValueChange={onAdd}>
        <SelectTrigger aria-label={addLabel}>
          <SelectValue placeholder={addLabel} />
        </SelectTrigger>
        <SelectContent>
          {groups
            .filter((g) => !rights.some((r) => r.id === g.groupid))
            .map((g) => (
              <SelectItem key={g.groupid} value={g.groupid}>
                {g.name}
              </SelectItem>
            ))}
        </SelectContent>
      </Select>
    </div>
  </div>
);

// ── User Groups ───────────────────────────────────────────────────────

type UserGroup = {
  usrgrpid: string;
  name: string;
  gui_access_label: string;
  users_status_label: string;
  user_count: number;
  managed_by?: { kind: "team" | "sync"; name: string } | null;
};
type ZabbixUser = { userid: string; username: string; display: string };
type HGRight = { id: string; permission: number };
type TagFilter = { _key: string; groupid: string; tag: string; value: string };

export const makeEmptyUGForm = () => ({
  name: "",
  gui_access: 0,
  users_status: 0,
  debug_mode: 0,
  userids: [] as string[],
  hostgroup_rights: [] as HGRight[],
  templategroup_rights: [] as HGRight[],
  tag_filters: [] as TagFilter[],
});

export const UserGroupsTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // The group being edited; null while creating a new one.
  const [editTarget, setEditTarget] = useState<UserGroup | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserGroup | null>(null);
  const [form, setForm] = useState(makeEmptyUGForm());
  const [dialogTab, setDialogTab] = useState(0);
  const [zabbixUsers, setZabbixUsers] = useState<ZabbixUser[]>([]);
  const [hostGroups, setHostGroups] = useState<Array<{ groupid: string; name: string }>>([]);
  const [templateGroups, setTemplateGroups] = useState<Array<{ groupid: string; name: string }>>(
    [],
  );

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listUserGroups();
        setItems(r.groups);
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

  const loadChoices = async () => {
    try {
      const [zu, hg, tg] = await Promise.all([
        api.listZabbixUsers(),
        // Only the groups you may grant rights on: your own team's unless you're root.
        api.listHostGroups({ mine: true }),
        api.listTemplateGroups(),
      ]);
      setZabbixUsers(zu.users);
      setHostGroups(hg.groups);
      setTemplateGroups(tg.groups);
    } catch {
      /* non-critical */
    }
  };

  const openAdd = async () => {
    setEditTarget(null);
    setForm(makeEmptyUGForm());
    setDialogTab(0);
    setAddOpen(true);
    await loadChoices();
  };

  const openEdit = async (g: UserGroup) => {
    setEditTarget(g);
    setForm({ ...makeEmptyUGForm(), name: g.name });
    setDialogTab(0);
    setAddOpen(true);
    try {
      const [d] = await Promise.all([api.getUserGroup(g.usrgrpid), loadChoices()]);
      setForm({
        name: d.name,
        gui_access: d.gui_access,
        users_status: d.users_status,
        debug_mode: d.debug_mode,
        userids: d.userids,
        hostgroup_rights: d.hostgroup_rights,
        templategroup_rights: d.templategroup_rights,
        tag_filters: d.tag_filters.map((f) => ({ ...f, _key: generateId() })),
      });
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
      setAddOpen(false);
    }
  };

  const onSave = async () => {
    setSaving(true);
    try {
      if (editTarget) {
        await api.updateUserGroup(editTarget.usrgrpid, {
          name: form.name,
          gui_access: form.gui_access,
          users_status: form.users_status,
          debug_mode: form.debug_mode,
          userids: form.userids,
          hostgroup_rights: form.hostgroup_rights,
          templategroup_rights: form.templategroup_rights,
          tag_filters: form.tag_filters.map(({ groupid, tag, value }) => ({ groupid, tag, value })),
        });
        showToast("User group updated.", "success");
        setAddOpen(false);
        void load();
        return;
      }
      await api.createUserGroup({
        name: form.name,
        gui_access: form.gui_access,
        users_status: form.users_status,
        debug_mode: form.debug_mode,
        userids: form.userids.length > 0 ? form.userids : undefined,
        hostgroup_rights: form.hostgroup_rights.length > 0 ? form.hostgroup_rights : undefined,
        templategroup_rights:
          form.templategroup_rights.length > 0 ? form.templategroup_rights : undefined,
        tag_filters:
          form.tag_filters.length > 0
            ? form.tag_filters.map(({ groupid, tag, value }) => ({ groupid, tag, value }))
            : undefined,
      });
      showToast("User group created.", "success");
      setAddOpen(false);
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
      await api.deleteUserGroup(deleteTarget.usrgrpid);
      showToast("User group deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const addHGRight = (rights: HGRight[], setRights: (r: HGRight[]) => void, id: string) => {
    if (!id || rights.some((r) => r.id === id)) {
      return;
    }
    setRights([...rights, { id, permission: 2 }]);
  };
  const removeRight = (rights: HGRight[], setRights: (r: HGRight[]) => void, id: string) =>
    setRights(rights.filter((r) => r.id !== id));
  const updatePerm = (
    rights: HGRight[],
    setRights: (r: HGRight[]) => void,
    id: string,
    perm: number,
  ) => setRights(rights.map((r) => (r.id === id ? { ...r, permission: perm } : r)));

  const setHostRights = (v: HGRight[]) => setForm((f) => ({ ...f, hostgroup_rights: v }));
  const setTemplateRights = (v: HGRight[]) => setForm((f) => ({ ...f, templategroup_rights: v }));
  const patchFilter = (idx: number, patch: Partial<TagFilter>) =>
    setForm((f) => ({
      ...f,
      tag_filters: f.tag_filters.map((x, i) => (i === idx ? { ...x, ...patch } : x)),
    }));

  return (
    <>
      <TabHeader
        title="User Groups"
        description="Group users to simplify host and template permission assignments."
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
                  className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
                >
                  <RefreshCw className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Refresh</TooltipContent>
            </Tooltip>
            <Button size="sm" onClick={openAdd}>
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
            <TableHead className="w-[130px]">GUI access</TableHead>
            <TableHead className="w-[110px]">Status</TableHead>
            <TableHead className="w-[90px]">Members</TableHead>
            <TableHead className="w-[60px]">Delete</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-4 text-text-muted">
                No user groups found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((g) => (
              <TableRow key={g.usrgrpid}>
                <TableCell className="font-medium">
                  {g.name}
                  {g.managed_by && (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="ml-2 align-middle">
                          <Badge variant="info" className="normal-case">
                            {g.managed_by.kind === "team" ? "Team group" : "Portal sync"}
                          </Badge>
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>
                        {g.managed_by.kind === "team"
                          ? `Created and kept in step by the portal team "${g.managed_by.name}". Change it on the Teams page.`
                          : "Used by the portal's user sync, so it can't be deleted here."}
                      </TooltipContent>
                    </Tooltip>
                  )}
                </TableCell>
                <TableCell className="text-text-muted">{g.gui_access_label}</TableCell>
                <TableCell>
                  <Badge variant={g.users_status_label === "Enabled" ? "success" : "neutral"}>
                    {g.users_status_label}
                  </Badge>
                </TableCell>
                <TableCell className="text-text-muted">{g.user_count}</TableCell>
                <TableCell className="whitespace-nowrap">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Edit ${g.name}`}
                        disabled={!!g.managed_by}
                        onClick={() => void openEdit(g)}
                        className="cursor-pointer rounded p-1 text-text-muted hover:bg-surface-raised hover:text-text disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                      >
                        <Pencil className="size-[15px]" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {g.managed_by ? "Managed by the portal — can't be edited here" : "Edit"}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Delete ${g.name}`}
                        disabled={!!g.managed_by}
                        onClick={() => setDeleteTarget(g)}
                        className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                      >
                        <Trash2 className="size-[15px]" />
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {g.managed_by ? "Managed by the portal — can't be deleted here" : "Delete"}
                    </TooltipContent>
                  </Tooltip>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {editTarget ? `Edit ${editTarget.name}` : "Create user group"}
            </DialogTitle>
          </DialogHeader>
          <Tabs value={String(dialogTab)} onValueChange={(v) => setDialogTab(Number(v))}>
            <TabsList>
              <TabsTrigger value="0">User group</TabsTrigger>
              <TabsTrigger value="1">Users</TabsTrigger>
              <TabsTrigger value="2">Host permissions</TabsTrigger>
              <TabsTrigger value="3">Template permissions</TabsTrigger>
              <TabsTrigger value="4">Problem tag filter</TabsTrigger>
            </TabsList>
            <div className="min-h-[320px] pt-4">
              <TabsContent value="0">
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-1.5">
                    <Label>Group name *</Label>
                    <Input
                      value={form.name}
                      onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>Frontend access</Label>
                    <Select
                      value={String(form.gui_access)}
                      onValueChange={(v) => setForm((f) => ({ ...f, gui_access: Number(v) }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="0">System default</SelectItem>
                        <SelectItem value="1">Internal</SelectItem>
                        <SelectItem value="2">LDAP</SelectItem>
                        <SelectItem value="3">Disabled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <SwitchRow
                    label="Enabled"
                    checked={form.users_status === 0}
                    onChange={(v) => setForm((f) => ({ ...f, users_status: v ? 0 : 1 }))}
                  />
                  <SwitchRow
                    label="Debug mode"
                    checked={form.debug_mode === 1}
                    onChange={(v) => setForm((f) => ({ ...f, debug_mode: v ? 1 : 0 }))}
                  />
                </div>
              </TabsContent>

              <TabsContent value="1">
                <p className="mb-2 text-sm text-text-muted">Select users to add to this group:</p>
                {zabbixUsers.length === 0 ? (
                  <p className="text-sm text-text-faint">No users found.</p>
                ) : (
                  <div className="ov-scrollbar max-h-[320px] overflow-y-auto rounded-[var(--radius-md)] border border-border">
                    {zabbixUsers.map((u) => (
                      <div
                        key={u.userid}
                        className="border-b border-border px-3 py-1.5 last:border-0 hover:bg-surface-raised"
                      >
                        <SwitchRow
                          label={`${u.username}${u.display !== u.username ? ` (${u.display})` : ""}`}
                          checked={form.userids.includes(u.userid)}
                          onChange={(v) =>
                            setForm((f) => ({
                              ...f,
                              userids: v
                                ? [...f.userids, u.userid]
                                : f.userids.filter((id) => id !== u.userid),
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="2">
                <RightsEditor
                  intro="Set host group access permissions:"
                  groupLabel="Host group"
                  addLabel="Add host group"
                  rights={form.hostgroup_rights}
                  groups={hostGroups}
                  onAdd={(id) => addHGRight(form.hostgroup_rights, setHostRights, id)}
                  onPermission={(id, p) => updatePerm(form.hostgroup_rights, setHostRights, id, p)}
                  onRemove={(id) => removeRight(form.hostgroup_rights, setHostRights, id)}
                />
              </TabsContent>

              <TabsContent value="3">
                <RightsEditor
                  intro="Set template group access permissions:"
                  groupLabel="Template group"
                  addLabel="Add template group"
                  rights={form.templategroup_rights}
                  groups={templateGroups}
                  onAdd={(id) => addHGRight(form.templategroup_rights, setTemplateRights, id)}
                  onPermission={(id, p) =>
                    updatePerm(form.templategroup_rights, setTemplateRights, id, p)
                  }
                  onRemove={(id) => removeRight(form.templategroup_rights, setTemplateRights, id)}
                />
              </TabsContent>

              <TabsContent value="4">
                <p className="mb-3 text-sm text-text-muted">
                  Filter problems visible to this group by host group and tag:
                </p>
                <div className="flex flex-col gap-2">
                  {form.tag_filters.map((tf, idx) => (
                    <div key={tf._key} className="flex items-center gap-2">
                      <Select
                        value={tf.groupid || undefined}
                        onValueChange={(v) => patchFilter(idx, { groupid: v })}
                      >
                        <SelectTrigger aria-label="Host group" className="w-[200px]">
                          <SelectValue placeholder="Host group" />
                        </SelectTrigger>
                        <SelectContent>
                          {hostGroups.map((g) => (
                            <SelectItem key={g.groupid} value={g.groupid}>
                              {g.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        aria-label="Tag"
                        placeholder="Tag"
                        value={tf.tag}
                        onChange={(e) => patchFilter(idx, { tag: e.target.value })}
                      />
                      <Input
                        aria-label="Value"
                        placeholder="Value"
                        value={tf.value}
                        onChange={(e) => patchFilter(idx, { value: e.target.value })}
                      />
                      <button
                        type="button"
                        aria-label="Remove filter"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            tag_filters: f.tag_filters.filter((_, i) => i !== idx),
                          }))
                        }
                        className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  ))}
                  <div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          tag_filters: [
                            ...f.tag_filters,
                            {
                              _key: generateId(),
                              groupid: hostGroups[0]?.groupid ?? "",
                              tag: "",
                              value: "",
                            },
                          ],
                        }))
                      }
                    >
                      <Plus className="size-4" />
                      Add filter
                    </Button>
                  </div>
                </div>
              </TabsContent>
            </div>
          </Tabs>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={saving || !form.name.trim()}>
              {saving ? (
                <Loader2 className="size-4 animate-spin" />
              ) : editTarget ? (
                "Save changes"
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
        description={`The ${deleteTarget?.user_count ?? 0} member${deleteTarget?.user_count === 1 ? "" : "s"} lose the host and template permissions this group gave them. Zabbix refuses if that would leave someone in no group at all. This cannot be undone.`}
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
