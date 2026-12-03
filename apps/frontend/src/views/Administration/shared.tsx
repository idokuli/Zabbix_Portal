"use client";
import { Loader2 } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { ProxyConfig } from "../../app/api";

export { ConfirmDelete } from "../../app/components/ConfirmDelete";

export { fmtTs } from "../../app/utils";

// ── Proxies ───────────────────────────────────────────────────────────

export type ProxyGroup = {
  proxygroupid: string;
  name: string;
  failover_delay: string;
  min_online: number;
  description: string;
  proxy_count: number;
};

export type Proxy = ProxyConfig & {
  proxyid: string;
  mode: number;
  mode_label: string;
  lastaccess: number;
  /** 0 unknown, 1 offline, 2 online. */
  state: number;
  state_label: string;
  version: string;
  host_count: number;
};

export const DEFAULT_PROXY_FORM: ProxyConfig = {
  name: "",
  operating_mode: 0,
  description: "",
  proxy_groupid: "",
  local_address: "",
  local_port: "10051",
  address: "127.0.0.1",
  port: "10051",
  allowed_addresses: "",
  tls_connect: 1,
  tls_accept: 1,
  tls_issuer: "",
  tls_subject: "",
  tls_psk_identity: "",
  tls_psk: "",
  custom_timeouts: 0,
  timeout_zabbix_agent: "",
  timeout_simple_check: "",
  timeout_snmp_agent: "",
  timeout_external_check: "",
  timeout_db_monitor: "",
  timeout_http_agent: "",
  timeout_ssh_agent: "",
  timeout_telnet_agent: "",
  timeout_script: "",
  timeout_browser: "",
};

const orDefault = <T,>(value: T | undefined | null, fallback: T): T => value || fallback;

export const proxyFormFromExisting = (p: Proxy): ProxyConfig => ({
  name: p.name,
  operating_mode: p.mode,
  description: p.description,
  proxy_groupid: p.proxy_groupid && p.proxy_groupid !== "0" ? p.proxy_groupid : "",
  local_address: orDefault(p.local_address, ""),
  local_port: orDefault(p.local_port, "10051"),
  address: orDefault(p.address, "127.0.0.1"),
  port: orDefault(p.port, "10051"),
  allowed_addresses: orDefault(p.allowed_addresses, ""),
  tls_connect: orDefault(p.tls_connect, 1),
  tls_accept: orDefault(p.tls_accept, 1),
  tls_issuer: orDefault(p.tls_issuer, ""),
  tls_subject: orDefault(p.tls_subject, ""),
  tls_psk_identity: orDefault(p.tls_psk_identity, ""),
  tls_psk: "",
  custom_timeouts: orDefault(p.custom_timeouts, 0),
  timeout_zabbix_agent: orDefault(p.timeout_zabbix_agent, ""),
  timeout_simple_check: orDefault(p.timeout_simple_check, ""),
  timeout_snmp_agent: orDefault(p.timeout_snmp_agent, ""),
  timeout_external_check: orDefault(p.timeout_external_check, ""),
  timeout_db_monitor: orDefault(p.timeout_db_monitor, ""),
  timeout_http_agent: orDefault(p.timeout_http_agent, ""),
  timeout_ssh_agent: orDefault(p.timeout_ssh_agent, ""),
  timeout_telnet_agent: orDefault(p.timeout_telnet_agent, ""),
  timeout_script: orDefault(p.timeout_script, ""),
  timeout_browser: orDefault(p.timeout_browser, ""),
});

const TLS_NONE = 1;
const TLS_PSK = 2;
const TLS_CERT = 4;

const TIMEOUT_FIELDS: Array<{ key: keyof ProxyConfig; label: string }> = [
  { key: "timeout_zabbix_agent", label: "Zabbix agent" },
  { key: "timeout_simple_check", label: "Simple check" },
  { key: "timeout_snmp_agent", label: "SNMP agent" },
  { key: "timeout_external_check", label: "External check" },
  { key: "timeout_db_monitor", label: "Database monitor" },
  { key: "timeout_http_agent", label: "HTTP agent" },
  { key: "timeout_ssh_agent", label: "SSH agent" },
  { key: "timeout_telnet_agent", label: "Telnet agent" },
  { key: "timeout_script", label: "Script" },
  { key: "timeout_browser", label: "Browser" },
];

type ProxySetter = <K extends keyof ProxyConfig>(key: K, value: ProxyConfig[K]) => void;

const ProxyTabGeneral = ({
  form,
  set,
  proxyGroups,
  isActive,
}: {
  form: ProxyConfig;
  set: ProxySetter;
  proxyGroups: ProxyGroup[];
  isActive: boolean;
}) => (
  <div className="flex flex-col gap-4 pt-1">
    <div className="flex flex-col gap-1.5">
      <Label>Proxy name *</Label>
      <Input value={form.name} onChange={(e) => set("name", e.target.value)} />
    </div>
    <div className="flex flex-col gap-1.5">
      <Label>Proxy group</Label>
      <Select
        value={form.proxy_groupid || "__none__"}
        onValueChange={(v) => set("proxy_groupid", v === "__none__" ? "" : v)}
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">— None —</SelectItem>
          {proxyGroups.map((g) => (
            <SelectItem key={g.proxygroupid} value={g.proxygroupid}>
              {g.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
    <div className="flex gap-2">
      <Button
        variant={isActive ? "default" : "outline"}
        className="flex-1 normal-case"
        onClick={() => set("operating_mode", 0)}
      >
        Active
      </Button>
      <Button
        variant={isActive ? "outline" : "default"}
        className="flex-1 normal-case"
        onClick={() => set("operating_mode", 1)}
      >
        Passive
      </Button>
    </div>
    {isActive ? (
      <div className="flex flex-col gap-1.5">
        <Label>Allowed addresses</Label>
        <Input
          value={form.allowed_addresses}
          onChange={(e) => set("allowed_addresses", e.target.value)}
        />
        <p className="text-xs text-text-faint">
          Comma-separated list of addresses allowed to connect as this proxy. Leave blank to allow
          any.
        </p>
      </div>
    ) : (
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label>Address *</Label>
          <Input value={form.address} onChange={(e) => set("address", e.target.value)} />
        </div>
        <div className="flex w-[110px] shrink-0 flex-col gap-1.5">
          <Label>Port *</Label>
          <Input value={form.port} onChange={(e) => set("port", e.target.value)} />
        </div>
      </div>
    )}
    {!!form.proxy_groupid && (
      <div className="flex gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label>Local address *</Label>
          <Input
            value={form.local_address}
            onChange={(e) => set("local_address", e.target.value)}
          />
          <p className="text-xs text-text-faint">
            Address other components use to reach this proxy within the group
          </p>
        </div>
        <div className="flex w-[110px] shrink-0 flex-col gap-1.5">
          <Label>Local port</Label>
          <Input value={form.local_port} onChange={(e) => set("local_port", e.target.value)} />
        </div>
      </div>
    )}
    <div className="flex flex-col gap-1.5">
      <Label>Description</Label>
      <Textarea
        value={form.description}
        onChange={(e) => set("description", e.target.value)}
        rows={3}
      />
    </div>
  </div>
);

const EncryptionSwitchRow = ({
  checked,
  onCheckedChange,
  label,
}: {
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  label: string;
}) => (
  <div className="flex items-center gap-2.5">
    <Switch checked={checked} onCheckedChange={onCheckedChange} />
    <Label>{label}</Label>
  </div>
);

const ProxyTabEncryption = ({
  form,
  set,
  isActive,
  showPsk,
  showCert,
}: {
  form: ProxyConfig;
  set: ProxySetter;
  isActive: boolean;
  showPsk: boolean;
  showCert: boolean;
}) => (
  <div className="flex flex-col gap-4 pt-1">
    {isActive ? (
      <div className="flex flex-col gap-1.5">
        <p className="text-sm font-semibold text-text">Connections from proxy</p>
        <EncryptionSwitchRow
          checked={(form.tls_accept & TLS_NONE) !== 0}
          onCheckedChange={(c) =>
            set("tls_accept", c ? form.tls_accept | TLS_NONE : form.tls_accept & ~TLS_NONE)
          }
          label="No encryption"
        />
        <EncryptionSwitchRow
          checked={(form.tls_accept & TLS_PSK) !== 0}
          onCheckedChange={(c) =>
            set("tls_accept", c ? form.tls_accept | TLS_PSK : form.tls_accept & ~TLS_PSK)
          }
          label="PSK"
        />
        <EncryptionSwitchRow
          checked={(form.tls_accept & TLS_CERT) !== 0}
          onCheckedChange={(c) =>
            set("tls_accept", c ? form.tls_accept | TLS_CERT : form.tls_accept & ~TLS_CERT)
          }
          label="Certificate"
        />
      </div>
    ) : (
      <div className="flex flex-col gap-1.5">
        <Label>Connections to proxy</Label>
        <Select
          value={String(form.tls_connect)}
          onValueChange={(v) => set("tls_connect", Number(v))}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={String(TLS_NONE)}>No encryption</SelectItem>
            <SelectItem value={String(TLS_PSK)}>PSK</SelectItem>
            <SelectItem value={String(TLS_CERT)}>Certificate</SelectItem>
          </SelectContent>
        </Select>
      </div>
    )}
    {showPsk && (
      <>
        <div className="flex flex-col gap-1.5">
          <Label>PSK identity</Label>
          <Input
            value={form.tls_psk_identity}
            onChange={(e) => set("tls_psk_identity", e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>PSK value</Label>
          <Input
            type="password"
            value={form.tls_psk}
            onChange={(e) => set("tls_psk", e.target.value)}
          />
          <p className="text-xs text-text-faint">
            Leave blank to keep the existing key when editing
          </p>
        </div>
      </>
    )}
    {showCert && (
      <>
        <div className="flex flex-col gap-1.5">
          <Label>Issuer</Label>
          <Input value={form.tls_issuer} onChange={(e) => set("tls_issuer", e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Subject</Label>
          <Input value={form.tls_subject} onChange={(e) => set("tls_subject", e.target.value)} />
        </div>
      </>
    )}
  </div>
);

const computeProxyEncryptionVisibility = (form: ProxyConfig) => {
  const isActive = form.operating_mode === 0;
  const connectEncrypted = !isActive && form.tls_connect !== TLS_NONE;
  const acceptPsk = isActive && (form.tls_accept & TLS_PSK) !== 0;
  const acceptCert = isActive && (form.tls_accept & TLS_CERT) !== 0;
  return {
    isActive,
    showPsk: (connectEncrypted && form.tls_connect === TLS_PSK) || acceptPsk,
    showCert: (connectEncrypted && form.tls_connect === TLS_CERT) || acceptCert,
  };
};

const canSubmitProxyForm = (form: ProxyConfig, isActive: boolean): boolean =>
  !!form.name.trim() &&
  (isActive || (!!form.address.trim() && !!form.port.trim())) &&
  (!form.proxy_groupid || !!form.local_address.trim());

const ProxyTabTimeouts = ({ form, set }: { form: ProxyConfig; set: ProxySetter }) => (
  <div className="flex flex-col gap-4 pt-1">
    <EncryptionSwitchRow
      checked={form.custom_timeouts === 1}
      onCheckedChange={(v) => set("custom_timeouts", v ? 1 : 0)}
      label="Override global item timeouts"
    />
    {form.custom_timeouts === 1 &&
      TIMEOUT_FIELDS.map(({ key, label }) => (
        <div key={key} className="flex flex-col gap-1.5">
          <Label>{label}</Label>
          <Input
            value={form[key] as string}
            onChange={(e) => set(key, e.target.value as ProxyConfig[typeof key])}
            placeholder="e.g. 3s or {$MACRO}"
          />
        </div>
      ))}
  </div>
);

export const ProxyFormDialog = ({
  open,
  title,
  form,
  setForm,
  proxyGroups,
  saving,
  onCancel,
  onSubmit,
  submitLabel,
}: {
  open: boolean;
  title: string;
  form: ProxyConfig;
  setForm: React.Dispatch<React.SetStateAction<ProxyConfig>>;
  proxyGroups: ProxyGroup[];
  saving: boolean;
  onCancel: () => void;
  onSubmit: () => void;
  submitLabel: string;
}) => {
  const [tab, setTab] = useState("general");
  useEffect(() => {
    if (open) {
      setTab("general");
    }
  }, [open]);
  const set = <K extends keyof ProxyConfig>(key: K, value: ProxyConfig[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const { isActive, showPsk, showCert } = computeProxyEncryptionVisibility(form);
  const canSubmit = canSubmitProxyForm(form, isActive);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onCancel()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="general">Proxy</TabsTrigger>
            <TabsTrigger value="encryption">Encryption</TabsTrigger>
            <TabsTrigger value="timeouts">Timeouts</TabsTrigger>
          </TabsList>
          <TabsContent value="general">
            <ProxyTabGeneral form={form} set={set} proxyGroups={proxyGroups} isActive={isActive} />
          </TabsContent>
          <TabsContent value="encryption">
            <ProxyTabEncryption
              form={form}
              set={set}
              isActive={isActive}
              showPsk={showPsk}
              showCert={showCert}
            />
          </TabsContent>
          <TabsContent value="timeouts">
            <ProxyTabTimeouts form={form} set={set} />
          </TabsContent>
        </Tabs>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button onClick={onSubmit} disabled={saving || !canSubmit}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
