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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { ConfirmDelete } from "./shared";

const SwitchRow = ({
  checked,
  onChange,
  label,
  strong,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  strong?: boolean;
}) => (
  <div className="flex items-center gap-2.5 py-0.5">
    <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    <span className={cn("text-sm", strong ? "font-semibold text-text" : "text-text-muted")}>
      {label}
    </span>
  </div>
);

const AccessSelect = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
}) => (
  <div className="flex w-[200px] flex-col gap-1.5">
    <Label>{label}</Label>
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="0">All</SelectItem>
        <SelectItem value="1">None</SelectItem>
      </SelectContent>
    </Select>
  </div>
);

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <p className="border-t border-border pt-4 text-sm font-semibold text-text">{children}</p>
);

// ── Roles ─────────────────────────────────────────────────────────────

type Role = {
  roleid: string;
  name: string;
  type: number;
  type_label: string;
  readonly: number;
  rule_count: number;
};

// Zabbix restricts individual UI elements to a minimum role "type" — User (1),
// Admin (2), or Super admin (3) — independent of which section they live under.
// `minType` defaults to 1 (available to every type) when omitted. Sending a ui
// rule for an element the role's type doesn't support is rejected by Zabbix with
// `UI element "X" is not available for user role "Y"`, so both the checkbox list
// AND the submitted payload must be filtered by the currently selected type —
// see `visibleItemNames()`, used by both the dialog render and `onAdd()`.
type UiItem = { name: string; label: string; minType?: number };
type UiSection = { label: string; minType?: number; items: UiItem[] };

const UI_SECTIONS: UiSection[] = [
  {
    label: "Dashboards",
    items: [{ name: "monitoring.dashboard", label: "Dashboards" }],
  },
  {
    label: "Monitoring",
    items: [
      { name: "monitoring.problems", label: "Problems" },
      { name: "monitoring.hosts", label: "Hosts" },
      { name: "monitoring.latest_data", label: "Latest data" },
      { name: "monitoring.maps", label: "Maps" },
      { name: "monitoring.discovery", label: "Discovery", minType: 2 },
    ],
  },
  {
    label: "Services",
    items: [
      { name: "services.services", label: "Services" },
      { name: "services.sla", label: "SLA" },
      { name: "services.sla_report", label: "SLA report" },
    ],
  },
  {
    label: "Inventory",
    items: [
      { name: "inventory.overview", label: "Overview" },
      { name: "inventory.hosts", label: "Hosts" },
    ],
  },
  {
    label: "Reports",
    items: [
      { name: "reports.availability_report", label: "Availability report" },
      { name: "reports.top_triggers", label: "Top 100 triggers" },
      { name: "reports.notifications", label: "Notifications", minType: 2 },
      { name: "reports.system_info", label: "System information", minType: 3 },
      { name: "reports.scheduled_reports", label: "Scheduled reports", minType: 3 },
      { name: "reports.audit_log", label: "Audit log", minType: 3 },
      { name: "reports.action_log", label: "Action log", minType: 3 },
    ],
  },
  {
    label: "Data collection",
    minType: 2,
    items: [
      { name: "data_collection.template_groups", label: "Template groups" },
      { name: "data_collection.host_groups", label: "Host groups" },
      { name: "data_collection.hosts", label: "Hosts" },
      { name: "data_collection.maintenance", label: "Maintenance" },
      { name: "data_collection.templates", label: "Templates" },
      { name: "data_collection.discovery", label: "Discovery" },
      { name: "data_collection.event_correlation", label: "Event correlation" },
    ],
  },
  {
    label: "Alerts",
    minType: 2,
    items: [
      { name: "alerts.trigger_actions", label: "Trigger actions" },
      { name: "alerts.service_actions", label: "Service actions" },
      { name: "alerts.discovery_actions", label: "Discovery actions" },
      { name: "alerts.autoregistration_actions", label: "Autoregistration actions" },
      { name: "alerts.internal_actions", label: "Internal actions" },
      { name: "alerts.media_types", label: "Media types" },
      { name: "alerts.scripts", label: "Scripts" },
    ],
  },
  {
    label: "Users",
    // Only Super admins manage other users/roles/auth settings in Zabbix — Admin-type
    // roles cannot, so this (like Administration below) needs type 3, not just 2.
    minType: 3,
    items: [
      { name: "users.user_groups", label: "User groups" },
      { name: "users.users", label: "Users" },
      { name: "users.user_roles", label: "User roles" },
      { name: "users.api_tokens", label: "API tokens" },
      { name: "users.authentication", label: "Authentication" },
    ],
  },
  {
    label: "Administration",
    minType: 3,
    items: [
      { name: "administration.general", label: "General" },
      { name: "administration.audit_log", label: "Audit log" },
      { name: "administration.housekeeping", label: "Housekeeping" },
      { name: "administration.proxy_groups", label: "Proxy groups" },
      { name: "administration.proxies", label: "Proxies" },
      { name: "administration.macros", label: "Macros" },
      { name: "administration.queue", label: "Queue" },
    ],
  },
];

const isMinTypeMet = (minType: number | undefined, roleType: number) => roleType >= (minType ?? 1);

// Every UI element name available to a given role type, across all sections — the
// single source of truth for both what the dialog renders and what gets submitted.
const visibleItemNames = (roleType: number): Set<string> => {
  const names = new Set<string>();
  for (const section of UI_SECTIONS) {
    if (!isMinTypeMet(section.minType, roleType)) {
      continue;
    }
    for (const item of section.items) {
      if (isMinTypeMet(item.minType, roleType)) {
        names.add(item.name);
      }
    }
  }
  return names;
};

const makeDefaultUiAccess = (): Record<string, boolean> => {
  const acc: Record<string, boolean> = {};
  for (const section of UI_SECTIONS) {
    for (const item of section.items) {
      acc[item.name] = true;
    }
  }
  return acc;
};

const makeDefaultRoleForm = () => ({
  name: "",
  type: 1,
  ui_access: makeDefaultUiAccess(),
  ui_default_access: 1,
  services_read_mode: 0,
  services_write_mode: 0,
  modules_default_access: 1,
  api_access: 1,
});

export const RolesTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const tick = useRefreshTick();
  const [items, setItems] = useState<Role[]>([]);
  const [loading, setLoading] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Role | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(makeDefaultRoleForm());
  const [editName, setEditName] = useState("");

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const r = await api.listZabbixRoles();
        setItems(r.roles);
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
      // Only send ui rules for elements Zabbix actually allows at this role type —
      // form.ui_access can hold stale `true` values left over from a higher type
      // that was since switched away from, and Zabbix rejects those outright.
      const allowedNames = visibleItemNames(form.type);
      const ui_access = Object.fromEntries(
        Object.entries(form.ui_access).filter(([name]) => allowedNames.has(name)),
      );
      await api.createRole({
        name: form.name,
        type: form.type,
        ui_access,
        ui_default_access: form.ui_default_access,
        services_read_mode: form.services_read_mode,
        services_write_mode: form.services_write_mode,
        modules_default_access: form.modules_default_access,
        api_access: form.api_access,
      });
      showToast("Role created.", "success");
      setAddOpen(false);
      setForm(makeDefaultRoleForm());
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
      await api.updateRole(editTarget.roleid, { name: editName });
      showToast("Role renamed.", "success");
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
      await api.deleteRole(deleteTarget.roleid);
      showToast("Role deleted.", "success");
      setDeleteTarget(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const toggleUi = (name: string, val: boolean) =>
    setForm((f) => ({ ...f, ui_access: { ...f.ui_access, [name]: val } }));
  const toggleSection = (items: UiItem[], val: boolean) =>
    setForm((f) => {
      const updated = { ...f.ui_access };
      for (const item of items) {
        updated[item.name] = val;
      }
      return { ...f, ui_access: updated };
    });
  const sectionAllChecked = (items: UiItem[]) => items.every((it) => form.ui_access[it.name]);

  // A section renders as long as at least one of its items is available at the
  // selected role type; items individually restricted above that type (e.g. Reports'
  // Audit log, which needs Super admin) are filtered out per-section below.
  const visibleSections = UI_SECTIONS.filter((section) => isMinTypeMet(section.minType, form.type))
    .map((section) => ({
      ...section,
      visibleItems: section.items.filter((item) => isMinTypeMet(item.minType, form.type)),
    }))
    .filter((section) => section.visibleItems.length > 0);

  return (
    <>
      <TabHeader
        title="Zabbix roles"
        description="Roles inside Zabbix: what a Zabbix user can see and do in the Zabbix interface and API. These are separate from the portal's own roles under Users → Roles & permissions."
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
            <Button
              size="sm"
              onClick={() => {
                setForm(makeDefaultRoleForm());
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
            <TableHead className="w-[130px]">User type</TableHead>
            <TableHead className="w-[80px]">Rules</TableHead>
            <TableHead className="w-[100px]">Built-in</TableHead>
            <TableHead className="w-[90px]">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-4 text-text-muted">
                No roles found.
              </TableCell>
            </TableRow>
          ) : (
            items.map((r) => (
              <TableRow key={r.roleid}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell>
                  <Badge variant="neutral">{r.type_label}</Badge>
                </TableCell>
                <TableCell className="text-text-muted">{r.rule_count}</TableCell>
                <TableCell>
                  {r.readonly === 1 ? (
                    <Badge variant="neutral">Built-in</Badge>
                  ) : (
                    <span className="text-text-faint">—</span>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex gap-0.5">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          aria-label={`Rename ${r.name}`}
                          onClick={() => {
                            setEditTarget(r);
                            setEditName(r.name);
                          }}
                          className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
                        >
                          <Pencil className="size-[15px]" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Rename</TooltipContent>
                    </Tooltip>
                    {r.readonly !== 1 && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            aria-label={`Delete ${r.name}`}
                            onClick={() => setDeleteTarget(r)}
                            className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
                          >
                            <Trash2 className="size-[15px]" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Delete</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Create role</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <div className="flex gap-3">
              <div className="flex flex-1 flex-col gap-1.5">
                <Label>Name *</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="flex w-[180px] flex-col gap-1.5">
                <Label>User type</Label>
                <Select
                  value={String(form.type)}
                  onValueChange={(v) => setForm((f) => ({ ...f, type: Number(v) }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">User</SelectItem>
                    <SelectItem value="2">Admin</SelectItem>
                    <SelectItem value="3">Super admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <SectionTitle>Access to UI elements</SectionTitle>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {visibleSections.map((section) => (
                <div
                  key={section.label}
                  className="rounded-[var(--radius-md)] border border-border p-3"
                >
                  <SwitchRow
                    strong
                    label={section.label}
                    checked={sectionAllChecked(section.visibleItems)}
                    onChange={(v) => toggleSection(section.visibleItems, v)}
                  />
                  <div className="mt-1 pl-3">
                    {section.visibleItems.map((item) => (
                      <SwitchRow
                        key={item.name}
                        label={item.label}
                        checked={!!form.ui_access[item.name]}
                        onChange={(v) => toggleUi(item.name, v)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <SwitchRow
              label="Default access to new UI elements"
              checked={form.ui_default_access === 1}
              onChange={(v) => setForm((f) => ({ ...f, ui_default_access: v ? 1 : 0 }))}
            />

            <SectionTitle>Access to services</SectionTitle>
            <div className="flex gap-3">
              <AccessSelect
                label="Read access"
                value={form.services_read_mode}
                onChange={(v) => setForm((f) => ({ ...f, services_read_mode: v }))}
              />
              <AccessSelect
                label="Write access"
                value={form.services_write_mode}
                onChange={(v) => setForm((f) => ({ ...f, services_write_mode: v }))}
              />
            </div>

            <SectionTitle>Access to modules</SectionTitle>
            <SwitchRow
              label="Default access to new modules"
              checked={form.modules_default_access === 1}
              onChange={(v) => setForm((f) => ({ ...f, modules_default_access: v ? 1 : 0 }))}
            />

            <SectionTitle>API access</SectionTitle>
            <SwitchRow
              label="Enabled"
              checked={form.api_access === 1}
              onChange={(v) => setForm((f) => ({ ...f, api_access: v ? 1 : 0 }))}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onAdd()} disabled={saving || !form.name.trim()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!editTarget} onOpenChange={(v) => !v && setEditTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename role</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label>Name *</Label>
            <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button onClick={() => void onEdit()} disabled={saving || !editName.trim()}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDelete
        open={!!deleteTarget}
        name={deleteTarget?.name ?? ""}
        description="Zabbix refuses to delete a role that users still have, so move them to another role first. This cannot be undone."
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </>
  );
};
