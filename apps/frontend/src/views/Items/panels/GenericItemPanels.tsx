"use client";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { api } from "../../../app/api";
import type { Item } from "../shared";
import { valueTypes } from "../shared";
import {
  CommonFields,
  EnabledSwitch,
  Field,
  HostSelect,
  KeyValueListEditor,
  type PanelProps,
  TextField,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

const ValueTypeField = ({
  valueType,
  onChange,
}: {
  valueType: number;
  onChange: (v: number) => void;
}) => (
  <Field label="Value type">
    {(id) => (
      <Select value={String(valueType)} onValueChange={(v) => onChange(Number(v))}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {valueTypes.map((t) => (
            <SelectItem key={t.value} value={String(t.value)}>
              {t.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    )}
  </Field>
);

const SubmitButton = ({
  saving,
  disabled,
  onClick,
}: {
  saving: boolean;
  disabled: boolean;
  onClick: () => void;
}) => (
  <div>
    <Button onClick={onClick} disabled={disabled}>
      {saving ? (
        <>
          <Loader2 className="size-4 animate-spin" />
          Adding…
        </>
      ) : (
        "Add item"
      )}
    </Button>
  </div>
);

// ── Internal ──────────────────────────────────────────────────────────
export const InternalItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [valueType, setValueType] = useState(3);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addInternalItem({
        hostname,
        item_name: itemName,
        item_key: key,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField
        label="Item key *"
        value={key}
        onChange={setKey}
        placeholder="e.g. zabbix[queue]"
        hint="Must be a valid Zabbix internal item key"
      />
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── Trapper ───────────────────────────────────────────────────────────
export const TrapperItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [valueType, setValueType] = useState(4);
  const [allowTraps] = useState(true);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addTrapperItem({
        hostname,
        item_name: itemName,
        item_key: key,
        value_type: valueType,
        allow_traps: allowTraps,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField
        label="Trap key *"
        value={key}
        onChange={setKey}
        placeholder="e.g. my.custom.trap"
      />
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <div className="flex flex-col gap-4 sm:flex-row">
        <TextField
          label="History"
          value={common.history}
          onChange={common.setHistory}
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
        <TextField
          label="Trends"
          value={common.trends}
          onChange={common.setTrends}
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
      </div>
      <Field label="Description">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            value={common.description}
            onChange={(e) => common.setDescription(e.target.value)}
          />
        )}
      </Field>
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── External ──────────────────────────────────────────────────────────
export const ExternalItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [valueType, setValueType] = useState(4);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addExternalItem({
        hostname,
        item_name: itemName,
        item_key: key,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField
        label="Script name (key) *"
        value={key}
        onChange={setKey}
        placeholder="e.g. check_disk.sh[/,pfree]"
        hint="Script in ExternalScripts dir — may include [] params"
      />
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── IPMI ──────────────────────────────────────────────────────────────
export const IpmiItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [sensor, setSensor] = useState("");
  const [valueType, setValueType] = useState(0);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addIpmiItem({
        hostname,
        item_name: itemName || undefined,
        ipmi_sensor: sensor,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setSensor("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField
        label="IPMI sensor *"
        value={sensor}
        onChange={setSensor}
        placeholder="e.g. CPU Temp"
        hint="Sensor name as reported by ipmitool"
      />
      <TextField label="Item name (optional)" value={itemName} onChange={setItemName} />
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton saving={saving} disabled={saving || !hostname || !sensor} onClick={onSubmit} />
    </div>
  );
};

// ── SSH ───────────────────────────────────────────────────────────────
export const SshItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [params, setParams] = useState("");
  const [authType, setAuthType] = useState(0);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [privateKey, setPrivateKey] = useState("");
  const [valueType, setValueType] = useState(1);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const buildSshAuthFields = () => {
    if (authType === 1) {
      return { publickey: publicKey || undefined, privatekey: privateKey || undefined };
    }
    return { password: password || undefined };
  };

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addSshItem({
        hostname,
        item_name: itemName,
        params,
        authtype: authType,
        username: username || undefined,
        ...buildSshAuthFields(),
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setParams("");
      setUsername("");
      setPassword("");
      setPublicKey("");
      setPrivateKey("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <Field label="Command *">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            value={params}
            onChange={(e) => setParams(e.target.value)}
            placeholder="e.g. df -h / | awk 'NR==2{print $5}'"
          />
        )}
      </Field>
      <Field label="Auth type">
        {(id) => (
          <Select
            value={String(authType)}
            onValueChange={(v) => {
              setAuthType(Number(v));
              setPassword("");
              setPublicKey("");
              setPrivateKey("");
            }}
          >
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Password</SelectItem>
              <SelectItem value="1">Public key</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label="Username">
        {(id) => (
          <Input
            id={id}
            autoComplete="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        )}
      </Field>
      {authType === 0 ? (
        <Field label="Password">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
      ) : (
        <div className="flex flex-col gap-4">
          <TextField
            label="Public key file"
            value={publicKey}
            onChange={setPublicKey}
            placeholder="/var/lib/zabbix/.ssh/id_rsa.pub"
          />
          <TextField
            label="Private key file"
            value={privateKey}
            onChange={setPrivateKey}
            placeholder="/var/lib/zabbix/.ssh/id_rsa"
          />
        </div>
      )}
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !params}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── Telnet ────────────────────────────────────────────────────────────
export const TelnetItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [params, setParams] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [valueType, setValueType] = useState(1);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addTelnetItem({
        hostname,
        item_name: itemName,
        params,
        username: username || undefined,
        password: password || undefined,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setParams("");
      setUsername("");
      setPassword("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <Field label="Command *">
        {(id) => (
          <Textarea id={id} rows={2} value={params} onChange={(e) => setParams(e.target.value)} />
        )}
      </Field>
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Username" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
        </Field>
        <Field label="Password" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
      </div>
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !params}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── JMX ───────────────────────────────────────────────────────────────
export const JmxItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [valueType, setValueType] = useState(3);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addJmxItem({
        hostname,
        item_name: itemName,
        item_key: key,
        jmx_endpoint: endpoint || undefined,
        username: username || undefined,
        password: password || undefined,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      setEndpoint("");
      setUsername("");
      setPassword("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField
        label="JMX key *"
        value={key}
        onChange={setKey}
        placeholder='jmx["java.lang:type=Memory","HeapMemoryUsage.used"]'
      />
      <TextField
        label="JMX endpoint (optional)"
        value={endpoint}
        onChange={setEndpoint}
        placeholder="service:jmx:rmi:///jndi/rmi://host:9999/jmxrmi"
        hint="Leave empty to use the host JMX interface"
      />
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Username" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          )}
        </Field>
        <Field label="Password" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
      </div>
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── Calculated ────────────────────────────────────────────────────────
export const CalculatedItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [formula, setFormula] = useState("");
  const [valueType, setValueType] = useState(0);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addCalculatedItem({
        hostname,
        item_name: itemName,
        item_key: key,
        formula,
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      setFormula("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField
        label="Item key *"
        value={key}
        onChange={setKey}
        placeholder="e.g. cpu.usage.total"
      />
      <Field label="Formula *" hint="Zabbix calculated item formula — use item keys from this host">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            value={formula}
            onChange={(e) => setFormula(e.target.value)}
            placeholder='avg("hostname","system.cpu.util[,user]",5m) + avg("hostname","system.cpu.util[,system]",5m)'
          />
        )}
      </Field>
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key || !formula}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── Dependent ─────────────────────────────────────────────────────────
export const DependentItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [masterItemId, setMasterItemId] = useState("");
  const [inlineItems, setInlineItems] = useState<Item[]>([]);
  const [valueType, setValueType] = useState(4);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  useEffect(() => {
    if (!hostname) {
      setInlineItems([]);
      return;
    }
    api
      .listItems(hostname)
      .then((r) => setInlineItems(r.items))
      .catch(() => setInlineItems([]));
  }, [hostname]);

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addDependentItem({
        hostname,
        item_name: itemName,
        item_key: key,
        master_itemid: masterItemId,
        value_type: valueType,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      setMasterItemId("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <Field
        label="Master item *"
        hint="Select the master item — this dependent item will derive its value from it"
      >
        {(id) => (
          <Select
            value={masterItemId || "__none__"}
            onValueChange={(v) => setMasterItemId(v === "__none__" ? "" : v)}
          >
            <SelectTrigger id={id}>
              <SelectValue placeholder="Select master item…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__" disabled>
                Select master item…
              </SelectItem>
              {inlineItems.map((i) => (
                <SelectItem key={i.itemid} value={i.itemid}>
                  {i.name} ({i.key_})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <TextField label="Item key *" value={key} onChange={setKey} />
      <ValueTypeField valueType={valueType} onChange={setValueType} />
      <div className="flex flex-col gap-4 sm:flex-row">
        <TextField
          label="History"
          value={common.history}
          onChange={common.setHistory}
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
        <TextField
          label="Trends"
          value={common.trends}
          onChange={common.setTrends}
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
      </div>
      <Field label="Description">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            value={common.description}
            onChange={(e) => common.setDescription(e.target.value)}
          />
        )}
      </Field>
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key || !masterItemId}
        onClick={onSubmit}
      />
    </div>
  );
};

type ScriptParam = { _key: string; name: string; value: string };

const ScriptLikePanelFields = ({
  itemKey,
  onKeyChange,
  keyPlaceholder,
  scriptLabel,
  script,
  onScriptChange,
  scriptPlaceholder,
  params,
  onParamsChange,
  paramsLabel,
  valueType,
  onValueTypeChange,
  timeout,
  onTimeoutChange,
  timeoutPlaceholder,
}: {
  itemKey: string;
  onKeyChange: (v: string) => void;
  keyPlaceholder: string;
  scriptLabel: string;
  script: string;
  onScriptChange: (v: string) => void;
  scriptPlaceholder: string;
  params: ScriptParam[];
  onParamsChange: (updater: (prev: ScriptParam[]) => ScriptParam[]) => void;
  paramsLabel: string;
  valueType: number;
  onValueTypeChange: (v: number) => void;
  timeout: string;
  onTimeoutChange: (v: string) => void;
  timeoutPlaceholder: string;
}) => (
  <>
    <TextField
      label="Item key *"
      value={itemKey}
      onChange={onKeyChange}
      placeholder={keyPlaceholder}
    />
    <Field label={scriptLabel}>
      {(id) => (
        <Textarea
          id={id}
          rows={5}
          className="font-mono text-[0.82rem]"
          value={script}
          onChange={(e) => onScriptChange(e.target.value)}
          placeholder={scriptPlaceholder}
        />
      )}
    </Field>
    <KeyValueListEditor
      label={paramsLabel}
      namePlaceholder="name"
      addLabel="+ Add parameter"
      items={params}
      onChange={onParamsChange}
    />
    <Separator />
    <ValueTypeField valueType={valueType} onChange={onValueTypeChange} />
    <TextField
      label="Timeout (optional)"
      value={timeout}
      onChange={onTimeoutChange}
      placeholder={timeoutPlaceholder}
    />
  </>
);

// ── Zabbix Script (JS) ────────────────────────────────────────────────
export const ZabbixScriptItemPanel = ({
  hosts,
  hostsLoading,
  showToast,
  onSuccess,
}: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [script, setScript] = useState("");
  const [params, setParams] = useState<ScriptParam[]>([]);
  const [valueType, setValueType] = useState(4);
  const [timeout, setScriptTimeout] = useState("");
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addZabbixScriptItem({
        hostname,
        item_name: itemName,
        item_key: key,
        params: script,
        parameters: params.filter((p) => p.name).map(({ name, value }) => ({ name, value })),
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        timeout: timeout || undefined,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      setScript("");
      setParams([]);
      setScriptTimeout("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <ScriptLikePanelFields
        itemKey={key}
        onKeyChange={setKey}
        keyPlaceholder="e.g. custom.js.check"
        scriptLabel="JavaScript *"
        script={script}
        onScriptChange={setScript}
        scriptPlaceholder={"var r = new HttpRequest();\nreturn r.get('http://example.com/health');"}
        params={params}
        onParamsChange={setParams}
        paramsLabel="Script parameters (accessible in JS as value)"
        valueType={valueType}
        onValueTypeChange={setValueType}
        timeout={timeout}
        onTimeoutChange={setScriptTimeout}
        timeoutPlaceholder="3s"
      />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key || !script}
        onClick={onSubmit}
      />
    </div>
  );
};

// ── Browser (JS) ──────────────────────────────────────────────────────
export const BrowserItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [key, setKey] = useState("");
  const [script, setScript] = useState("");
  const [params, setParams] = useState<ScriptParam[]>([]);
  const [valueType, setValueType] = useState(4);
  const [timeout, setBrowserTimeout] = useState("");
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addBrowserItem({
        hostname,
        item_name: itemName,
        item_key: key,
        params: script,
        parameters: params.filter((p) => p.name).map(({ name, value }) => ({ name, value })),
        value_type: valueType,
        delay: common.delay,
        history: common.history,
        trends: common.trends,
        timeout: timeout || undefined,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setKey("");
      setScript("");
      setParams([]);
      setBrowserTimeout("");
      common.reset();
      onSuccess();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <HostSelect
        label="Host *"
        value={hostname}
        onChange={setHostname}
        hosts={hosts}
        hostsLoading={hostsLoading}
      />
      <TextField label="Item name *" value={itemName} onChange={setItemName} />
      <ScriptLikePanelFields
        itemKey={key}
        onKeyChange={setKey}
        keyPlaceholder="e.g. browser.login.check"
        scriptLabel="Browser script *"
        script={script}
        onScriptChange={setScript}
        scriptPlaceholder={
          "var page = new WebPage();\npage.navigate('https://example.com');\nreturn page.title;"
        }
        params={params}
        onParamsChange={setParams}
        paramsLabel="Script parameters"
        valueType={valueType}
        onValueTypeChange={setValueType}
        timeout={timeout}
        onTimeoutChange={setBrowserTimeout}
        timeoutPlaceholder="30s"
      />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
        withUnits={false}
      />
      <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
      <TriggerToggleFields
        valueType={valueType}
        createTrigger={common.createTrigger}
        setCreateTrigger={common.setCreateTrigger}
        triggerOperator={common.triggerOperator}
        setTriggerOperator={common.setTriggerOperator}
        triggerThreshold={common.triggerThreshold}
        setTriggerThreshold={common.setTriggerThreshold}
        triggerPattern={common.triggerPattern}
        setTriggerPattern={common.setTriggerPattern}
        triggerMatchType={common.triggerMatchType}
        setTriggerMatchType={common.setTriggerMatchType}
        triggerPriority={common.triggerPriority}
        setTriggerPriority={common.setTriggerPriority}
      />
      <SubmitButton
        saving={saving}
        disabled={saving || !hostname || !itemName || !key || !script}
        onClick={onSubmit}
      />
    </div>
  );
};
