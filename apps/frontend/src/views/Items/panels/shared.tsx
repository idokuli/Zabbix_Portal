"use client";
import { AlertTriangle, Info, Loader2, X } from "lucide-react";
import { type ReactNode, useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type { Host } from "../../../app/api";
import { api } from "../../../app/api";
import { generateId } from "../../../app/utils";
import { operators } from "../../Triggers/shared";
import { severities } from "../shared";

// value_type: 0=Float, 1=String, 2=Log, 3=Integer, 4=Text
const NUMERIC_VALUE_TYPES = new Set([0, 3]);

const MATCH_TYPES = [
  { value: "like", label: "contains" },
  { value: "notlike", label: "does not contain" },
  { value: "regexp", label: "matches regex" },
  { value: "notregexp", label: "does not match regex" },
];

export type CustomInterval = {
  _key: string;
  type: "flexible" | "scheduling";
  interval: string;
  period: string;
};

export type PanelProps = {
  hosts: Host[];
  hostsLoading: boolean;
  showToast: (msg: string, sev: "success" | "error") => void;
  onSuccess: () => void;
};

// Label + control + optional hint, the one form-row shape used by every panel.
export const Field = ({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
  className?: string;
}) => {
  const id = useId();
  return (
    <div className={className ?? "flex min-w-0 flex-1 flex-col gap-1.5"}>
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-xs text-text-muted">{hint}</p>}
    </div>
  );
};

// Info/warning callout, shared by every panel that explains a prerequisite or
// caveat (agent config flags, required interfaces, etc.) — the same visual
// pattern as Items/index.tsx's per-item-type ITEM_TYPE_META banners.
export const Banner = ({ tone, children }: { tone: "info" | "warning"; children: ReactNode }) => (
  <div
    className={
      tone === "info"
        ? "flex items-start gap-2 rounded-[var(--radius-md)] border border-info/30 bg-info-soft px-3 py-2 text-sm text-info"
        : "flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning"
    }
  >
    {tone === "info" ? (
      <Info className="mt-0.5 size-4 shrink-0" />
    ) : (
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
    )}
    <span>{children}</span>
  </div>
);

export type KeyValuePair = { _key: string; name: string; value: string };

// Editable name/value row list — request headers and query fields on the
// HTTP panel, script parameters on the Zabbix Script and Browser panels.
export const KeyValueListEditor = ({
  label,
  namePlaceholder,
  addLabel,
  items,
  onChange,
}: {
  label: string;
  namePlaceholder: string;
  addLabel: string;
  items: KeyValuePair[];
  onChange: (updater: (prev: KeyValuePair[]) => KeyValuePair[]) => void;
}) => (
  <div>
    <p className="mb-1 text-xs text-text-muted">{label}</p>
    <div className="flex flex-col gap-2">
      {items.map((item, i) => (
        <div key={item._key} className="flex items-center gap-2">
          <Input
            placeholder={namePlaceholder}
            value={item.name}
            className="flex-1"
            onChange={(e) =>
              onChange((p) => p.map((r, j) => (j === i ? { ...r, name: e.target.value } : r)))
            }
          />
          <Input
            placeholder="value"
            value={item.value}
            className="flex-[2]"
            onChange={(e) =>
              onChange((p) => p.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))
            }
          />
          <button
            type="button"
            aria-label="Remove"
            onClick={() => onChange((p) => p.filter((_, j) => j !== i))}
            className="cursor-pointer rounded p-1 text-text-faint hover:text-danger"
          >
            <X className="size-4" />
          </button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="self-start"
        onClick={() => onChange((p) => [...p, { _key: generateId(), name: "", value: "" }])}
      >
        {addLabel}
      </Button>
    </div>
  </div>
);

export const TextField = ({
  label,
  hint,
  value,
  onChange,
  placeholder,
  className,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) => (
  <Field label={label} hint={hint} className={className}>
    {(id) => (
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    )}
  </Field>
);

export const SwitchRow = ({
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
    <div className="flex items-center gap-2">
      <Switch id={id} checked={checked} onCheckedChange={onChange} />
      <Label htmlFor={id} className="cursor-pointer text-sm font-normal">
        {label}
      </Label>
    </div>
  );
};

export const HostSelect = ({
  label,
  value,
  onChange,
  hosts,
  hostsLoading,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hosts: Host[];
  hostsLoading: boolean;
}) => (
  <div className="flex flex-col gap-1.5">
    <Label>{label}</Label>
    <Combobox
      aria-label={label}
      value={value}
      onChange={onChange}
      loading={hostsLoading}
      placeholder="Select a host…"
      options={hosts.map((h) => ({ value: h.host, label: h.host }))}
    />
  </div>
);

export const MultiHostSelect = ({
  value,
  onChange,
  label,
  hosts,
  hostsLoading,
}: {
  value: Host[];
  onChange: (v: Host[]) => void;
  label: string;
  hosts: Host[];
  hostsLoading: boolean;
}) => (
  <div className="flex flex-col gap-1.5">
    <Label className="flex items-center gap-2">
      {label}
      {hostsLoading && <Loader2 className="size-3.5 animate-spin text-text-faint" />}
    </Label>
    <MultiSelect
      placeholder="Select hosts…"
      options={hosts.map((h) => ({ value: h.hostid, label: h.host }))}
      value={value.map((h) => h.hostid)}
      onChange={(ids) => onChange(hosts.filter((h) => ids.includes(h.hostid)))}
    />
  </div>
);

export const CustomIntervalsEditor = ({
  intervals,
  onChange,
}: {
  intervals: CustomInterval[];
  onChange: (v: CustomInterval[]) => void;
}) => (
  <div className="flex flex-col gap-2">
    <p className="text-xs text-text-muted">
      Custom intervals (override the update interval for specific time windows)
    </p>
    {intervals.map((ci, i) => (
      <div key={ci._key} className="flex items-start gap-2">
        <div className="flex w-32 shrink-0 flex-col gap-1.5">
          <Select
            value={ci.type}
            onValueChange={(v) =>
              onChange(
                intervals.map((r, j) =>
                  j === i ? { ...r, type: v as "flexible" | "scheduling", period: "" } : r,
                ),
              )
            }
          >
            <SelectTrigger aria-label="Interval type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="flexible">Flexible</SelectItem>
              <SelectItem value="scheduling">Scheduling</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <TextField
          label={ci.type === "scheduling" ? "Schedule expression" : "Interval"}
          value={ci.interval}
          placeholder={ci.type === "scheduling" ? "wd1-5h9" : "50s"}
          hint={ci.type === "scheduling" ? "e.g. wd1-5h9 = Mon–Fri at 09:00" : "e.g. 50s"}
          onChange={(v) => onChange(intervals.map((r, j) => (j === i ? { ...r, interval: v } : r)))}
        />
        {ci.type === "flexible" && (
          <TextField
            label="Period"
            value={ci.period}
            placeholder="1-7,00:00-24:00"
            hint="days,HH:MM-HH:MM e.g. 1-5,09:00-18:00"
            onChange={(v) => onChange(intervals.map((r, j) => (j === i ? { ...r, period: v } : r)))}
          />
        )}
        <button
          type="button"
          aria-label="Remove custom interval"
          onClick={() => onChange(intervals.filter((_, j) => j !== i))}
          className="mt-6 cursor-pointer rounded p-1.5 text-text-faint hover:text-danger"
        >
          <X className="size-4" />
        </button>
      </div>
    ))}
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className="self-start"
      onClick={() =>
        onChange([...intervals, { _key: generateId(), type: "flexible", interval: "", period: "" }])
      }
    >
      + Add custom interval
    </Button>
  </div>
);

export const TimeoutSelector = ({
  mode,
  value,
  onModeChange,
  onValueChange,
}: {
  mode: "global" | "override";
  value: string;
  onModeChange: (m: "global" | "override") => void;
  onValueChange: (v: string) => void;
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <span className="min-w-20 text-sm text-text-muted">Timeout</span>
    <Button
      type="button"
      size="sm"
      variant={mode === "global" ? "default" : "outline"}
      onClick={() => onModeChange("global")}
    >
      Global
    </Button>
    <Button
      type="button"
      size="sm"
      variant={mode === "override" ? "default" : "outline"}
      onClick={() => onModeChange("override")}
    >
      Override
    </Button>
    {mode === "override" && (
      <div className="w-36">
        <Input
          aria-label="Timeout"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder="3s"
        />
      </div>
    )}
  </div>
);

export const CommonFields = ({
  delay,
  setDelay,
  units,
  setUnits,
  history,
  setHistory,
  trends,
  setTrends,
  description,
  setDescription,
  withUnits = true,
}: {
  delay: string;
  setDelay: (v: string) => void;
  units?: string;
  setUnits?: (v: string) => void;
  history: string;
  setHistory: (v: string) => void;
  trends: string;
  setTrends: (v: string) => void;
  description: string;
  setDescription: (v: string) => void;
  withUnits?: boolean;
}) => (
  <>
    <div className="flex flex-col gap-4 sm:flex-row">
      <TextField
        label="Update interval *"
        value={delay}
        onChange={setDelay}
        placeholder="1m"
        hint="e.g. 30s, 1m, 5m, 1h"
      />
      {withUnits && setUnits && units !== undefined && (
        <TextField
          label="Units"
          value={units}
          onChange={setUnits}
          placeholder="%, B, bps, rpm…"
          hint="Displayed after the value"
        />
      )}
    </div>
    <div className="flex flex-col gap-4 sm:flex-row">
      <TextField
        label="History"
        value={history}
        onChange={setHistory}
        placeholder="31d"
        hint="Keep raw data for (e.g. 7d, 31d, 0 = don't store)"
      />
      <TextField
        label="Trends"
        value={trends}
        onChange={setTrends}
        placeholder="365d"
        hint="Keep hourly aggregates for (e.g. 365d, 0 = don't store)"
      />
    </div>
    <Field label="Description">
      {(id) => (
        <Textarea
          id={id}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional notes about this item"
        />
      )}
    </Field>
  </>
);

// Auto-create-trigger toggle, shared across every item panel. The condition it builds
// adapts to the item's value_type: numeric items (Float/Integer) get a real threshold
// trigger; string/log/text items get a pattern-match trigger. Leaving the
// threshold/pattern blank falls back to a nodata() "stopped reporting" trigger on the
// backend (see Item_Manager/triggers.py maybe_create_trigger()) — useful for
// boolean-like items (e.g. an HTTP check or process-up item) where there's nothing
// meaningful to threshold against, but you still want to know if it goes quiet.
export const TriggerToggleFields = ({
  valueType,
  createTrigger,
  setCreateTrigger,
  triggerOperator,
  setTriggerOperator,
  triggerThreshold,
  setTriggerThreshold,
  triggerPattern,
  setTriggerPattern,
  triggerMatchType,
  setTriggerMatchType,
  triggerPriority,
  setTriggerPriority,
}: {
  valueType: number;
  createTrigger: boolean;
  setCreateTrigger: (v: boolean) => void;
  triggerOperator: string;
  setTriggerOperator: (v: string) => void;
  triggerThreshold: string;
  setTriggerThreshold: (v: string) => void;
  triggerPattern: string;
  setTriggerPattern: (v: string) => void;
  triggerMatchType: string;
  setTriggerMatchType: (v: string) => void;
  triggerPriority: number;
  setTriggerPriority: (v: number) => void;
}) => {
  const isNumeric = NUMERIC_VALUE_TYPES.has(valueType);
  return (
    <>
      <SwitchRow checked={createTrigger} onChange={setCreateTrigger} label="Auto-create trigger" />
      {createTrigger && (
        <div className="flex flex-col gap-4 sm:flex-row">
          {isNumeric ? (
            <>
              <Field label="Operator" className="flex w-28 shrink-0 flex-col gap-1.5">
                {(id) => (
                  <Select value={triggerOperator} onValueChange={setTriggerOperator}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {operators.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <TextField
                label="Threshold"
                value={triggerThreshold}
                onChange={setTriggerThreshold}
                placeholder="e.g. 90"
                hint="Leave blank to alert on no data instead"
              />
            </>
          ) : (
            <>
              <Field label="Match type" className="flex w-44 shrink-0 flex-col gap-1.5">
                {(id) => (
                  <Select value={triggerMatchType} onValueChange={setTriggerMatchType}>
                    <SelectTrigger id={id}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {MATCH_TYPES.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
              <TextField
                label="Pattern"
                value={triggerPattern}
                onChange={setTriggerPattern}
                placeholder="e.g. ERROR"
                hint="Leave blank to alert on no data instead"
              />
            </>
          )}
          <Field label="Severity" className="flex w-36 shrink-0 flex-col gap-1.5">
            {(id) => (
              <Select
                value={String(triggerPriority)}
                onValueChange={(v) => setTriggerPriority(Number(v))}
              >
                <SelectTrigger id={id}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {severities.map((s) => (
                    <SelectItem key={s.value} value={String(s.value)}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        </div>
      )}
    </>
  );
};

export const EnabledSwitch = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) => <SwitchRow checked={value} onChange={onChange} label="Enabled" />;

export const TeamTagSwitch = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) => <SwitchRow checked={value} onChange={onChange} label="Tag with my team" />;

export const useCommonItemState = (options?: { defaultTrends?: string }) => {
  const defaultTrends = options?.defaultTrends ?? "365d";
  const [delay, setDelay] = useState("1m");
  const [units, setUnits] = useState("");
  const [history, setHistory] = useState("31d");
  const [trends, setTrends] = useState(defaultTrends);
  const [description, setDescription] = useState("");
  const [enabled, setEnabled] = useState(true);
  const [applyTeamTag, setApplyTeamTag] = useState(true);
  const [timeoutMode, setTimeoutMode] = useState<"global" | "override">("global");
  const [timeout, setTimeout] = useState("3s");
  const [customIntervals, setCustomIntervals] = useState<CustomInterval[]>([]);
  const [createTrigger, setCreateTrigger] = useState(false);
  const [triggerOperator, setTriggerOperator] = useState(">");
  const [triggerThreshold, setTriggerThreshold] = useState("");
  const [triggerPattern, setTriggerPattern] = useState("");
  const [triggerMatchType, setTriggerMatchType] = useState("like");
  const [triggerPriority, setTriggerPriority] = useState(3);

  const assembleDelay = () => {
    const parts = customIntervals
      .filter((ci) => (ci.type === "scheduling" ? ci.interval : ci.interval && ci.period))
      .map((ci) => (ci.type === "flexible" ? `${ci.interval}/${ci.period}` : ci.interval));
    return parts.length > 0 ? `${delay};${parts.join(";")}` : delay;
  };

  // Backend fields for POST /items/*: create_trigger, trigger_operator, trigger_threshold
  // (number|undefined), trigger_pattern, trigger_match_type, trigger_priority.
  const triggerFields = () => ({
    create_trigger: createTrigger,
    trigger_operator: triggerOperator,
    trigger_threshold: triggerThreshold.trim() ? Number(triggerThreshold) : undefined,
    trigger_pattern: triggerPattern,
    trigger_match_type: triggerMatchType,
    trigger_priority: triggerPriority,
  });

  const reset = () => {
    setDelay("1m");
    setUnits("");
    setHistory("31d");
    setTrends(defaultTrends);
    setDescription("");
    setEnabled(true);
    setApplyTeamTag(true);
    setTimeoutMode("global");
    setTimeout("3s");
    setCustomIntervals([]);
    setCreateTrigger(false);
    setTriggerOperator(">");
    setTriggerThreshold("");
    setTriggerPattern("");
    setTriggerMatchType("like");
    setTriggerPriority(3);
  };

  return {
    delay,
    setDelay,
    units,
    setUnits,
    history,
    setHistory,
    trends,
    setTrends,
    description,
    setDescription,
    enabled,
    setEnabled,
    applyTeamTag,
    setApplyTeamTag,
    timeoutMode,
    setTimeoutMode,
    timeout,
    setTimeout,
    customIntervals,
    setCustomIntervals,
    createTrigger,
    setCreateTrigger,
    triggerOperator,
    setTriggerOperator,
    triggerThreshold,
    setTriggerThreshold,
    triggerPattern,
    setTriggerPattern,
    triggerMatchType,
    setTriggerMatchType,
    triggerPriority,
    setTriggerPriority,
    triggerFields,
    assembleDelay,
    reset,
  };
};

export const BulkModeToggle = ({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) => <SwitchRow checked={value} onChange={onChange} label="Bulk mode (add to multiple hosts)" />;

type InlineItem = { itemid: string; name: string; key_: string; delay: string };

export const useInlineItems = (hostname: string, skip = false) => {
  const [items, setItems] = useState<InlineItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!hostname || skip) {
      setItems([]);
      return;
    }
    setLoading(true);
    api
      .listItems(hostname)
      .then((r) => setItems(r.items))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [hostname, skip]);

  return { items, loading };
};

export const InlineItemsList = ({
  hostname,
  skip = false,
}: {
  hostname: string;
  skip?: boolean;
}) => {
  const { items, loading } = useInlineItems(hostname, skip);
  if (!hostname || skip) {
    return null;
  }
  return (
    <div className="border-t border-border pt-3">
      <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-text-muted">
        {loading && <Loader2 className="size-3.5 animate-spin" />}
        {loading
          ? "Loading existing items…"
          : `${items.length} existing item${items.length === 1 ? "" : "s"} on this host`}
      </p>
      {!loading && items.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {items.map((it) => (
            <li key={it.itemid} className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-text-muted">
                {it.key_}
              </span>
              <span className="shrink-0 text-xs text-text-faint">{it.name}</span>
            </li>
          ))}
        </ul>
      )}
      {!loading && items.length === 0 && (
        <p className="text-xs text-text-faint">No items yet on this host.</p>
      )}
    </div>
  );
};
