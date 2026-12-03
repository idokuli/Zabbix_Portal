"use client";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Host } from "../../../app/api";
import { api } from "../../../app/api";
import type { BulkResult, ServerItemKey } from "../shared";
import {
  assembleAgentKey,
  BulkResults,
  COMMON_ITEM_KEYS,
  KEY_PARAM_DEFS,
  valueTypes,
} from "../shared";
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

const applyServerItemKey = (
  v: ServerItemKey,
  currentItemName: string,
  {
    setItemName,
    setValueType,
    common,
  }: {
    setItemName: (v: string) => void;
    setValueType: (v: number) => void;
    common: ReturnType<typeof useCommonItemState>;
  },
) => {
  if (!currentItemName) {
    setItemName(v.name);
  }
  setValueType(v.valueType);
  if (v.delay) {
    common.setDelay(v.delay);
  }
  if (v.units !== undefined) {
    common.setUnits(v.units);
  }
  if (v.history) {
    common.setHistory(v.history);
  }
  if (v.trends) {
    common.setTrends(v.trends);
  }
  if (v.description) {
    common.setDescription(v.description);
  }
};

const applyItemKeyString = (
  rawKey: string,
  {
    setItemKey,
    setAgentKeyBase,
    setAgentKeyParams,
    setAgentParamMode,
  }: {
    setItemKey: (v: string) => void;
    setAgentKeyBase: (v: string) => void;
    setAgentKeyParams: (v: string[]) => void;
    setAgentParamMode: (v: boolean) => void;
  },
) => {
  const bracketIdx = rawKey.indexOf("[");
  const base = bracketIdx >= 0 ? rawKey.slice(0, bracketIdx) : rawKey;
  const paramDefs = KEY_PARAM_DEFS[base];
  if (paramDefs && paramDefs.length > 0) {
    const existingParams = bracketIdx >= 0 ? rawKey.slice(bracketIdx + 1, -1).split(",") : [];
    const initial = paramDefs.map((def, i) => existingParams[i] ?? def.default ?? "");
    setAgentKeyBase(base);
    setAgentKeyParams(initial);
    setAgentParamMode(true);
    setItemKey(rawKey);
  } else {
    setItemKey(rawKey);
  }
};

// Free-typing combobox for the agent item key: suggests server-reported keys
// (once loaded for the selected host) or the built-in catalog, grouped by
// category, but a custom key the user types is always accepted as-is.
const ItemKeyCombobox = ({
  value,
  onInputChange,
  onSelectOption,
  options,
  loading,
}: {
  value: string;
  onInputChange: (v: string) => void;
  onSelectOption: (opt: ServerItemKey) => void;
  options: ServerItemKey[];
  loading: boolean;
}) => {
  const [open, setOpen] = useState(false);
  const q = value.toLowerCase();
  const filtered = q
    ? options.filter((o) => o.key.toLowerCase().includes(q) || o.name.toLowerCase().includes(q))
    : options;
  const groups: Array<[string, ServerItemKey[]]> = [];
  for (const opt of filtered) {
    const g = groups.find(([name]) => name === opt.group);
    if (g) {
      g[1].push(opt);
    } else {
      groups.push([opt.group, [opt]]);
    }
  }

  return (
    <Field
      label="Item key *"
      hint={
        loading
          ? "Loading items from Zabbix…"
          : `${options.length > 0 && options !== COMMON_ITEM_KEYS ? `${options.length} keys from Zabbix` : "Using built-in keys"} — select or type your own`
      }
    >
      {(id) => (
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverAnchor asChild>
            <div className="relative">
              <Input
                id={id}
                className="font-mono"
                value={value}
                placeholder="e.g. system.cpu.util[,user]"
                onChange={(e) => {
                  onInputChange(e.target.value);
                  setOpen(true);
                }}
                onFocus={() => setOpen(true)}
              />
              {loading && (
                <Loader2 className="-translate-y-1/2 absolute top-1/2 right-2.5 size-3.5 animate-spin text-text-faint" />
              )}
            </div>
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="max-h-72 w-[--radix-popover-trigger-width] overflow-y-auto p-1"
            onOpenAutoFocus={(e) => e.preventDefault()}
          >
            {filtered.length === 0 && (
              <p className="px-2 py-2 text-sm text-text-muted">
                No matches — keep typing to use a custom key
              </p>
            )}
            {groups.map(([group, opts]) => (
              <div key={group}>
                <p className="px-2 pt-1.5 pb-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-text-faint">
                  {group}
                </p>
                {opts.map((o) => (
                  <button
                    key={o.key}
                    type="button"
                    onClick={() => {
                      onSelectOption(o);
                      setOpen(false);
                    }}
                    className="flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-[var(--radius-sm)] px-2 py-1.5 text-left hover:bg-surface-raised"
                  >
                    <span className="font-mono text-[0.8125rem] font-medium text-text">
                      {o.key}
                    </span>
                    <span className="text-xs text-text-muted">
                      {o.name} · {valueTypes.find((t) => t.value === o.valueType)?.label}
                    </span>
                  </button>
                ))}
              </div>
            ))}
          </PopoverContent>
        </Popover>
      )}
    </Field>
  );
};

export const AgentItemPanel = ({ hosts, hostsLoading, showToast, onSuccess }: PanelProps) => {
  const [hostname, setHostname] = useState("");
  const [serverItemKeys, setServerItemKeys] = useState<ServerItemKey[]>([]);
  const [itemKeysLoading, setItemKeysLoading] = useState(false);
  const [itemName, setItemName] = useState("");
  const [itemKey, setItemKey] = useState("");
  const [agentParamMode, setAgentParamMode] = useState(false);
  const [agentKeyBase, setAgentKeyBase] = useState("");
  const [agentKeyParams, setAgentKeyParams] = useState<string[]>([]);
  const effectiveItemKey =
    agentParamMode && agentKeyBase ? assembleAgentKey(agentKeyBase, agentKeyParams) : itemKey;
  const [valueType, setValueType] = useState(3);
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkHosts, setBulkHosts] = useState<Host[]>([]);
  const [bulkResults, setBulkResults] = useState<BulkResult[]>([]);
  const [saving, setSaving] = useState(false);
  const common = useCommonItemState();

  useEffect(() => {
    if (!hostname) {
      setServerItemKeys([]);
      return;
    }
    let cancelled = false;
    setItemKeysLoading(true);
    api
      .listItemKeys(hostname)
      .then((r) => {
        if (cancelled) {
          return;
        }
        setServerItemKeys(
          r.items.map((i) => ({
            key: i.key_,
            name: i.name,
            valueType: Number.parseInt(i.value_type, 10),
            group: i.group,
            delay: i.delay,
            units: i.units,
            history: i.history,
            trends: i.trends,
            description: i.description,
          })),
        );
      })
      .catch(() => {
        if (!cancelled) {
          setServerItemKeys([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setItemKeysLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hostname]);

  const isDisabled =
    saving || (bulkMode ? bulkHosts.length === 0 : !hostname) || !itemName || !effectiveItemKey;

  const submitBulk = async () => {
    const result = await api.bulkAddItems({
      hostnames: bulkHosts.map((h) => h.host),
      item_type: "agent",
      item_name: itemName,
      item_key: effectiveItemKey,
      value_type: valueType,
      delay: common.assembleDelay(),
      units: common.units || undefined,
      history: common.history,
      trends: common.trends,
      description: common.description || undefined,
      apply_team_tag: common.applyTeamTag,
    });
    setBulkResults(result.results);
    showToast(result.message, result.results.some((r) => r.error) ? "error" : "success");
  };

  const submitSingle = async () => {
    await api.addItem({
      hostname,
      item_name: itemName,
      item_key: effectiveItemKey,
      value_type: valueType,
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
    setItemName("");
    setItemKey("");
    setAgentParamMode(false);
    setAgentKeyBase("");
    setAgentKeyParams([]);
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

      <TextField
        label="Item name"
        value={itemName}
        onChange={setItemName}
        placeholder="e.g. CPU User Time"
      />

      {agentParamMode ? (
        <div className="rounded-[var(--radius-md)] border border-border p-3">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-sm font-semibold text-accent">{agentKeyBase}</span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setAgentParamMode(false);
                setItemKey(agentKeyBase);
                setAgentKeyBase("");
                setAgentKeyParams([]);
              }}
            >
              Change key
            </Button>
          </div>
          <div className="flex flex-col gap-3">
            {(KEY_PARAM_DEFS[agentKeyBase] ?? []).map((param, i) =>
              param.type === "select" ? (
                <Field key={param.label} label={param.label} hint={param.helperText}>
                  {(id) => (
                    <Select
                      value={(agentKeyParams[i] ?? param.default ?? "") || "__empty__"}
                      onValueChange={(v) =>
                        setAgentKeyParams((prev) => {
                          const next = [...prev];
                          next[i] = v === "__empty__" ? "" : v;
                          return next;
                        })
                      }
                    >
                      <SelectTrigger id={id}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {param.options.map((o) => (
                          <SelectItem key={o.value} value={o.value || "__empty__"}>
                            {o.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              ) : (
                <TextField
                  key={param.label}
                  label={param.label}
                  value={agentKeyParams[i] ?? ""}
                  placeholder={param.placeholder}
                  hint={param.helperText}
                  onChange={(v) =>
                    setAgentKeyParams((prev) => {
                      const next = [...prev];
                      next[i] = v;
                      return next;
                    })
                  }
                />
              ),
            )}
          </div>
          <p className="mt-3 font-mono text-xs text-text-muted">
            Key: <strong className="text-text">{effectiveItemKey}</strong>
          </p>
        </div>
      ) : (
        <ItemKeyCombobox
          value={itemKey}
          onInputChange={setItemKey}
          options={serverItemKeys.length > 0 ? serverItemKeys : COMMON_ITEM_KEYS}
          loading={itemKeysLoading}
          onSelectOption={(v) => {
            applyServerItemKey(v, itemName, { setItemName, setValueType, common });
            applyItemKeyString(v.key, {
              setItemKey,
              setAgentKeyBase,
              setAgentKeyParams,
              setAgentParamMode,
            });
          }}
        />
      )}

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
