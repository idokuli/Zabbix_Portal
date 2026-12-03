"use client";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import { generateId } from "../../app/utils";

const Field = ({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <div className={cn("flex flex-col gap-1.5", className)}>
    <Label>{label}</Label>
    {children}
    {hint && <p className="text-xs text-text-muted">{hint}</p>}
  </div>
);

const CheckRow = ({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) => {
  const id = useId();
  return (
    <div className="flex items-center gap-2.5 py-1">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="cursor-pointer text-sm font-normal text-text">
        {label}
      </Label>
    </div>
  );
};

const SmallHeading = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs font-semibold text-text-muted">{children}</p>
);

// ── Types ──────────────────────────────────────────────────────────────────

export type ProvisionGroup = {
  _key: string;
  name: string;
  roleid: string;
  user_groups: string[];
};

export type ProvisionMedia = {
  _key: string;
  name: string;
  mediatypeid: string;
  attribute: string;
  period: string;
  severity: number;
  active: number;
};

export type LdapServerForm = {
  name: string;
  host: string;
  port: string;
  base_dn: string;
  search_attribute: string;
  bind_dn: string;
  bind_password: string;
  description: string;
  provision_status: string;
  start_tls: string;
  search_filter: string;
  group_name: string;
  group_member: string;
  user_username: string;
  user_lastname: string;
  provision_groups: Omit<ProvisionGroup, "_key">[];
  provision_media: Omit<ProvisionMedia, "_key">[];
};

export const EMPTY_LDAP_FORM: LdapServerForm = {
  name: "",
  host: "",
  port: "389",
  base_dn: "",
  search_attribute: "",
  bind_dn: "",
  bind_password: "",
  description: "",
  provision_status: "0",
  start_tls: "0",
  search_filter: "",
  group_name: "",
  group_member: "",
  user_username: "",
  user_lastname: "",
  provision_groups: [],
  provision_media: [],
};

const SEVERITY_BITS = [
  { label: "Not classified", bit: 1 },
  { label: "Information", bit: 2 },
  { label: "Warning", bit: 4 },
  { label: "Average", bit: 8 },
  { label: "High", bit: 16 },
  { label: "Disaster", bit: 32 },
];

// ── User group mapping sub-dialog ─────────────────────────────────────────

const GroupMappingDialog = ({
  open,
  initial,
  userGroups,
  roles,
  onClose,
  onAdd,
}: {
  open: boolean;
  initial?: ProvisionGroup;
  userGroups: Array<{ usrgrpid: string; name: string }>;
  roles: Array<{ roleid: string; name: string }>;
  onClose: () => void;
  onAdd: (g: Omit<ProvisionGroup, "_key">) => void;
}) => {
  const [name, setName] = useState("");
  const [roleid, setRoleid] = useState("");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setRoleid(initial?.roleid ?? "");
      setSelectedGroups(initial?.user_groups ?? []);
    }
  }, [open, initial]);

  const toggleGroup = (id: string) =>
    setSelectedGroups((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const valid = name.trim() && roleid && selectedGroups.length > 0;

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {initial ? "Edit user group mapping" : "New user group mapping"}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="LDAP group pattern *" hint="e.g. cn=admins,ou=groups,dc=example,dc=com">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label="User groups *">
            <div className="ov-scrollbar max-h-[180px] overflow-y-auto rounded-[var(--radius-md)] border border-border px-3 py-1">
              {userGroups.length === 0 ? (
                <p className="py-2 text-sm text-text-muted">No user groups available</p>
              ) : (
                userGroups.map((g) => (
                  <CheckRow
                    key={g.usrgrpid}
                    label={g.name}
                    checked={selectedGroups.includes(g.usrgrpid)}
                    onChange={() => toggleGroup(g.usrgrpid)}
                  />
                ))
              )}
            </div>
          </Field>
          <Field label="User role *">
            <Select value={roleid || undefined} onValueChange={setRoleid}>
              <SelectTrigger>
                <SelectValue placeholder="Select a role" />
              </SelectTrigger>
              <SelectContent>
                {roles.map((r) => (
                  <SelectItem key={r.roleid} value={r.roleid}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              onAdd({ name: name.trim(), roleid, user_groups: selectedGroups });
              onClose();
            }}
          >
            {initial ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ── Media type mapping sub-dialog ─────────────────────────────────────────

const MediaMappingDialog = ({
  open,
  initial,
  mediaTypes,
  onClose,
  onAdd,
}: {
  open: boolean;
  initial?: ProvisionMedia;
  mediaTypes: Array<{ mediatypeid: string; name: string }>;
  onClose: () => void;
  onAdd: (m: Omit<ProvisionMedia, "_key">) => void;
}) => {
  const [name, setName] = useState("");
  const [mediatypeid, setMediatypeid] = useState("");
  const [attribute, setAttribute] = useState("");
  const [period, setPeriod] = useState("1-7,00:00-24:00");
  const [severity, setSeverity] = useState(63);
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (open) {
      setName(initial?.name ?? "");
      setMediatypeid(initial?.mediatypeid ?? "");
      setAttribute(initial?.attribute ?? "");
      setPeriod(initial?.period ?? "1-7,00:00-24:00");
      setSeverity(initial?.severity ?? 63);
      setActive(initial?.active ?? 0);
    }
  }, [open, initial]);

  const toggleBit = (bit: number) => setSeverity((s) => s ^ bit);
  const valid = name.trim() && mediatypeid && attribute.trim();

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {initial ? "Edit media type mapping" : "New media type mapping"}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <Field label="Name *">
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </Field>
          <Field label="Media type *">
            <Select value={mediatypeid || undefined} onValueChange={setMediatypeid}>
              <SelectTrigger>
                <SelectValue placeholder="Select media type" />
              </SelectTrigger>
              <SelectContent>
                {mediaTypes.map((m) => (
                  <SelectItem key={m.mediatypeid} value={m.mediatypeid}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Attribute *">
            <Input
              value={attribute}
              onChange={(e) => setAttribute(e.target.value)}
              placeholder="email"
            />
          </Field>
          <p className="border-t border-border pt-3 text-sm font-semibold text-text">User media</p>
          <Field label="When active *" hint="e.g. 1-7,00:00-24:00">
            <Input value={period} onChange={(e) => setPeriod(e.target.value)} />
          </Field>
          <div>
            <SmallHeading>Use if severity</SmallHeading>
            {SEVERITY_BITS.map(({ label, bit }) => (
              <CheckRow
                key={bit}
                label={label}
                checked={!!(severity & bit)}
                onChange={() => toggleBit(bit)}
              />
            ))}
          </div>
          <CheckRow
            label="Create enabled"
            checked={active === 0}
            onChange={(v) => setActive(v ? 0 : 1)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!valid}
            onClick={() => {
              onAdd({
                name: name.trim(),
                mediatypeid,
                attribute: attribute.trim(),
                period,
                severity,
                active,
              });
              onClose();
            }}
          >
            {initial ? "Save" : "Add"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

// ── Main dialog ───────────────────────────────────────────────────────────

export const LdapServerDialog = ({
  open,
  editId,
  initialForm,
  onClose,
  onSaved,
  showToast,
}: {
  open: boolean;
  editId: string | null;
  initialForm: LdapServerForm;
  onClose: () => void;
  onSaved: () => void;
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [form, setForm] = useState<LdapServerForm>(initialForm);
  // UI-only toggle: memberOf (0) vs groupOfNames (1) — not a real Zabbix API field
  const [groupConfig, setGroupConfig] = useState("0");
  const [saving, setSaving] = useState(false);
  const [testOpen, setTestOpen] = useState(false);
  const [testUsername, setTestUsername] = useState("");
  const [testPassword, setTestPassword] = useState("");
  const [testing, setTesting] = useState(false);

  // Provision state
  const [provisionGroups, setProvisionGroups] = useState<ProvisionGroup[]>([]);
  const [provisionMedia, setProvisionMedia] = useState<ProvisionMedia[]>([]);
  const [groupDialogOpen, setGroupDialogOpen] = useState(false);
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const [editGroupIdx, setEditGroupIdx] = useState<number | null>(null);
  const [editMediaIdx, setEditMediaIdx] = useState<number | null>(null);

  // Dropdown data (lazy loaded)
  const [userGroups, setUserGroups] = useState<Array<{ usrgrpid: string; name: string }>>([]);
  const [roles, setRoles] = useState<Array<{ roleid: string; name: string }>>([]);
  const [mediaTypes, setMediaTypes] = useState<Array<{ mediatypeid: string; name: string }>>([]);
  const [dropdownsLoaded, setDropdownsLoaded] = useState(false);

  // biome-ignore lint/correctness/useExhaustiveDependencies: open is an intentional trigger to reset form on dialog reopen
  useEffect(() => {
    setForm(initialForm);
    setGroupConfig("0");
    setTestUsername("");
    setTestPassword("");
    setProvisionGroups(
      (initialForm.provision_groups ?? []).map((g) => ({ _key: generateId(), ...g })),
    );
    setProvisionMedia(
      (initialForm.provision_media ?? []).map((m) => ({ _key: generateId(), ...m })),
    );
    setDropdownsLoaded(false);
  }, [initialForm, open]);

  // Load dropdowns when JIT provisioning is toggled on (or on open if already on)
  const loadDropdowns = async () => {
    if (dropdownsLoaded) {
      return;
    }
    try {
      const [ugRes, rolesRes, mtRes] = await Promise.all([
        api.listUserGroups(),
        api.listZabbixRoles(),
        api.listMediaTypes(),
      ]);
      setUserGroups(ugRes.groups.map((g) => ({ usrgrpid: g.usrgrpid, name: g.name })));
      setRoles(rolesRes.roles.map((r) => ({ roleid: r.roleid, name: r.name })));
      setMediaTypes(mtRes.media_types.map((m) => ({ mediatypeid: m.mediatypeid, name: m.name })));
      setDropdownsLoaded(true);
    } catch (e) {
      showToast(
        `Could not load LDAP dropdowns: ${e instanceof Error ? e.message : String(e)}`,
        "error",
      );
    }
  };

  const set = (key: keyof LdapServerForm, val: string) => setForm((f) => ({ ...f, [key]: val }));

  const onSave = async () => {
    if (!(form.name && form.host && form.base_dn && form.search_attribute)) {
      showToast("Name, Host, Base DN and Search attribute are required.", "error");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        host: form.host,
        port: Number(form.port) || 389,
        base_dn: form.base_dn,
        search_attribute: form.search_attribute,
        bind_dn: form.bind_dn,
        bind_password: form.bind_password,
        description: form.description,
        start_tls: Number(form.start_tls),
        search_filter: form.search_filter,
        provision_status: Number(form.provision_status),
        group_name: form.group_name,
        group_member: form.group_member,
        user_username: form.user_username,
        user_lastname: form.user_lastname,
        provision_groups: provisionGroups.map(({ _key: _, ...g }) => g),
        provision_media: provisionMedia.map(({ _key: _, ...m }) => m),
      };
      if (editId) {
        await api.updateLdapServer(editId, payload);
        showToast("LDAP server updated.", "success");
      } else {
        await api.createLdapServer(payload);
        showToast("LDAP server added.", "success");
      }
      onSaved();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const onTest = async () => {
    setTesting(true);
    try {
      const res = await api.testLdapConnection({
        host: form.host,
        port: Number(form.port) || 389,
        base_dn: form.base_dn,
        search_attribute: form.search_attribute,
        bind_dn: form.bind_dn || undefined,
        bind_password: form.bind_password || undefined,
        start_tls: Number(form.start_tls),
        search_filter: form.search_filter || undefined,
        ...(editId ? { userdirectoryid: editId } : {}),
        test_username: testUsername,
        test_password: testPassword,
      });
      if (res.result) {
        showToast(`LDAP connection succeeded for "${testUsername}".`, "success");
        setTestOpen(false);
      } else {
        showToast("LDAP connection test failed.", "error");
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setTesting(false);
    }
  };

  const isJIT = form.provision_status === "1";

  const addOrEditGroup = (g: Omit<ProvisionGroup, "_key">) => {
    if (editGroupIdx !== null) {
      setProvisionGroups((prev) =>
        prev.map((item, i) => (i === editGroupIdx ? { ...item, ...g } : item)),
      );
    } else {
      setProvisionGroups((prev) => [...prev, { _key: generateId(), ...g }]);
    }
    setEditGroupIdx(null);
  };

  const addOrEditMedia = (m: Omit<ProvisionMedia, "_key">) => {
    if (editMediaIdx !== null) {
      setProvisionMedia((prev) =>
        prev.map((item, i) => (i === editMediaIdx ? { ...item, ...m } : item)),
      );
    } else {
      setProvisionMedia((prev) => [...prev, { _key: generateId(), ...m }]);
    }
    setEditMediaIdx(null);
  };

  const roleLabel = (roleid: string) => roles.find((r) => r.roleid === roleid)?.name ?? roleid;
  const groupNames = (ids: string[]) =>
    ids.map((id) => userGroups.find((g) => g.usrgrpid === id)?.name ?? id).join(", ");
  const mediaLabel = (id: string) => mediaTypes.find((m) => m.mediatypeid === id)?.name ?? id;

  const removeBtn = (label: string, onClick: () => void) => (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          onClick={onClick}
          className="cursor-pointer rounded p-1 text-danger hover:bg-danger-soft"
        >
          <Trash2 className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Remove</TooltipContent>
    </Tooltip>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editId ? "Edit LDAP server" : "Add LDAP server"}</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-4">
            <Field label="Name *">
              <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
            </Field>
            <Field label="Host *">
              <Input
                value={form.host}
                onChange={(e) => set("host", e.target.value)}
                placeholder="ldap.example.com"
              />
            </Field>
            <Field label="Port *" className="w-[130px]">
              <Input
                type="number"
                min={1}
                max={65535}
                value={form.port}
                onChange={(e) => set("port", e.target.value)}
              />
            </Field>
            <Field label="Base DN *">
              <Input
                value={form.base_dn}
                onChange={(e) => set("base_dn", e.target.value)}
                placeholder="dc=example,dc=com"
              />
            </Field>
            <Field label="Search attribute *">
              <Input
                value={form.search_attribute}
                onChange={(e) => set("search_attribute", e.target.value)}
                placeholder="uid"
              />
            </Field>
            <Field label="Bind DN">
              <Input
                value={form.bind_dn}
                onChange={(e) => set("bind_dn", e.target.value)}
                placeholder="cn=admin,dc=example,dc=com"
              />
            </Field>
            <Field
              label="Bind password"
              hint={editId ? "Leave blank to keep the existing password." : undefined}
            >
              <Input
                type="password"
                value={form.bind_password}
                onChange={(e) => set("bind_password", e.target.value)}
              />
            </Field>
            <Field label="Description">
              <Textarea
                rows={2}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>

            <CheckRow
              label="Configure JIT provisioning"
              checked={isJIT}
              onChange={(v) => {
                set("provision_status", v ? "1" : "0");
                if (v) {
                  void loadDropdowns();
                }
              }}
            />

            {isJIT && (
              <div className="flex flex-col gap-4 rounded-[var(--radius-md)] border border-border p-4">
                <div className="flex flex-col gap-1.5">
                  <SmallHeading>Group configuration</SmallHeading>
                  <div className="inline-flex w-fit overflow-hidden rounded-[var(--radius-sm)] border border-border-strong">
                    {[
                      { v: "0", label: "memberOf" },
                      { v: "1", label: "groupOfNames" },
                    ].map((o) => (
                      <button
                        key={o.v}
                        type="button"
                        aria-pressed={groupConfig === o.v}
                        onClick={() => setGroupConfig(o.v)}
                        className={cn(
                          "cursor-pointer px-4 py-1.5 text-[0.8125rem] font-medium",
                          groupConfig === o.v
                            ? "bg-accent-soft text-accent"
                            : "text-text-muted hover:bg-surface-raised",
                        )}
                      >
                        {o.label}
                      </button>
                    ))}
                  </div>
                </div>

                <Field label="Group name attribute">
                  <Input
                    value={form.group_name}
                    onChange={(e) => set("group_name", e.target.value)}
                  />
                </Field>
                <Field label="User group membership attribute">
                  <Input
                    value={form.group_member}
                    onChange={(e) => set("group_member", e.target.value)}
                    placeholder="memberOf"
                  />
                </Field>
                <Field label="User name attribute">
                  <Input
                    value={form.user_username}
                    onChange={(e) => set("user_username", e.target.value)}
                  />
                </Field>
                <Field label="User last name attribute">
                  <Input
                    value={form.user_lastname}
                    onChange={(e) => set("user_lastname", e.target.value)}
                  />
                </Field>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <SmallHeading>User group mapping</SmallHeading>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditGroupIdx(null);
                        setGroupDialogOpen(true);
                      }}
                    >
                      <Plus className="size-4" />
                      Add
                    </Button>
                  </div>
                  {provisionGroups.length === 0 ? (
                    <p className="text-xs text-text-muted">No mappings defined.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>LDAP group pattern</TableHead>
                          <TableHead>User groups</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead className="w-[40px]">
                            <span className="sr-only">Remove</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {provisionGroups.map((g, i) => (
                          <TableRow
                            key={g._key}
                            className="cursor-pointer"
                            onClick={() => {
                              setEditGroupIdx(i);
                              setGroupDialogOpen(true);
                            }}
                          >
                            <TableCell className="max-w-[140px] truncate font-mono text-xs">
                              {g.name}
                            </TableCell>
                            <TableCell className="text-xs">
                              {dropdownsLoaded ? (
                                groupNames(g.user_groups)
                              ) : (
                                <Badge variant="neutral">{g.user_groups.length}</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-xs">
                              {dropdownsLoaded ? roleLabel(g.roleid) : g.roleid}
                            </TableCell>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              {removeBtn(`Remove mapping ${g.name}`, () =>
                                setProvisionGroups((prev) => prev.filter((_, j) => j !== i)),
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <SmallHeading>Media type mapping</SmallHeading>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditMediaIdx(null);
                        setMediaDialogOpen(true);
                      }}
                    >
                      <Plus className="size-4" />
                      Add
                    </Button>
                  </div>
                  {provisionMedia.length === 0 ? (
                    <p className="text-xs text-text-muted">No mappings defined.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Media type</TableHead>
                          <TableHead>Attribute</TableHead>
                          <TableHead className="w-[40px]">
                            <span className="sr-only">Remove</span>
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {provisionMedia.map((m, i) => (
                          <TableRow
                            key={m._key}
                            className="cursor-pointer"
                            onClick={() => {
                              setEditMediaIdx(i);
                              setMediaDialogOpen(true);
                            }}
                          >
                            <TableCell className="text-xs">{m.name}</TableCell>
                            <TableCell className="text-xs">
                              {dropdownsLoaded ? mediaLabel(m.mediatypeid) : m.mediatypeid}
                            </TableCell>
                            <TableCell className="text-xs">{m.attribute}</TableCell>
                            <TableCell onClick={(e) => e.stopPropagation()}>
                              {removeBtn(`Remove mapping ${m.name}`, () =>
                                setProvisionMedia((prev) => prev.filter((_, j) => j !== i)),
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-border pt-4">
              <p className="text-sm font-semibold text-text">Advanced configuration</p>
              <CheckRow
                label="StartTLS"
                checked={form.start_tls === "1"}
                onChange={(v) => set("start_tls", v ? "1" : "0")}
              />
              <Field label="Search filter">
                <Input
                  value={form.search_filter}
                  onChange={(e) => set("search_filter", e.target.value)}
                  placeholder="(%(attr)=%(user))"
                />
              </Field>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="outline"
              onClick={() => setTestOpen(true)}
              disabled={!(form.host && form.base_dn && form.search_attribute)}
            >
              Test
            </Button>
            <Button onClick={() => void onSave()} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : editId ? "Update" : "Add"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={testOpen} onOpenChange={(v) => !v && setTestOpen(false)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Test LDAP connection</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-text-muted">
            Binds to the LDAP server and attempts to authenticate this user.
          </p>
          <div className="flex flex-col gap-4">
            <Field label="LDAP username">
              <Input
                value={testUsername}
                onChange={(e) => setTestUsername(e.target.value)}
                autoFocus
              />
            </Field>
            <Field label="Password">
              <Input
                type="password"
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTestOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => void onTest()}
              disabled={testing || !testUsername || !testPassword}
            >
              {testing ? <Loader2 className="size-4 animate-spin" /> : "Test"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GroupMappingDialog
        open={groupDialogOpen}
        initial={editGroupIdx !== null ? provisionGroups[editGroupIdx] : undefined}
        userGroups={userGroups}
        roles={roles}
        onClose={() => {
          setGroupDialogOpen(false);
          setEditGroupIdx(null);
        }}
        onAdd={addOrEditGroup}
      />
      <MediaMappingDialog
        open={mediaDialogOpen}
        initial={editMediaIdx !== null ? provisionMedia[editMediaIdx] : undefined}
        mediaTypes={mediaTypes}
        onClose={() => {
          setMediaDialogOpen(false);
          setEditMediaIdx(null);
        }}
        onAdd={addOrEditMedia}
      />
    </>
  );
};
