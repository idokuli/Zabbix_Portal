"use client";
import { Loader2, Pencil, Plus, RefreshCw, Star, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { EMPTY_LDAP_FORM, LdapServerDialog, type LdapServerForm } from "./LdapServerDialog";

const AUTH_TYPE_LABELS: Record<string, string> = { "0": "Internal", "1": "LDAP", "2": "SAML" };

const PASSWD_RULES: Array<{ bit: number; label: string }> = [
  { bit: 1, label: "Avoid easy-to-guess passwords" },
  { bit: 2, label: "Must contain uppercase letters" },
  { bit: 4, label: "Must contain lowercase letters" },
  { bit: 8, label: "Must contain digits" },
  { bit: 16, label: "Must contain special characters" },
];

type LdapServer = {
  userdirectoryid: string;
  name: string;
  host: string;
  port: string;
  base_dn: string;
  bind_dn: string;
  search_attribute: string;
  description: string;
  provision_status: string;
  usrgrp_count: number;
  is_default: boolean;
};

type LdapServerApi = {
  name?: string;
  host?: string;
  port?: string;
  base_dn?: string;
  search_attribute?: string;
  bind_dn?: string;
  description?: string;
  provision_status?: string;
  start_tls?: string;
  search_filter?: string;
  group_name?: string;
  group_member?: string;
  user_username?: string;
  user_lastname?: string;
  provision_groups?: LdapServerForm["provision_groups"];
  provision_media?: LdapServerForm["provision_media"];
};

const orDefault = <T,>(value: T | undefined, fallback: T): T => value ?? fallback;

const buildLdapServerForm = (full: LdapServerApi): LdapServerForm => ({
  name: orDefault(full.name, ""),
  host: orDefault(full.host, ""),
  port: orDefault(full.port, "389"),
  base_dn: orDefault(full.base_dn, ""),
  search_attribute: orDefault(full.search_attribute, ""),
  bind_dn: orDefault(full.bind_dn, ""),
  bind_password: "",
  description: orDefault(full.description, ""),
  provision_status: orDefault(full.provision_status, "0"),
  start_tls: orDefault(full.start_tls, "0"),
  search_filter: orDefault(full.search_filter, ""),
  group_name: orDefault(full.group_name, ""),
  group_member: orDefault(full.group_member, ""),
  user_username: orDefault(full.user_username, ""),
  user_lastname: orDefault(full.user_lastname, ""),
  provision_groups: orDefault(full.provision_groups, []),
  provision_media: orDefault(full.provision_media, []),
});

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

const SectionHeading = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-3 border-b border-border pb-2 text-sm font-semibold text-text">{children}</h3>
);

const IconAction = ({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cn(
          "cursor-pointer rounded p-1",
          danger ? "text-danger hover:bg-danger-soft" : "text-text-muted hover:text-text",
        )}
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

const LdapServerRow = ({
  server,
  onEdit,
  onSetDefault,
  onDeleteRequest,
}: {
  server: LdapServer;
  onEdit: (s: LdapServer) => void;
  onSetDefault: (id: string) => void;
  onDeleteRequest: (s: LdapServer) => void;
}) => (
  <TableRow>
    <TableCell className="font-medium">{server.name}</TableCell>
    <TableCell>{server.host}</TableCell>
    <TableCell className="text-text-muted">{server.usrgrp_count}</TableCell>
    <TableCell>{server.is_default && <Badge variant="success">Yes</Badge>}</TableCell>
    <TableCell>
      <div className="flex gap-0.5">
        <IconAction label={`Edit ${server.name}`} onClick={() => onEdit(server)}>
          <Pencil className="size-4" />
        </IconAction>
        {!server.is_default && (
          <IconAction
            label={`Set ${server.name} as default`}
            onClick={() => onSetDefault(server.userdirectoryid)}
          >
            <Star className="size-4" />
          </IconAction>
        )}
        <IconAction label={`Delete ${server.name}`} danger onClick={() => onDeleteRequest(server)}>
          <Trash2 className="size-4" />
        </IconAction>
      </div>
    </TableCell>
  </TableRow>
);

const LdapServersSection = ({
  ldapServers,
  ldapServersLoading,
  onRefresh,
  onEdit,
  onSetDefault,
  onDeleteRequest,
  onAdd,
}: {
  ldapServers: LdapServer[];
  ldapServersLoading: boolean;
  onRefresh: () => void;
  onEdit: (s: LdapServer) => void;
  onSetDefault: (id: string) => void;
  onDeleteRequest: (s: LdapServer) => void;
  onAdd: () => void;
}) => (
  <div>
    <div className="mb-1 flex items-center justify-between">
      <p className="text-sm font-semibold text-text-muted">Servers</p>
      <IconAction label="Refresh" onClick={onRefresh}>
        <RefreshCw className="size-4" />
      </IconAction>
    </div>
    {ldapServersLoading ? (
      <div className="h-1 animate-pulse rounded bg-accent" />
    ) : (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Host</TableHead>
            <TableHead>User groups</TableHead>
            <TableHead>Default</TableHead>
            <TableHead>Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ldapServers.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-4 text-text-muted">
                No LDAP servers configured yet.
              </TableCell>
            </TableRow>
          ) : (
            ldapServers.map((s) => (
              <LdapServerRow
                key={s.userdirectoryid}
                server={s}
                onEdit={onEdit}
                onSetDefault={onSetDefault}
                onDeleteRequest={onDeleteRequest}
              />
            ))
          )}
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={5}>
              <Button variant="ghost" size="sm" onClick={onAdd}>
                <Plus className="size-4" />
                Add server
              </Button>
            </TableCell>
          </TableRow>
        </TableBody>
      </Table>
    )}
  </div>
);

type PortalLdapConfig = {
  enabled: boolean;
  host: string;
  port: number;
  use_ssl: boolean;
  start_tls: boolean;
  base_dn: string;
  bind_dn: string;
  bind_password: string;
  search_attribute: string;
  search_filter: string;
};

type PortalLdapTestState = { username: string; password: string; loading: boolean; result: string };

const PortalLdapSection = ({
  portalLdap,
  setPortalLdapField,
  portalLdapLoadError,
  ldapServers,
  fillFromLdapServer,
  portalLdapTest,
  setPortalLdapTest,
  runPortalLdapTest,
  savePortalLdap,
  portalLdapSaving,
}: {
  portalLdap: PortalLdapConfig;
  setPortalLdapField: <K extends keyof PortalLdapConfig>(key: K, val: PortalLdapConfig[K]) => void;
  portalLdapLoadError: boolean;
  ldapServers: LdapServer[];
  fillFromLdapServer: (server: LdapServer) => void;
  portalLdapTest: PortalLdapTestState;
  setPortalLdapTest: (fn: (t: PortalLdapTestState) => PortalLdapTestState) => void;
  runPortalLdapTest: () => void;
  savePortalLdap: () => void;
  portalLdapSaving: boolean;
}) => (
  <div
    className={cn(
      "rounded-[var(--radius-lg)] border p-5 transition-colors",
      portalLdap.enabled ? "border-accent" : "border-border",
    )}
  >
    <div className="mb-2 flex items-center gap-2">
      <h3 className="text-sm font-semibold text-text">Portal login (LDAP)</h3>
      {portalLdap.enabled && <Badge variant="success">Enabled</Badge>}
      {portalLdapLoadError && <Badge variant="danger">Load error</Badge>}
    </div>
    <p className="mb-4 text-sm text-text-muted">
      When enabled, users can sign into Overwatch with their LDAP/AD credentials. Accounts are
      created automatically on first login (JIT provisioning) with the <strong>operator</strong>{" "}
      role. The <strong>root</strong> account always uses its local password.
    </p>
    {portalLdapLoadError && (
      <div className="mb-4 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
        Could not load saved configuration — saving now will overwrite it. Refresh to retry.
      </div>
    )}
    <div className="flex flex-col gap-3">
      <SwitchRow
        label="Enable LDAP login for the portal"
        checked={portalLdap.enabled}
        onChange={(v) => setPortalLdapField("enabled", v)}
      />

      {portalLdap.enabled && (
        <div className="flex flex-col gap-3">
          {ldapServers.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs text-text-muted">Pre-fill from a configured server:</p>
              <div className="flex flex-wrap gap-2">
                {ldapServers.map((s) => (
                  <Button
                    key={s.userdirectoryid}
                    variant="outline"
                    size="sm"
                    onClick={() => fillFromLdapServer(s)}
                  >
                    {s.name}
                  </Button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <Field label="Host *" className="flex-1">
              <Input
                value={portalLdap.host}
                onChange={(e) => setPortalLdapField("host", e.target.value)}
                placeholder="ldap.corp.example.com"
              />
            </Field>
            <Field label="Port" className="w-[110px] shrink-0">
              <Input
                type="number"
                value={portalLdap.port}
                onChange={(e) => setPortalLdapField("port", Number(e.target.value))}
              />
            </Field>
          </div>
          <Field label="Base DN *">
            <Input
              value={portalLdap.base_dn}
              onChange={(e) => setPortalLdapField("base_dn", e.target.value)}
              placeholder="dc=corp,dc=example,dc=com"
            />
          </Field>
          <Field label="Search attribute">
            <Input
              value={portalLdap.search_attribute}
              onChange={(e) => setPortalLdapField("search_attribute", e.target.value)}
              placeholder="sAMAccountName (AD) or uid (OpenLDAP)"
            />
          </Field>
          <Field
            label="Bind DN (service account)"
            hint="Leave blank if your LDAP allows anonymous search"
          >
            <Input
              value={portalLdap.bind_dn}
              onChange={(e) => setPortalLdapField("bind_dn", e.target.value)}
              placeholder="cn=svc-overwatch,ou=service,dc=corp,dc=example,dc=com"
            />
          </Field>
          <Field label="Bind password" hint="Leave blank to keep the existing password">
            <Input
              type="password"
              value={portalLdap.bind_password}
              onChange={(e) => setPortalLdapField("bind_password", e.target.value)}
            />
          </Field>
          <Field label="Search filter (optional)">
            <Input
              value={portalLdap.search_filter}
              onChange={(e) => setPortalLdapField("search_filter", e.target.value)}
              placeholder="(%(attr)=%(user))"
            />
          </Field>
          <div className="flex gap-6">
            <SwitchRow
              label="LDAPS (SSL)"
              checked={portalLdap.use_ssl}
              onChange={(v) => setPortalLdapField("use_ssl", v)}
            />
            <SwitchRow
              label="StartTLS"
              checked={portalLdap.start_tls}
              onChange={(v) => setPortalLdapField("start_tls", v)}
            />
          </div>
        </div>
      )}

      <div className="rounded-[var(--radius-md)] border border-border p-3">
        <p className="mb-2 text-xs font-semibold text-text-muted">Test connection</p>
        <div className="flex items-end gap-2">
          <Field label="Test username (optional)" className="flex-1">
            <Input
              value={portalLdapTest.username}
              onChange={(e) => setPortalLdapTest((t) => ({ ...t, username: e.target.value }))}
            />
          </Field>
          <Field label="Test password" className="flex-1">
            <Input
              type="password"
              value={portalLdapTest.password}
              onChange={(e) => setPortalLdapTest((t) => ({ ...t, password: e.target.value }))}
            />
          </Field>
          <Button
            variant="outline"
            onClick={runPortalLdapTest}
            disabled={portalLdapTest.loading || !portalLdap.host}
          >
            {portalLdapTest.loading ? <Loader2 className="size-4 animate-spin" /> : "Test"}
          </Button>
        </div>
        {portalLdapTest.result && (
          <p
            className={cn(
              "mt-2 break-words font-mono text-xs",
              portalLdapTest.result.startsWith("OK") ? "text-success" : "text-danger",
            )}
          >
            {portalLdapTest.result.startsWith("OK") ? "✓ " : "✗ "}
            {portalLdapTest.result}
          </p>
        )}
      </div>

      <div>
        <Button
          size="sm"
          onClick={savePortalLdap}
          disabled={portalLdapSaving || portalLdapLoadError}
        >
          {portalLdapSaving ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            "Save portal login settings"
          )}
        </Button>
      </div>
    </div>
  </div>
);

type AuthForm = Record<string, string | number>;

const SamlSection = ({
  form,
  set,
}: {
  form: AuthForm;
  set: (key: string, val: string | number) => void;
}) => (
  <div>
    <SectionHeading>SAML configuration</SectionHeading>
    <div className="flex flex-col gap-3">
      <Field label="IdP entity ID">
        <Input
          value={String(form.saml_idp_entityid ?? "")}
          onChange={(e) => set("saml_idp_entityid", e.target.value)}
        />
      </Field>
      <Field label="SSO service URL">
        <Input
          value={String(form.saml_sso_url ?? "")}
          onChange={(e) => set("saml_sso_url", e.target.value)}
        />
      </Field>
      <Field label="SLO service URL">
        <Input
          value={String(form.saml_slo_url ?? "")}
          onChange={(e) => set("saml_slo_url", e.target.value)}
        />
      </Field>
      <Field label="SP entity ID">
        <Input
          value={String(form.saml_sp_entityid ?? "")}
          onChange={(e) => set("saml_sp_entityid", e.target.value)}
        />
      </Field>
      <Field label="Username attribute">
        <Input
          value={String(form.saml_username_attribute ?? "")}
          onChange={(e) => set("saml_username_attribute", e.target.value)}
          placeholder="uid"
        />
      </Field>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {[
          { key: "saml_sign_messages", label: "Sign messages" },
          { key: "saml_sign_assertions", label: "Sign assertions" },
          { key: "saml_sign_authn_requests", label: "Sign AuthnRequests" },
          { key: "saml_encrypt_nameid", label: "Encrypt NameID" },
          { key: "saml_encrypt_assertions", label: "Encrypt assertions" },
          { key: "saml_case_sensitive", label: "Case-sensitive" },
        ].map(({ key, label }) => (
          <SwitchRow
            key={key}
            label={label}
            checked={String(form[key] ?? "0") === "1"}
            onChange={(v) => set(key, v ? "1" : "0")}
          />
        ))}
      </div>
    </div>
  </div>
);

const PasswordPolicySection = ({
  form,
  settings,
  set,
  passwdRules,
  toggleRule,
}: {
  form: AuthForm;
  settings: Record<string, string>;
  set: (key: string, val: string | number) => void;
  passwdRules: number;
  toggleRule: (bit: number) => void;
}) => (
  <div>
    <SectionHeading>Password policy</SectionHeading>
    <div className="flex flex-col gap-4">
      <Field label="Minimum password length" className="max-w-[220px]">
        <Input
          type="number"
          min={1}
          max={70}
          value={String(form.passwd_min_length ?? settings.passwd_min_length ?? "8")}
          onChange={(e) => set("passwd_min_length", e.target.value)}
        />
      </Field>
      <div className="flex flex-col gap-2">
        <p className="text-xs font-medium text-text-muted">Password complexity rules</p>
        {PASSWD_RULES.map(({ bit, label }) => (
          <SwitchRow
            key={bit}
            label={label}
            checked={(passwdRules & bit) !== 0}
            onChange={() => toggleRule(bit)}
          />
        ))}
      </div>
    </div>
  </div>
);

const HttpAuthSection = ({
  form,
  settings,
  set,
}: {
  form: AuthForm;
  settings: Record<string, string>;
  set: (key: string, val: string | number) => void;
}) => {
  const httpAuthEnabled =
    String(form.http_auth_enabled ?? settings.http_auth_enabled ?? "0") === "1";
  return (
    <div>
      <SectionHeading>HTTP authentication</SectionHeading>
      <div className="flex flex-col gap-3">
        <SwitchRow
          label="Enable HTTP authentication"
          checked={httpAuthEnabled}
          onChange={(v) => set("http_auth_enabled", v ? "1" : "0")}
        />
        {httpAuthEnabled && (
          <Field label="Strip domains (comma-separated)">
            <Input
              value={String(form.http_strip_domains ?? "")}
              onChange={(e) => set("http_strip_domains", e.target.value)}
              placeholder="DOMAIN,DOMAIN2"
            />
          </Field>
        )}
      </div>
    </div>
  );
};

// ── Main tab ─────────────────────────────────────────────────────────

// The portal's own login (LDAP) and Zabbix's authentication settings are two different things that
// used to share one page, shown under two menu entries. `part` picks one; omit it for both.
export type AuthPart = "portal" | "zabbix";

export const AuthenticationTab = ({
  showToast,
  part,
}: {
  showToast: (m: string, s: "success" | "error") => void;
  part?: AuthPart;
}) => {
  const showPortal = part !== "zabbix";
  const showZabbix = part !== "portal";
  const tick = useRefreshTick();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<Record<string, string | number>>({});

  const [ldapServers, setLdapServers] = useState<LdapServer[]>([]);
  const [ldapServersLoading, setLdapServersLoading] = useState(false);

  const [serverDialogOpen, setServerDialogOpen] = useState(false);
  const [editServerId, setEditServerId] = useState<string | null>(null);
  const [editServerForm, setEditServerForm] = useState<LdapServerForm>(EMPTY_LDAP_FORM);
  const [deleteConfirmServer, setDeleteConfirmServer] = useState<LdapServer | null>(null);

  // Portal login LDAP config (stored in portal DB, separate from Zabbix)
  const [portalLdap, setPortalLdap] = useState({
    enabled: false,
    host: "",
    port: 389,
    use_ssl: false,
    start_tls: false,
    base_dn: "",
    bind_dn: "",
    bind_password: "",
    search_attribute: "sAMAccountName",
    search_filter: "",
  });
  const [portalLdapSaving, setPortalLdapSaving] = useState(false);
  const [portalLdapLoadError, setPortalLdapLoadError] = useState(false);
  const [portalLdapTest, setPortalLdapTest] = useState({
    username: "",
    password: "",
    loading: false,
    result: "",
  });

  const setPortalLdapField = <K extends keyof typeof portalLdap>(
    key: K,
    val: (typeof portalLdap)[K],
  ) => setPortalLdap((p) => ({ ...p, [key]: val }));

  const loadPortalLdap = useCallback(async () => {
    try {
      const cfg = await api.getPortalLdapConfig();
      setPortalLdap((prev) => ({ ...prev, ...cfg, bind_password: "" }));
      setPortalLdapLoadError(false);
    } catch {
      setPortalLdapLoadError(true);
    }
  }, []);

  const savePortalLdap = async () => {
    setPortalLdapSaving(true);
    try {
      await api.savePortalLdapConfig(portalLdap);
      showToast("Portal login settings saved.", "success");
      void loadPortalLdap();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setPortalLdapSaving(false);
    }
  };

  const runPortalLdapTest = async () => {
    setPortalLdapTest((t) => ({ ...t, loading: true, result: "" }));
    try {
      const res = await api.testPortalLdap({
        ...portalLdap,
        test_username: portalLdapTest.username || undefined,
        test_password: portalLdapTest.password || undefined,
      });
      setPortalLdapTest((t) => ({ ...t, result: `OK: ${res.message}` }));
    } catch (e) {
      setPortalLdapTest((t) => ({
        ...t,
        result: `Error: ${e instanceof Error ? e.message : String(e)}`,
      }));
    } finally {
      setPortalLdapTest((t) => ({ ...t, loading: false }));
    }
  };

  const fillFromLdapServer = (server: LdapServer) => {
    setPortalLdap((prev) => ({
      ...prev,
      host: server.host,
      port: Number(server.port),
      base_dn: server.base_dn,
      bind_dn: server.bind_dn,
    }));
  };

  const loadLdapServers = useCallback(async (silent = false) => {
    if (!silent) {
      setLdapServersLoading(true);
    }
    try {
      const { servers } = await api.listLdapServers();
      setLdapServers(servers);
    } catch {
      setLdapServers([]);
    } finally {
      setLdapServersLoading(false);
    }
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const s = await api.getAuthSettings();
        setSettings(s);
        setForm(s);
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
    void loadLdapServers();
    void loadPortalLdap();
  }, [load, loadLdapServers, loadPortalLdap]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
      void loadLdapServers(true);
    }
  }, [tick]);

  const set = (key: string, val: string | number) => setForm((f) => ({ ...f, [key]: val }));

  const AUTH_INT_FIELDS = new Set([
    "authentication_type",
    "http_auth_enabled",
    "http_login_form",
    "http_case_sensitive",
    "ldap_configured",
    "ldap_auth_enabled",
    "ldap_case_sensitive",
    "ldap_jit_status",
    "saml_auth_enabled",
    "saml_sign_messages",
    "saml_sign_assertions",
    "saml_sign_authn_requests",
    "saml_sign_logout_requests",
    "saml_sign_logout_responses",
    "saml_encrypt_nameid",
    "saml_encrypt_assertions",
    "saml_case_sensitive",
    "passwd_min_length",
    "passwd_check_rules",
    "mfa_status",
  ]);

  const onSave = async () => {
    setSaving(true);
    try {
      const payload: Record<string, string | number> = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [
          k,
          AUTH_INT_FIELDS.has(k) && v !== "" ? Number(v) : v,
        ]),
      );
      if (payload.authentication_type === 1) {
        payload.ldap_configured = 1;
      }
      await api.updateAuthSettings(payload);
      showToast("Authentication settings updated.", "success");
      void load();
      void loadLdapServers();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const openAdd = () => {
    setEditServerId(null);
    setEditServerForm(EMPTY_LDAP_FORM);
    setServerDialogOpen(true);
  };

  const openEdit = async (server: LdapServer) => {
    try {
      const full = await api.getLdapServer(server.userdirectoryid);
      setEditServerId(server.userdirectoryid);
      setEditServerForm(buildLdapServerForm(full));
      setServerDialogOpen(true);
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const onDelete = async () => {
    if (!deleteConfirmServer) {
      return;
    }
    try {
      await api.deleteLdapServer(deleteConfirmServer.userdirectoryid);
      showToast("LDAP server deleted.", "success");
      setDeleteConfirmServer(null);
      void loadLdapServers();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setDeleteConfirmServer(null);
    }
  };

  const onSetDefault = async (id: string) => {
    try {
      await api.setDefaultLdapServer(id);
      showToast("Default LDAP server updated.", "success");
      void loadLdapServers();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const authType = String(form.authentication_type ?? settings.authentication_type ?? "0");
  const passwdRules = Number(form.passwd_check_rules ?? settings.passwd_check_rules ?? 0);
  const toggleRule = (bit: number) => {
    const cur = Number(form.passwd_check_rules ?? settings.passwd_check_rules ?? 0);
    set("passwd_check_rules", cur ^ bit);
  };

  const ldapEnabled =
    String(
      form.ldap_configured ??
        form.ldap_auth_enabled ??
        settings.ldap_configured ??
        settings.ldap_auth_enabled ??
        "0",
    ) === "1";
  const jitEnabled = String(form.ldap_jit_status ?? settings.ldap_jit_status ?? "0") === "1";
  const caseSensitive =
    String(form.ldap_case_sensitive ?? settings.ldap_case_sensitive ?? "1") === "1";

  if (loading) {
    return <div className="mt-4 h-1 animate-pulse rounded bg-accent" />;
  }

  const saveLabel = (text: string) => (saving ? <Loader2 className="size-4 animate-spin" /> : text);

  return (
    <div className="flex flex-col gap-6">
      <TabHeader
        title={
          part === "portal"
            ? "Portal login"
            : part === "zabbix"
              ? "Zabbix authentication"
              : "Authentication Settings"
        }
        description={
          part === "portal"
            ? "How people sign in to this portal. LDAP/AD sign-in is configured here and applies to the portal only, not to Zabbix."
            : part === "zabbix"
              ? "How people sign in to Zabbix itself: default method, LDAP servers and password policy. This does not change how they sign in to this portal."
              : "Configure LDAP integration and password policy for portal and Zabbix user login."
        }
      />
      {showPortal && (
        <PortalLdapSection
          portalLdap={portalLdap}
          setPortalLdapField={setPortalLdapField}
          portalLdapLoadError={portalLdapLoadError}
          ldapServers={ldapServers}
          fillFromLdapServer={fillFromLdapServer}
          portalLdapTest={portalLdapTest}
          setPortalLdapTest={setPortalLdapTest}
          runPortalLdapTest={() => void runPortalLdapTest()}
          savePortalLdap={() => void savePortalLdap()}
          portalLdapSaving={portalLdapSaving}
        />
      )}

      {showZabbix && (
        <>
          <div
            className={cn(
              "flex items-center justify-between",
              showPortal && "border-t border-border pt-6",
            )}
          >
            <h2 className="text-base font-semibold text-text">Zabbix authentication settings</h2>
            <Button size="sm" onClick={() => void onSave()} disabled={saving}>
              {saveLabel("Save")}
            </Button>
          </div>

          <div>
            <SectionHeading>Authentication method</SectionHeading>
            <Field label="Default auth method" className="max-w-[220px]">
              <Select value={authType} onValueChange={(v) => set("authentication_type", v)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(AUTH_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div>
            <SectionHeading>LDAP</SectionHeading>
            <div className="flex flex-col gap-3">
              <SwitchRow
                label="Enable LDAP authentication"
                checked={ldapEnabled}
                onChange={(v) => {
                  const key =
                    "ldap_auth_enabled" in settings ? "ldap_auth_enabled" : "ldap_configured";
                  set(key, v ? "1" : "0");
                }}
              />
              <SwitchRow
                label="Enable JIT provisioning"
                checked={jitEnabled}
                onChange={(v) => set("ldap_jit_status", v ? "1" : "0")}
              />

              <LdapServersSection
                ldapServers={ldapServers}
                ldapServersLoading={ldapServersLoading}
                onRefresh={() => void loadLdapServers()}
                onEdit={(s) => void openEdit(s)}
                onSetDefault={(id) => void onSetDefault(id)}
                onDeleteRequest={setDeleteConfirmServer}
                onAdd={openAdd}
              />

              <SwitchRow
                label="Case-sensitive login"
                checked={caseSensitive}
                onChange={(v) => set("ldap_case_sensitive", v ? "1" : "0")}
              />

              {jitEnabled && (
                <Field label="Provisioning period" className="max-w-[170px]">
                  <Input
                    value={String(
                      form.jit_provision_interval ?? settings.jit_provision_interval ?? "1h",
                    )}
                    onChange={(e) => set("jit_provision_interval", e.target.value)}
                    placeholder="1h"
                  />
                </Field>
              )}

              <div>
                <Button size="sm" onClick={() => void onSave()} disabled={saving}>
                  {saveLabel("Update")}
                </Button>
              </div>
            </div>
          </div>

          {authType === "2" && <SamlSection form={form} set={set} />}

          <PasswordPolicySection
            form={form}
            settings={settings}
            set={set}
            passwdRules={passwdRules}
            toggleRule={toggleRule}
          />

          <HttpAuthSection form={form} settings={settings} set={set} />

          <div>
            <Button size="sm" onClick={() => void onSave()} disabled={saving}>
              {saveLabel("Save changes")}
            </Button>
          </div>
        </>
      )}

      <LdapServerDialog
        open={serverDialogOpen}
        editId={editServerId}
        initialForm={editServerForm}
        onClose={() => setServerDialogOpen(false)}
        onSaved={() => void loadLdapServers()}
        showToast={showToast}
      />

      <ConfirmDelete
        open={!!deleteConfirmServer}
        name={deleteConfirmServer?.name ?? ""}
        description={
          <>
            Remove LDAP server <strong>{deleteConfirmServer?.name}</strong> from Zabbix? Any user
            groups mapped to it may lose their authentication.
          </>
        }
        onConfirm={() => void onDelete()}
        onClose={() => setDeleteConfirmServer(null)}
      />
    </div>
  );
};
