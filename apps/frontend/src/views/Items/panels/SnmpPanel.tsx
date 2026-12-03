"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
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
import { valueTypes } from "../shared";
import {
  CommonFields,
  EnabledSwitch,
  Field,
  HostSelect,
  InlineItemsList,
  type PanelProps,
  TextField,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

const SnmpV3Fields = ({
  v3SecName,
  setV3SecName,
  v3SecLevel,
  setV3SecLevel,
  v3AuthProto,
  setV3AuthProto,
  v3AuthPass,
  setV3AuthPass,
  v3PrivProto,
  setV3PrivProto,
  v3PrivPass,
  setV3PrivPass,
  v3Context,
  setV3Context,
}: {
  v3SecName: string;
  setV3SecName: (v: string) => void;
  v3SecLevel: number;
  setV3SecLevel: (v: number) => void;
  v3AuthProto: number;
  setV3AuthProto: (v: number) => void;
  v3AuthPass: string;
  setV3AuthPass: (v: string) => void;
  v3PrivProto: number;
  setV3PrivProto: (v: number) => void;
  v3PrivPass: string;
  setV3PrivPass: (v: string) => void;
  v3Context: string;
  setV3Context: (v: string) => void;
}) => (
  <>
    <TextField label="Security name" value={v3SecName} onChange={setV3SecName} />
    <Field label="Security level">
      {(id) => (
        <Select value={String(v3SecLevel)} onValueChange={(v) => setV3SecLevel(Number(v))}>
          <SelectTrigger id={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">noAuthNoPriv</SelectItem>
            <SelectItem value="1">authNoPriv</SelectItem>
            <SelectItem value="2">authPriv</SelectItem>
          </SelectContent>
        </Select>
      )}
    </Field>
    {v3SecLevel >= 1 && (
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Auth protocol" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={String(v3AuthProto)} onValueChange={(v) => setV3AuthProto(Number(v))}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">MD5</SelectItem>
                <SelectItem value="1">SHA1</SelectItem>
                <SelectItem value="2">SHA224</SelectItem>
                <SelectItem value="3">SHA256</SelectItem>
                <SelectItem value="4">SHA384</SelectItem>
                <SelectItem value="5">SHA512</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Auth passphrase" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={v3AuthPass}
              onChange={(e) => setV3AuthPass(e.target.value)}
            />
          )}
        </Field>
      </div>
    )}
    {v3SecLevel === 2 && (
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Priv protocol" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={String(v3PrivProto)} onValueChange={(v) => setV3PrivProto(Number(v))}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">DES</SelectItem>
                <SelectItem value="1">AES128</SelectItem>
                <SelectItem value="2">AES192</SelectItem>
                <SelectItem value="3">AES256</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Priv passphrase" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Input
              id={id}
              type="password"
              autoComplete="new-password"
              value={v3PrivPass}
              onChange={(e) => setV3PrivPass(e.target.value)}
            />
          )}
        </Field>
      </div>
    )}
    <TextField label="Context name (optional)" value={v3Context} onChange={setV3Context} />
  </>
);

const buildSnmpv3Fields = (
  version: number,
  v3SecLevel: number,
  v3SecName: string,
  v3AuthProto: number,
  v3AuthPass: string,
  v3PrivProto: number,
  v3PrivPass: string,
  v3Context: string,
) => {
  if (version !== 3) {
    return {};
  }
  return {
    snmpv3_securityname: v3SecName,
    snmpv3_securitylevel: v3SecLevel,
    snmpv3_authprotocol: v3SecLevel >= 1 ? v3AuthProto : undefined,
    snmpv3_authpassphrase: v3SecLevel >= 1 ? v3AuthPass : undefined,
    snmpv3_privprotocol: v3SecLevel === 2 ? v3PrivProto : undefined,
    snmpv3_privpassphrase: v3SecLevel === 2 ? v3PrivPass : undefined,
    snmpv3_contextname: v3Context,
  };
};

export const SnmpPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [oid, setOid] = useState("");
  const [version, setVersion] = useState(2);
  const [community, setCommunity] = useState("public");
  const [v3SecName, setV3SecName] = useState("");
  const [v3SecLevel, setV3SecLevel] = useState(0);
  const [v3AuthProto, setV3AuthProto] = useState(0);
  const [v3AuthPass, setV3AuthPass] = useState("");
  const [v3PrivProto, setV3PrivProto] = useState(0);
  const [v3PrivPass, setV3PrivPass] = useState("");
  const [v3Context, setV3Context] = useState("");
  const [valueType, setValueType] = useState(3);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isDisabled = saving || !hostname || !itemName || !oid;

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addSnmpItem({
        hostname,
        item_name: itemName,
        snmp_oid: oid,
        snmp_version: version,
        value_type: valueType,
        snmp_community: version < 3 ? community : undefined,
        ...buildSnmpv3Fields(
          version,
          v3SecLevel,
          v3SecName,
          v3AuthProto,
          v3AuthPass,
          v3PrivProto,
          v3PrivPass,
          v3Context,
        ),
        delay: common.delay,
        units: common.units || undefined,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setOid("");
      setCommunity("public");
      setV3SecName("");
      setV3AuthPass("");
      setV3PrivPass("");
      setV3Context("");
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
        label="OID *"
        value={oid}
        onChange={setOid}
        placeholder="e.g. .1.3.6.1.2.1.1.3.0"
        hint="The SNMP OID to poll"
      />
      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="SNMP version" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={String(version)} onValueChange={(v) => setVersion(Number(v))}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">SNMPv1</SelectItem>
                <SelectItem value="2">SNMPv2c</SelectItem>
                <SelectItem value="3">SNMPv3</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Value type" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={String(valueType)} onValueChange={(v) => setValueType(Number(v))}>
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
      </div>
      {version < 3 && (
        <TextField
          label="Community"
          value={community}
          onChange={setCommunity}
          placeholder="public"
        />
      )}
      {version === 3 && (
        <SnmpV3Fields
          v3SecName={v3SecName}
          setV3SecName={setV3SecName}
          v3SecLevel={v3SecLevel}
          setV3SecLevel={setV3SecLevel}
          v3AuthProto={v3AuthProto}
          setV3AuthProto={setV3AuthProto}
          v3AuthPass={v3AuthPass}
          setV3AuthPass={setV3AuthPass}
          v3PrivProto={v3PrivProto}
          setV3PrivProto={setV3PrivProto}
          v3PrivPass={v3PrivPass}
          setV3PrivPass={setV3PrivPass}
          v3Context={v3Context}
          setV3Context={setV3Context}
        />
      )}
      <Separator />
      <CommonFields
        delay={common.delay}
        setDelay={common.setDelay}
        units={common.units}
        setUnits={common.setUnits}
        history={common.history}
        setHistory={common.setHistory}
        trends={common.trends}
        setTrends={common.setTrends}
        description={common.description}
        setDescription={common.setDescription}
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
      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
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
      <InlineItemsList hostname={hostname} />
    </div>
  );
};

export const SnmpTrapPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [itemName, setItemName] = useState("");
  const [trapKey, setTrapKey] = useState("snmptrap.fallback");
  const [valueType, setValueType] = useState(1);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const onSubmit = async () => {
    setSaving(true);
    try {
      await api.addSnmpTrapItem({
        hostname,
        item_name: itemName,
        item_key: trapKey,
        value_type: valueType,
        history: common.history,
        trends: common.trends,
        description: common.description || undefined,
        status: common.enabled ? 0 : 1,
        ...common.triggerFields(),
      });
      showToast("Item added successfully.", "success");
      setItemName("");
      setTrapKey("snmptrap.fallback");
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
        label="Trap key"
        value={trapKey}
        onChange={setTrapKey}
        placeholder="snmptrap.fallback"
        hint="Use snmptrap[regex] to match specific traps, or snmptrap.fallback for unmatched"
      />
      <Field label="Value type">
        {(id) => (
          <Select value={String(valueType)} onValueChange={(v) => setValueType(Number(v))}>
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
      <div className="flex flex-col gap-4 sm:flex-row">
        <TextField
          label="History"
          value={common.history}
          onChange={common.setHistory}
          placeholder="31d"
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
        <TextField
          label="Trends"
          value={common.trends}
          onChange={common.setTrends}
          placeholder="365d"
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
      <div>
        <Button onClick={onSubmit} disabled={saving || !hostname || !itemName}>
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
      <InlineItemsList hostname={hostname} />
    </div>
  );
};
