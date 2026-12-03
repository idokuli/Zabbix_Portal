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
import { DB_AGENT2_METRICS, valueTypes } from "../shared";
import {
  CommonFields,
  CustomIntervalsEditor,
  EnabledSwitch,
  Field,
  HostSelect,
  InlineItemsList,
  type PanelProps,
  TextField,
  TimeoutSelector,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

type DbMetaDef = { hasExtra?: boolean; extraLabel?: string } | undefined;

const Agent2Fields = ({
  engine,
  onEngineChange,
  metric,
  onMetricChange,
  metaDef,
  extraParam,
  onExtraParamChange,
  connString,
  onConnStringChange,
  agent2ItemName,
  onAgent2ItemNameChange,
}: {
  engine: string;
  onEngineChange: (v: string) => void;
  metric: string;
  onMetricChange: (v: string) => void;
  metaDef: DbMetaDef;
  extraParam: string;
  onExtraParamChange: (v: string) => void;
  connString: string;
  onConnStringChange: (v: string) => void;
  agent2ItemName: string;
  onAgent2ItemNameChange: (v: string) => void;
}) => (
  <>
    <div className="flex flex-col gap-4 sm:flex-row">
      <Field label="Database engine" className="flex min-w-0 flex-1 flex-col gap-1.5">
        {(id) => (
          <Select value={engine} onValueChange={onEngineChange}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.keys(DB_AGENT2_METRICS).map((k) => (
                <SelectItem key={k} value={k}>
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label="Metric" className="flex min-w-0 flex-1 flex-col gap-1.5">
        {(id) => (
          <Select value={metric} onValueChange={onMetricChange}>
            <SelectTrigger id={id}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(DB_AGENT2_METRICS[engine] ?? []).map((m) => (
                <SelectItem key={m.value} value={m.value}>
                  {m.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
    </div>
    <TextField
      label="Connection string *"
      value={connString}
      onChange={onConnStringChange}
      placeholder="e.g. postgresql://user:pass@localhost:5432/mydb"
    />
    {metaDef?.hasExtra && (
      <TextField
        label={metaDef.extraLabel ?? "Extra parameter"}
        value={extraParam}
        onChange={onExtraParamChange}
      />
    )}
    <TextField
      label="Item name (optional)"
      value={agent2ItemName}
      onChange={onAgent2ItemNameChange}
    />
  </>
);

const OdbcFields = ({
  dsn,
  onDsnChange,
  dbDesc,
  onDbDescChange,
  sqlQuery,
  onSqlQueryChange,
  odbcValueType,
  onOdbcValueTypeChange,
  odbcUsername,
  onOdbcUsernameChange,
  odbcPassword,
  onOdbcPasswordChange,
  odbcItemName,
  onOdbcItemNameChange,
  common,
}: {
  dsn: string;
  onDsnChange: (v: string) => void;
  dbDesc: string;
  onDbDescChange: (v: string) => void;
  sqlQuery: string;
  onSqlQueryChange: (v: string) => void;
  odbcValueType: number;
  onOdbcValueTypeChange: (v: number) => void;
  odbcUsername: string;
  onOdbcUsernameChange: (v: string) => void;
  odbcPassword: string;
  onOdbcPasswordChange: (v: string) => void;
  odbcItemName: string;
  onOdbcItemNameChange: (v: string) => void;
  common: ReturnType<typeof useCommonItemState>;
}) => (
  <>
    <TextField
      label="DSN *"
      value={dsn}
      onChange={onDsnChange}
      placeholder="e.g. my_db_dsn"
      hint="Configured in /etc/odbc.ini on the Zabbix server"
    />
    <TextField label="Description *" value={dbDesc} onChange={onDbDescChange} />
    <Field label="SQL query *">
      {(id) => (
        <Textarea
          id={id}
          rows={3}
          value={sqlQuery}
          onChange={(e) => onSqlQueryChange(e.target.value)}
          placeholder="SELECT COUNT(*) FROM orders WHERE status='open'"
        />
      )}
    </Field>
    <Field label="Value type">
      {(id) => (
        <Select
          value={String(odbcValueType)}
          onValueChange={(v) => onOdbcValueTypeChange(Number(v))}
        >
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
        label="Username (optional)"
        value={odbcUsername}
        onChange={onOdbcUsernameChange}
        className="flex min-w-0 flex-1 flex-col gap-1.5"
      />
      <Field label="Password (optional)" className="flex min-w-0 flex-1 flex-col gap-1.5">
        {(id) => (
          <Input
            id={id}
            type="password"
            autoComplete="new-password"
            value={odbcPassword}
            onChange={(e) => onOdbcPasswordChange(e.target.value)}
          />
        )}
      </Field>
    </div>
    <TextField label="Item name (optional)" value={odbcItemName} onChange={onOdbcItemNameChange} />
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
    <CustomIntervalsEditor
      intervals={common.customIntervals}
      onChange={common.setCustomIntervals}
    />
    <TimeoutSelector
      mode={common.timeoutMode}
      value={common.timeout}
      onModeChange={common.setTimeoutMode}
      onValueChange={common.setTimeout}
    />
    <EnabledSwitch value={common.enabled} onChange={common.setEnabled} />
  </>
);

export const DatabasePanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [mode, setMode] = useState<"odbc" | "agent2">("agent2");
  // ODBC
  const [dsn, setDsn] = useState("");
  const [dbDesc, setDbDesc] = useState("");
  const [sqlQuery, setSqlQuery] = useState("");
  const [odbcValueType, setOdbcValueType] = useState(3);
  const [odbcUsername, setOdbcUsername] = useState("");
  const [odbcPassword, setOdbcPassword] = useState("");
  const [odbcItemName, setOdbcItemName] = useState("");
  // Agent2
  const [engine, setEngine] = useState("postgresql");
  const [metric, setMetric] = useState("ping");
  const [connString, setConnString] = useState("");
  const [extraParam, setExtraParam] = useState("");
  const [agent2ItemName, setAgent2ItemName] = useState("");
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const metaDef = DB_AGENT2_METRICS[engine]?.find((m) => m.value === metric);
  const isDisabled =
    saving ||
    !hostname ||
    (mode === "odbc" ? !(dsn && dbDesc && sqlQuery) : !(connString && metric));

  const submitOdbcItem = () =>
    api.addDbOdbcItem({
      hostname,
      dsn,
      sql_query: sqlQuery,
      description: dbDesc,
      item_name: odbcItemName || undefined,
      value_type: odbcValueType,
      username: odbcUsername || undefined,
      password: odbcPassword || undefined,
      delay: common.assembleDelay(),
      units: common.units || undefined,
      history: common.history,
      trends: common.trends,
      status: common.enabled ? 0 : 1,
      timeout: common.timeoutMode === "override" ? common.timeout : undefined,
      ...common.triggerFields(),
    });

  const submitAgent2Item = () =>
    api.addDbAgent2Item({
      hostname,
      engine,
      conn_string: connString,
      metric,
      extra_param: metaDef?.hasExtra ? extraParam : undefined,
      item_name: agent2ItemName || undefined,
      ...common.triggerFields(),
    });

  const onSubmit = async () => {
    setSaving(true);
    try {
      if (mode === "odbc") {
        await submitOdbcItem();
      } else {
        await submitAgent2Item();
      }
      showToast("Item added successfully.", "success");
      setDsn("");
      setDbDesc("");
      setSqlQuery("");
      setConnString("");
      setExtraParam("");
      setOdbcItemName("");
      setAgent2ItemName("");
      setOdbcUsername("");
      setOdbcPassword("");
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

      <div className="flex gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "agent2" ? "default" : "outline"}
          onClick={() => setMode("agent2")}
        >
          Agent2 Plugin
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "odbc" ? "default" : "outline"}
          onClick={() => setMode("odbc")}
        >
          ODBC
        </Button>
      </div>

      {mode === "agent2" ? (
        <Agent2Fields
          engine={engine}
          onEngineChange={(v) => {
            setEngine(v);
            setMetric(DB_AGENT2_METRICS[v]?.[0]?.value ?? "ping");
            setExtraParam("");
          }}
          metric={metric}
          onMetricChange={(v) => {
            setMetric(v);
            setExtraParam("");
          }}
          metaDef={metaDef}
          extraParam={extraParam}
          onExtraParamChange={setExtraParam}
          connString={connString}
          onConnStringChange={setConnString}
          agent2ItemName={agent2ItemName}
          onAgent2ItemNameChange={setAgent2ItemName}
        />
      ) : (
        <OdbcFields
          dsn={dsn}
          onDsnChange={setDsn}
          dbDesc={dbDesc}
          onDbDescChange={setDbDesc}
          sqlQuery={sqlQuery}
          onSqlQueryChange={setSqlQuery}
          odbcValueType={odbcValueType}
          onOdbcValueTypeChange={setOdbcValueType}
          odbcUsername={odbcUsername}
          onOdbcUsernameChange={setOdbcUsername}
          odbcPassword={odbcPassword}
          onOdbcPasswordChange={setOdbcPassword}
          odbcItemName={odbcItemName}
          onOdbcItemNameChange={setOdbcItemName}
          common={common}
        />
      )}

      <TriggerToggleFields
        valueType={mode === "odbc" ? odbcValueType : (metaDef?.vtype ?? 3)}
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
