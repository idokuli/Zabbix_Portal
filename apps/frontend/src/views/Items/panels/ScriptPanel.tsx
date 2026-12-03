"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import type { Host } from "../../../app/api";
import { api } from "../../../app/api";
import type { BulkResult } from "../shared";
import { BulkResults, valueTypes } from "../shared";
import {
  BulkModeToggle,
  CommonFields,
  CustomIntervalsEditor,
  EnabledSwitch,
  Field,
  HostSelect,
  InlineItemsList,
  MultiHostSelect,
  type PanelProps,
  TeamTagSwitch,
  TextField,
  TimeoutSelector,
  TriggerToggleFields,
  useCommonItemState,
} from "./shared";

export const ScriptPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [scriptType, setScriptType] = useState<"bash" | "powershell">("bash");
  const [scriptMode, setScriptMode] = useState<"command" | "file">("command");
  const [scriptContent, setScriptContent] = useState("");
  const [scriptFileArg, setScriptFileArg] = useState("");
  const [scriptItemName, setScriptItemName] = useState("");
  const [scriptValueType, setScriptValueType] = useState(1);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkHosts, setBulkHosts] = useState<Host[]>([]);
  const [bulkResults, setBulkResults] = useState<BulkResult[]>([]);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  const isDisabled = saving || (bulkMode ? bulkHosts.length === 0 : !hostname) || !scriptContent;

  const submitBulk = async () => {
    const result = await api.bulkAddItems({
      hostnames: bulkHosts.map((h) => h.host),
      item_type: "script",
      script_type: scriptType,
      script_mode: scriptMode,
      script: scriptContent,
      file_arg: scriptFileArg || undefined,
      item_name: scriptItemName || undefined,
      value_type: scriptValueType,
      apply_team_tag: common.applyTeamTag,
    });
    setBulkResults(result.results);
    showToast(result.message, result.results.some((r) => r.error) ? "error" : "success");
  };

  const submitSingle = async () => {
    await api.addScriptItem({
      hostname,
      script_type: scriptType,
      script_mode: scriptMode,
      script: scriptContent,
      file_arg: scriptFileArg || undefined,
      item_name: scriptItemName || undefined,
      value_type: scriptValueType,
      delay: common.assembleDelay(),
      units: common.units || undefined,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
      status: common.enabled ? 0 : 1,
      timeout: common.timeoutMode === "override" ? common.timeout : undefined,
      apply_team_tag: common.applyTeamTag,
      ...common.triggerFields(),
    });
    showToast("Item added successfully.", "success");
    setScriptContent("");
    setScriptFileArg("");
    setScriptItemName("");
    common.reset();
    onSuccess();
  };

  const onSubmit = async () => {
    setSaving(true);
    setBulkResults([]);
    try {
      if (bulkMode) {
        await submitBulk();
      } else {
        await submitSingle();
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <BulkModeToggle value={bulkMode} onChange={setBulkMode} />
      {bulkMode ? (
        <MultiHostSelect
          label="Hosts *"
          value={bulkHosts}
          onChange={setBulkHosts}
          hosts={hosts}
          hostsLoading={hostsLoading}
        />
      ) : (
        <HostSelect
          label="Host *"
          value={hostname}
          onChange={setHostname}
          hosts={hosts}
          hostsLoading={hostsLoading}
        />
      )}

      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Script type" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select value={scriptType} onValueChange={(v) => setScriptType(v as typeof scriptType)}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bash">Bash (Linux / macOS)</SelectItem>
                <SelectItem value="powershell">PowerShell (Windows)</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field
          label="Mode"
          hint={
            scriptMode === "command"
              ? "Inline shell command"
              : "Path to a script already on the host"
          }
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        >
          {(id) => (
            <Select
              value={scriptMode}
              onValueChange={(v) => {
                setScriptMode(v as typeof scriptMode);
                setScriptContent("");
                setScriptFileArg("");
              }}
            >
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="command">Run command</SelectItem>
                <SelectItem value="file">Run script file</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
      </div>

      {scriptMode === "command" ? (
        <Field label="Command *" hint="The full command is passed to system.run[] on the agent">
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              value={scriptContent}
              onChange={(e) => setScriptContent(e.target.value)}
              placeholder={
                scriptType === "bash"
                  ? "e.g.  stat -c %s /var/log/app.log"
                  : "e.g.  (Get-Item C:\\logs\\app.log).Length"
              }
            />
          )}
        </Field>
      ) : (
        <>
          <TextField
            label="Script path on host *"
            value={scriptContent}
            onChange={setScriptContent}
            placeholder={
              scriptType === "bash" ? "/opt/checks/check_file.sh" : "C:\\checks\\check_file.ps1"
            }
          />
          <TextField
            label="File to check (optional)"
            value={scriptFileArg}
            onChange={setScriptFileArg}
            placeholder={scriptType === "bash" ? "/var/log/app.log" : "C:\\logs\\app.log"}
            hint="Passed as the first argument ($1 / $args[0]) to your script"
          />
        </>
      )}

      <div className="flex flex-col gap-4 sm:flex-row">
        <Field label="Value type" className="flex min-w-0 flex-1 flex-col gap-1.5">
          {(id) => (
            <Select
              value={String(scriptValueType)}
              onValueChange={(v) => setScriptValueType(Number(v))}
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
        <TextField
          label="Item name (optional)"
          value={scriptItemName}
          onChange={setScriptItemName}
          placeholder="Leave blank for auto-generated name"
          className="flex min-w-0 flex-1 flex-col gap-1.5"
        />
      </div>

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
      <TeamTagSwitch value={common.applyTeamTag} onChange={common.setApplyTeamTag} />

      {!bulkMode && (
        <TriggerToggleFields
          valueType={scriptValueType}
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
      )}

      {bulkResults.length > 0 && <BulkResults results={bulkResults} label="Bulk item add" />}
      <div>
        <Button onClick={onSubmit} disabled={isDisabled}>
          {saving ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Adding…
            </>
          ) : bulkMode ? (
            "Add to all hosts"
          ) : (
            "Add item"
          )}
        </Button>
      </div>

      <InlineItemsList hostname={hostname} skip={bulkMode} />
    </div>
  );
};
