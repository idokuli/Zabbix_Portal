"use client";
import { Play, Square } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type AlertRule, api, type Host } from "../../app/api";
import { SEVERITIES } from "../../app/severity";
import { type CustomSound, isCustomId, listSounds, playSoundById } from "../../lib/soundLibrary";
import { getRuleSounds } from "./shared";

export const SEV_LABELS: Record<number, { label: string; color: string }> = Object.fromEntries(
  SEVERITIES.map((s) => [s.value, { label: s.label, color: s.color }]),
);

type ItemDef2 = { itemid: string; name: string; key_: string; value_type: string };

const isTextType = (vt: string) => vt === "1" || vt === "2" || vt === "4";

type OscType = "sine" | "square" | "triangle" | "sawtooth";
const _tone = (
  ctx: AudioContext,
  opts: { freq: number; start: number; dur: number; type?: OscType; peak?: number },
) => {
  const g = ctx.createGain();
  g.connect(ctx.destination);
  const t0 = ctx.currentTime + opts.start;
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(opts.peak ?? 0.35, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + opts.dur);
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? "sine";
  osc.frequency.value = opts.freq;
  osc.connect(g);
  osc.start(t0);
  osc.stop(t0 + opts.dur + 0.05);
};

const PREVIEW_SOUNDS: Record<string, (ctx: AudioContext) => void> = {
  beep: (ctx) => {
    _tone(ctx, { freq: 740, start: 0, dur: 0.22 });
    _tone(ctx, { freq: 740, start: 0.28, dur: 0.22 });
  },
  chime: (ctx) => {
    for (const [i, f] of [523, 659, 784].entries()) {
      _tone(ctx, { freq: f, start: i * 0.13, dur: 0.35, type: "triangle", peak: 0.3 });
    }
  },
  ping: (ctx) => _tone(ctx, { freq: 880, start: 0, dur: 0.5, type: "triangle", peak: 0.32 }),
  alarm: (ctx) => {
    for (const i of [0, 1, 2, 3]) {
      _tone(ctx, {
        freq: i % 2 ? 660 : 880,
        start: i * 0.16,
        dur: 0.13,
        type: "square",
        peak: 0.28,
      });
    }
  },
};

export const BUILTIN_SOUND_OPTIONS: { key: string; label: string }[] = [
  { key: "default", label: "Default (global)" },
  { key: "none", label: "No sound" },
  { key: "beep", label: "Beep" },
  { key: "chime", label: "Chime" },
  { key: "ping", label: "Ping" },
  { key: "alarm", label: "Alarm" },
];

export const useSoundPreview = () => {
  const [previewingKey, setPreviewingKey] = useState<string | null>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopCurrentPreview = () => {
    if (previewCtxRef.current) {
      void previewCtxRef.current.close();
      previewCtxRef.current = null;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current = null;
    }
  };

  const playCustomSound = (effectiveKey: string) => {
    playSoundById(effectiveKey)
      .then((audio) => {
        if (!audio) {
          setPreviewingKey(null);
          return;
        }
        previewAudioRef.current = audio;
        audio.onended = () => {
          previewAudioRef.current = null;
          setPreviewingKey(null);
        };
      })
      .catch(() => setPreviewingKey(null));
  };

  const playBuiltinSound = (effectiveKey: string) => {
    try {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        setPreviewingKey(null);
        return;
      }
      const ctx = new AudioCtx();
      previewCtxRef.current = ctx;
      (PREVIEW_SOUNDS[effectiveKey] ?? PREVIEW_SOUNDS.beep)(ctx);
      setTimeout(() => {
        if (previewCtxRef.current === ctx) {
          void ctx.close();
          previewCtxRef.current = null;
          setPreviewingKey(null);
        }
      }, 2000);
    } catch {
      setPreviewingKey(null);
    }
  };

  const handleSoundPreview = (previewKey: string, soundKey: string) => {
    if (soundKey === "none") {
      return;
    }
    const effectiveKey =
      soundKey === "default" ? (localStorage.getItem("alertSoundPreset") ?? "beep") : soundKey;
    if (effectiveKey === "none") {
      return;
    }
    if (previewingKey === previewKey) {
      stopCurrentPreview();
      setPreviewingKey(null);
      return;
    }
    stopCurrentPreview();
    setPreviewingKey(previewKey);
    if (isCustomId(effectiveKey)) {
      playCustomSound(effectiveKey);
    } else {
      playBuiltinSound(effectiveKey);
    }
  };

  return { previewingKey, handleSoundPreview };
};

const SeveritySelect = ({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  className?: string;
}) => (
  <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
    <SelectTrigger aria-label="Severity" className={className}>
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      {Object.entries(SEV_LABELS)
        .sort((x, y) => Number(y[0]) - Number(x[0]))
        .map(([k, v]) => (
          <SelectItem key={k} value={k}>
            <span className="inline-flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ backgroundColor: v.color }} />
              {v.label}
            </span>
          </SelectItem>
        ))}
    </SelectContent>
  </Select>
);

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

const SoundRow = ({
  value,
  onChange,
  soundOptions,
  previewingKey,
  previewKey,
  onPreview,
}: {
  value: string;
  onChange: (v: string) => void;
  soundOptions: { key: string; label: string }[];
  previewingKey: string | null;
  previewKey: string;
  onPreview: (previewKey: string, soundKey: string) => void;
}) => {
  const playing = previewingKey === previewKey;
  const tip = playing ? "Stop preview" : "Preview sound";
  return (
    <div className="flex items-end gap-2">
      <Field label="Alert sound" className="flex-1">
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {soundOptions.map((s) => (
              <SelectItem key={s.key} value={s.key}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <button
              type="button"
              aria-label={tip}
              disabled={value === "none"}
              onClick={() => onPreview(previewKey, value)}
              className={cn(
                "mb-1 cursor-pointer rounded p-1.5 disabled:cursor-default disabled:opacity-40",
                playing ? "text-accent" : "text-text-muted hover:text-text",
              )}
            >
              {playing ? <Square className="size-[18px]" /> : <Play className="size-[18px]" />}
            </button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
    </div>
  );
};

const ConditionRow = ({
  operator,
  onOperatorChange,
  threshold,
  onThresholdChange,
  severity,
  onSeverityChange,
}: {
  operator: string;
  onOperatorChange: (v: string) => void;
  threshold: string;
  onThresholdChange: (v: string) => void;
  severity: number;
  onSeverityChange: (v: number) => void;
}) => (
  <div className="flex gap-3">
    <Field label="Operator" className="w-[100px] shrink-0">
      <Select value={operator} onValueChange={onOperatorChange}>
        <SelectTrigger aria-label="Operator" className="font-mono">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {([">", ">=", "<", "<="] as const).map((op) => (
            <SelectItem key={op} value={op} className="font-mono">
              {op}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
    <Field label="Threshold" className="flex-1">
      <Input
        type="number"
        value={threshold}
        onChange={(e) => onThresholdChange(e.target.value)}
        placeholder="e.g. 90"
      />
    </Field>
    <Field label="Severity" className="w-[140px] shrink-0">
      <SeveritySelect value={severity} onChange={onSeverityChange} />
    </Field>
  </div>
);

const TextMatchRow = ({
  operator,
  onOperatorChange,
  expectedContains,
  onExpectedContainsChange,
  severity,
  onSeverityChange,
  showHint,
}: {
  operator: string;
  onOperatorChange: (v: string) => void;
  expectedContains: string;
  onExpectedContainsChange: (v: string) => void;
  severity: number;
  onSeverityChange: (v: number) => void;
  showHint?: boolean;
}) => (
  <div className="flex gap-3">
    <Field label="Match" className="w-[170px] shrink-0">
      <Select
        value={operator === "!contains" ? "!contains" : "contains"}
        onValueChange={onOperatorChange}
      >
        <SelectTrigger aria-label="Match">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="contains">contains</SelectItem>
          <SelectItem value="!contains">does not contain</SelectItem>
        </SelectContent>
      </Select>
    </Field>
    <Field
      label="Text to match"
      className="flex-1"
      hint={
        showHint
          ? operator === "contains"
            ? "Fires when value contains this text"
            : "Fires when value does not contain this text"
          : undefined
      }
    >
      <Input
        value={expectedContains}
        onChange={(e) => onExpectedContainsChange(e.target.value)}
        placeholder="e.g. ERROR"
      />
    </Field>
    <Field label="Severity" className="w-[140px] shrink-0">
      <SeveritySelect value={severity} onChange={onSeverityChange} />
    </Field>
  </div>
);

type HealthMonitor = {
  itemid: string;
  name: string;
  host: string;
  hostid: string;
  expected: string;
  working: boolean;
};

const ItemRuleFields = ({
  items,
  selectedItemIds,
  operator,
  onOperatorChange,
  expectedContains,
  onExpectedContainsChange,
  threshold,
  onThresholdChange,
  severity,
  onSeverityChange,
}: {
  items: ItemDef2[];
  selectedItemIds: Set<string>;
  operator: string;
  onOperatorChange: (v: string) => void;
  expectedContains: string;
  onExpectedContainsChange: (v: string) => void;
  threshold: string;
  onThresholdChange: (v: string) => void;
  severity: number;
  onSeverityChange: (v: number) => void;
}) => {
  const selectedItems = items.filter((i) => selectedItemIds.has(i.itemid));
  const allText = selectedItems.length > 0 && selectedItems.every((i) => isTextType(i.value_type));

  if (!allText) {
    return (
      <ConditionRow
        operator={operator}
        onOperatorChange={onOperatorChange}
        threshold={threshold}
        onThresholdChange={onThresholdChange}
        severity={severity}
        onSeverityChange={onSeverityChange}
      />
    );
  }

  return (
    <TextMatchRow
      operator={operator}
      onOperatorChange={onOperatorChange}
      expectedContains={expectedContains}
      onExpectedContainsChange={onExpectedContainsChange}
      severity={severity}
      onSeverityChange={onSeverityChange}
      showHint
    />
  );
};

// A pickable list row. The row wraps a real Checkbox (a <button>), so it must not
// itself be a <button> — same constraint as Users/RolePicker.tsx.
const PickRow = ({
  selected,
  onPick,
  children,
}: {
  selected: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) => (
  // biome-ignore lint/a11y/useSemanticElements: wraps a real Checkbox <button>
  <div
    role="button"
    tabIndex={0}
    onClick={onPick}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onPick();
      }
    }}
    className={cn(
      "flex cursor-pointer items-center gap-3 px-4 py-2",
      selected ? "bg-accent-soft" : "hover:bg-surface-raised",
    )}
  >
    <Checkbox checked={selected} tabIndex={-1} />
    {children}
  </div>
);

const ItemListItem = ({
  item,
  checked,
  onToggle,
}: {
  item: ItemDef2;
  checked: boolean;
  onToggle: (itemid: string) => void;
}) => (
  <PickRow selected={checked} onPick={() => onToggle(item.itemid)}>
    <span className="min-w-0 flex-1">
      <span className={cn("block truncate text-sm", checked ? "font-semibold" : "font-normal")}>
        {item.name}
      </span>
      <span className="block truncate font-mono text-xs text-text-muted">{item.key_}</span>
    </span>
  </PickRow>
);

const MonitorListItem = ({
  m,
  selected,
  onSelect,
}: {
  m: HealthMonitor;
  selected: boolean;
  onSelect: (m: HealthMonitor) => void;
}) => (
  <PickRow selected={selected} onPick={() => onSelect(m)}>
    <span className="min-w-0 flex-1">
      <span className={cn("block truncate text-sm", selected ? "font-semibold" : "font-normal")}>
        {m.name}
      </span>
      <span className="block truncate text-xs text-text-muted">{m.host}</span>
    </span>
    <span
      className="size-2 shrink-0 rounded-full"
      style={{ backgroundColor: m.working ? "var(--ov-success)" : "var(--ov-danger)" }}
    />
  </PickRow>
);

const HostSelect = ({
  hosts,
  value,
  onChange,
}: {
  hosts: Host[];
  value: string;
  onChange: (v: string) => void;
}) => (
  <Field label="Host">
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Select a host…" />
      </SelectTrigger>
      <SelectContent>
        {hosts.map((h) => (
          <SelectItem key={h.hostid} value={h.host}>
            {h.host}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  </Field>
);

const ItemRuleTopFields = ({
  hosts,
  selectedHost,
  onHostChange,
  items,
  selectedItemIds,
  operator,
  onOperatorChange,
  expectedContains,
  onExpectedContainsChange,
  threshold,
  onThresholdChange,
  severity,
  onSeverityChange,
}: {
  hosts: Host[];
  selectedHost: string;
  onHostChange: (v: string) => void;
  items: ItemDef2[];
  selectedItemIds: Set<string>;
  operator: string;
  onOperatorChange: (v: string) => void;
  expectedContains: string;
  onExpectedContainsChange: (v: string) => void;
  threshold: string;
  onThresholdChange: (v: string) => void;
  severity: number;
  onSeverityChange: (v: number) => void;
}) => (
  <>
    <HostSelect hosts={hosts} value={selectedHost} onChange={onHostChange} />
    <ItemRuleFields
      items={items}
      selectedItemIds={selectedItemIds}
      operator={operator}
      onOperatorChange={onOperatorChange}
      expectedContains={expectedContains}
      onExpectedContainsChange={onExpectedContainsChange}
      threshold={threshold}
      onThresholdChange={onThresholdChange}
      severity={severity}
      onSeverityChange={onSeverityChange}
    />
  </>
);

const ServiceRuleTopFields = ({
  severity,
  onSeverityChange,
  expectedContains,
  onExpectedContainsChange,
}: {
  severity: number;
  onSeverityChange: (v: number) => void;
  expectedContains: string;
  onExpectedContainsChange: (v: string) => void;
}) => (
  <>
    <Field label="Severity">
      <SeveritySelect value={severity} onChange={onSeverityChange} />
    </Field>
    <Field
      label="Expected response contains"
      hint="Rule fires when the response body does NOT contain this string"
    >
      <Input value={expectedContains} onChange={(e) => onExpectedContainsChange(e.target.value)} />
    </Field>
  </>
);

const ListSkeleton = ({ rows }: { rows: number }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
      <div key={i} className="px-4 py-1">
        <div className="h-9 animate-pulse rounded bg-surface-raised" />
      </div>
    ))}
  </>
);

const ItemRuleListSection = ({
  selectedHost,
  itemsLoading,
  filteredItems,
  selectedItemIds,
  onClearSelection,
  itemSearch,
  onItemSearchChange,
  onToggleItem,
}: {
  selectedHost: string;
  itemsLoading: boolean;
  filteredItems: ItemDef2[];
  selectedItemIds: Set<string>;
  onClearSelection: () => void;
  itemSearch: string;
  onItemSearchChange: (v: string) => void;
  onToggleItem: (itemid: string) => void;
}) => {
  if (!selectedHost) {
    return (
      <p className="py-6 text-center text-sm text-text-muted">Select a host to see its items.</p>
    );
  }
  return (
    <>
      <div className="px-4 pb-2 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-text-muted">
            {itemsLoading
              ? "Loading items…"
              : `${filteredItems.length} items — ${selectedItemIds.size} selected`}
          </span>
          {selectedItemIds.size > 0 && (
            <button
              type="button"
              onClick={onClearSelection}
              className="cursor-pointer text-xs text-accent hover:underline"
            >
              Clear selection
            </button>
          )}
        </div>
        <Input
          placeholder="Search items…"
          value={itemSearch}
          onChange={(e) => onItemSearchChange(e.target.value)}
          disabled={itemsLoading}
        />
      </div>
      <div className="ov-scrollbar max-h-[280px] overflow-y-auto pb-2">
        {itemsLoading ? (
          <ListSkeleton rows={5} />
        ) : filteredItems.length === 0 ? (
          <p className="py-4 text-center text-sm text-text-muted">No numeric items found</p>
        ) : (
          filteredItems.map((item) => (
            <ItemListItem
              key={item.itemid}
              item={item}
              checked={selectedItemIds.has(item.itemid)}
              onToggle={onToggleItem}
            />
          ))
        )}
      </div>
    </>
  );
};

const ServiceRuleListSection = ({
  monitorsLoading,
  filteredMonitors,
  selectedMonitor,
  monitorSearch,
  onMonitorSearchChange,
  onSelectMonitor,
}: {
  monitorsLoading: boolean;
  filteredMonitors: HealthMonitor[];
  selectedMonitor: HealthMonitor | null;
  monitorSearch: string;
  onMonitorSearchChange: (v: string) => void;
  onSelectMonitor: (m: HealthMonitor) => void;
}) => (
  <>
    <div className="px-4 pb-2 pt-3">
      <p className="mb-2 text-xs font-semibold text-text-muted">
        {monitorsLoading
          ? "Loading health monitors…"
          : `${filteredMonitors.length} health monitors`}
      </p>
      <Input
        placeholder="Search monitors…"
        value={monitorSearch}
        onChange={(e) => onMonitorSearchChange(e.target.value)}
        disabled={monitorsLoading}
      />
    </div>
    <div className="ov-scrollbar max-h-[280px] overflow-y-auto pb-2">
      {monitorsLoading ? (
        <ListSkeleton rows={4} />
      ) : filteredMonitors.length === 0 ? (
        <p className="py-4 text-center text-sm text-text-muted">No health monitors found</p>
      ) : (
        filteredMonitors.map((m) => (
          <MonitorListItem
            key={m.itemid}
            m={m}
            selected={selectedMonitor?.itemid === m.itemid}
            onSelect={onSelectMonitor}
          />
        ))
      )}
    </div>
  </>
);

export const AddRuleDialog = ({
  open,
  onClose,
  onCreated,
  showToast,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  showToast: (msg: string, sev: "success" | "error") => void;
}) => {
  const [ruleType, setRuleType] = useState<"item" | "service">("item");

  // item rule state
  const [hosts, setHosts] = useState<Host[]>([]);
  const [selectedHost, setSelectedHost] = useState("");
  const [items, setItems] = useState<ItemDef2[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [itemSearch, setItemSearch] = useState("");
  const [operator, setOperator] = useState(">");
  const [threshold, setThreshold] = useState("");

  // service rule state
  const [monitors, setMonitors] = useState<HealthMonitor[]>([]);
  const [monitorsLoading, setMonitorsLoading] = useState(false);
  const [selectedMonitor, setSelectedMonitor] = useState<HealthMonitor | null>(null);
  const [expectedContains, setExpectedContains] = useState("ok");
  const [monitorSearch, setMonitorSearch] = useState("");

  const [severity, setSeverity] = useState(2);
  const [addSound, setAddSound] = useState("default");
  const [creating, setCreating] = useState(false);
  const [customSounds, setCustomSounds] = useState<CustomSound[]>([]);
  const { previewingKey, handleSoundPreview } = useSoundPreview();

  const soundOptions = useMemo(
    () => [...BUILTIN_SOUND_OPTIONS, ...customSounds.map((s) => ({ key: s.id, label: s.name }))],
    [customSounds],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    listSounds()
      .then(setCustomSounds)
      .catch(() => {});
    setRuleType("item");
    setSelectedHost("");
    setItems([]);
    setSelectedItemIds(new Set());
    setItemSearch("");
    setOperator(">");
    setThreshold("");
    setSelectedMonitor(null);
    setMonitorSearch("");
    setExpectedContains("ok");
    setSeverity(2);
    setAddSound("default");
    api
      .listHosts()
      .then((r) => setHosts(r.hosts))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (ruleType !== "service") {
      return;
    }
    setMonitorsLoading(true);
    api
      .listHealthMonitors()
      .then((r) => setMonitors(r.monitors as HealthMonitor[]))
      .catch(() => setMonitors([]))
      .finally(() => setMonitorsLoading(false));
  }, [ruleType]);

  useEffect(() => {
    if (!selectedHost) {
      setItems([]);
      setSelectedItemIds(new Set());
      return;
    }
    setItemsLoading(true);
    api
      .listItems(selectedHost, true)
      .then((r) => {
        setItems(r.items as ItemDef2[]);
        setSelectedItemIds(new Set());
      })
      .catch(() => setItems([]))
      .finally(() => setItemsLoading(false));
  }, [selectedHost]);

  const toggleItem = (itemid: string) =>
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      next.has(itemid) ? next.delete(itemid) : next.add(itemid);
      return next;
    });

  const filteredItems = items.filter(
    (i) =>
      i.name.toLowerCase().includes(itemSearch.toLowerCase()) ||
      i.key_.toLowerCase().includes(itemSearch.toLowerCase()),
  );

  const filteredMonitors = monitors.filter(
    (m) =>
      m.name.toLowerCase().includes(monitorSearch.toLowerCase()) ||
      m.host.toLowerCase().includes(monitorSearch.toLowerCase()),
  );

  const persistRuleSound = (ruleId: number, soundKey: string) => {
    if (soundKey === "default") {
      return;
    }
    const updated = getRuleSounds();
    updated[ruleId] = soundKey;
    localStorage.setItem("alertRuleSounds", JSON.stringify(updated));
  };

  const persistRuleSounds = (ruleIds: number[], soundKey: string) => {
    if (soundKey === "default") {
      return;
    }
    const updated = getRuleSounds();
    for (const id of ruleIds) {
      updated[id] = soundKey;
    }
    localStorage.setItem("alertRuleSounds", JSON.stringify(updated));
  };

  const addServiceRule = async () => {
    if (!selectedMonitor) {
      return false;
    }
    const result = await api.createAlertRule({
      rule_type: "service",
      item_id: selectedMonitor.itemid,
      item_name: selectedMonitor.name,
      hostname: selectedMonitor.host,
      severity,
      expected_contains: expectedContains,
    });
    persistRuleSound(result.id, addSound);
    return true;
  };

  const addItemRule = async () => {
    if (selectedItemIds.size === 0 || !selectedHost) {
      return false;
    }
    const selectedItems = items.filter((i) => selectedItemIds.has(i.itemid));
    const allText = selectedItems.every((i) => isTextType(i.value_type));
    if (!allText && (!threshold || Number.isNaN(Number.parseFloat(threshold)))) {
      return false;
    }
    const results = await Promise.all(
      selectedItems.map((i) =>
        api.createAlertRule(
          isTextType(i.value_type)
            ? {
                rule_type: "item",
                item_id: i.itemid,
                item_name: i.name,
                hostname: selectedHost,
                operator: operator === "!contains" ? "!contains" : "contains",
                severity,
                expected_contains: expectedContains,
              }
            : {
                rule_type: "item",
                item_id: i.itemid,
                item_name: i.name,
                hostname: selectedHost,
                operator,
                threshold: Number.parseFloat(threshold),
                severity,
              },
        ),
      ),
    );
    persistRuleSounds(
      results.map((r) => r.id),
      addSound,
    );
    return true;
  };

  const handleAdd = async () => {
    setCreating(true);
    try {
      const created = ruleType === "service" ? await addServiceRule() : await addItemRule();
      if (!created) {
        return;
      }
      onCreated();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to create alert rule.", "error");
    } finally {
      setCreating(false);
    }
  };

  const addDisabled = (() => {
    if (creating) {
      return true;
    }
    if (ruleType === "service") {
      return !selectedMonitor;
    }
    if (selectedItemIds.size === 0) {
      return true;
    }
    const selectedItems = items.filter((i) => selectedItemIds.has(i.itemid));
    const allText =
      selectedItems.length > 0 && selectedItems.every((i) => isTextType(i.value_type));
    if (allText) {
      return !expectedContains.trim();
    }
    return !threshold || Number.isNaN(Number.parseFloat(threshold));
  })();

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg gap-0 p-0">
        <DialogHeader className="border-b border-border px-6 py-4">
          <DialogTitle>New alert rule</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4 p-4">
          <div className="flex gap-2">
            {(["item", "service"] as const).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={ruleType === t ? "default" : "outline"}
                onClick={() => setRuleType(t)}
                className="min-w-[120px]"
              >
                {t === "item" ? "Item threshold" : "Service health"}
              </Button>
            ))}
          </div>

          {ruleType === "item" && (
            <ItemRuleTopFields
              hosts={hosts}
              selectedHost={selectedHost}
              onHostChange={setSelectedHost}
              items={items}
              selectedItemIds={selectedItemIds}
              operator={operator}
              onOperatorChange={setOperator}
              expectedContains={expectedContains}
              onExpectedContainsChange={setExpectedContains}
              threshold={threshold}
              onThresholdChange={setThreshold}
              severity={severity}
              onSeverityChange={setSeverity}
            />
          )}

          {ruleType === "service" && (
            <ServiceRuleTopFields
              severity={severity}
              onSeverityChange={setSeverity}
              expectedContains={expectedContains}
              onExpectedContainsChange={setExpectedContains}
            />
          )}

          <SoundRow
            value={addSound}
            onChange={setAddSound}
            soundOptions={soundOptions}
            previewingKey={previewingKey}
            previewKey="add"
            onPreview={handleSoundPreview}
          />
        </div>
        <div className="border-t border-border">
          {ruleType === "item" && (
            <ItemRuleListSection
              selectedHost={selectedHost}
              itemsLoading={itemsLoading}
              filteredItems={filteredItems}
              selectedItemIds={selectedItemIds}
              onClearSelection={() => setSelectedItemIds(new Set())}
              itemSearch={itemSearch}
              onItemSearchChange={setItemSearch}
              onToggleItem={toggleItem}
            />
          )}

          {ruleType === "service" && (
            <ServiceRuleListSection
              monitorsLoading={monitorsLoading}
              filteredMonitors={filteredMonitors}
              selectedMonitor={selectedMonitor}
              monitorSearch={monitorSearch}
              onMonitorSearchChange={setMonitorSearch}
              onSelectMonitor={(monitor) => {
                setSelectedMonitor(monitor);
                setExpectedContains(monitor.expected || "ok");
              }}
            />
          )}
        </div>
        <DialogFooter className="border-t border-border px-6 py-4">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleAdd} disabled={addDisabled}>
            {creating ? "Creating…" : "Create rule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const EditRuleFields = ({
  rule,
  hosts,
  editHost,
  onHostChange,
  editItemId,
  onItemChange,
  editItems,
  editItemsLoading,
  editOperator,
  onOperatorChange,
  editThreshold,
  onThresholdChange,
  editSeverity,
  onSeverityChange,
  editExpectedContains,
  onExpectedContainsChange,
}: {
  rule: AlertRule | null;
  hosts: Host[];
  editHost: string;
  onHostChange: (v: string) => void;
  editItemId: string;
  onItemChange: (itemid: string, name: string) => void;
  editItems: ItemDef2[];
  editItemsLoading: boolean;
  editOperator: string;
  onOperatorChange: (v: string) => void;
  editThreshold: string;
  onThresholdChange: (v: string) => void;
  editSeverity: number;
  onSeverityChange: (v: number) => void;
  editExpectedContains: string;
  onExpectedContainsChange: (v: string) => void;
}) => {
  if (rule?.rule_type === "service") {
    return (
      <>
        <p className="text-sm text-text-muted">
          <strong className="text-text">Service:</strong> {rule.item_name} ({rule.hostname})
        </p>
        <Field
          label="Expected response contains"
          hint="Rule fires when the response body does NOT contain this string"
        >
          <Input
            value={editExpectedContains}
            onChange={(e) => onExpectedContainsChange(e.target.value)}
          />
        </Field>
        <Field label="Severity">
          <SeveritySelect value={editSeverity} onChange={onSeverityChange} />
        </Field>
      </>
    );
  }

  const selItem = editItems.find((i) => i.itemid === editItemId);
  const isText = selItem
    ? isTextType(selItem.value_type)
    : editOperator === "contains" || editOperator === "!contains";

  return (
    <>
      <HostSelect hosts={hosts} value={editHost} onChange={onHostChange} />
      <Field label="Item">
        <Select
          value={editItemId || undefined}
          onValueChange={(v) => {
            const selected = editItems.find((i) => i.itemid === v);
            if (selected) {
              onItemChange(selected.itemid, selected.name);
            }
          }}
          disabled={!editHost || editItemsLoading}
        >
          <SelectTrigger>
            <SelectValue placeholder={editItemsLoading ? "Loading…" : "Select an item…"} />
          </SelectTrigger>
          <SelectContent>
            {editItems.map((i) => (
              <SelectItem key={i.itemid} value={i.itemid}>
                {i.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {isText ? (
        <TextMatchRow
          operator={editOperator}
          onOperatorChange={onOperatorChange}
          expectedContains={editExpectedContains}
          onExpectedContainsChange={onExpectedContainsChange}
          severity={editSeverity}
          onSeverityChange={onSeverityChange}
        />
      ) : (
        <ConditionRow
          operator={editOperator}
          onOperatorChange={onOperatorChange}
          threshold={editThreshold}
          onThresholdChange={onThresholdChange}
          severity={editSeverity}
          onSeverityChange={onSeverityChange}
        />
      )}
    </>
  );
};

export const EditRuleDialog = ({
  rule,
  onClose,
  onSaved,
  showToast,
  soundOptions,
  ruleSounds,
}: {
  rule: AlertRule | null;
  onClose: () => void;
  onSaved: () => void;
  showToast: (msg: string, sev: "success" | "error") => void;
  soundOptions: { key: string; label: string }[];
  ruleSounds: Record<string, string>;
}) => {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [editHost, setEditHost] = useState("");
  const [editItemId, setEditItemId] = useState("");
  const [editItemName, setEditItemName] = useState("");
  const [editItems, setEditItems] = useState<ItemDef2[]>([]);
  const [editItemsLoading, setEditItemsLoading] = useState(false);
  const [editOperator, setEditOperator] = useState(">");
  const [editThreshold, setEditThreshold] = useState("");
  const [editSeverity, setEditSeverity] = useState(2);
  const [editSound, setEditSound] = useState("default");
  const [saving, setSaving] = useState(false);
  const { previewingKey, handleSoundPreview } = useSoundPreview();

  const [editExpectedContains, setEditExpectedContains] = useState("ok");

  useEffect(() => {
    if (!rule) {
      return;
    }
    if (rule.rule_type !== "service") {
      api
        .listHosts()
        .then((r) => setHosts(r.hosts))
        .catch(() => {});
    }
    setEditOperator(rule.operator);
    setEditThreshold(String(rule.threshold));
    setEditSeverity(rule.severity);
    setEditSound(ruleSounds[rule.id] ?? "default");
    setEditHost(rule.hostname);
    setEditItemId(rule.item_id);
    setEditItemName(rule.item_name);
    setEditExpectedContains(rule.expected_contains ?? "ok");
  }, [rule, ruleSounds]);

  useEffect(() => {
    if (!editHost) {
      setEditItems([]);
      return;
    }
    setEditItemsLoading(true);
    api
      .listItems(editHost, true)
      .then((r) => setEditItems(r.items as ItemDef2[]))
      .catch(() => {})
      .finally(() => setEditItemsLoading(false));
  }, [editHost]);

  const setRuleSound = (ruleId: number, soundKey: string) => {
    const sounds = getRuleSounds();
    if (soundKey === "default") {
      delete sounds[ruleId];
    } else {
      sounds[ruleId] = soundKey;
    }
    localStorage.setItem("alertRuleSounds", JSON.stringify(sounds));
  };

  const canSaveEdit = (r: AlertRule) => {
    const isTextOp = editOperator === "contains" || editOperator === "!contains";
    return (
      r.rule_type === "service" ||
      isTextOp ||
      (!!editThreshold && !Number.isNaN(Number.parseFloat(editThreshold)))
    );
  };

  const updateServiceRule = (r: AlertRule) =>
    api.updateAlertRule(r.id, {
      severity: editSeverity,
      expected_contains: editExpectedContains,
    });

  const updateItemRule = (r: AlertRule) => {
    const isTextOp = editOperator === "contains" || editOperator === "!contains";
    return api.updateAlertRule(r.id, {
      operator: editOperator,
      threshold: isTextOp ? 0 : Number.parseFloat(editThreshold),
      severity: editSeverity,
      item_id: editItemId,
      item_name: editItemName,
      hostname: editHost,
      expected_contains: isTextOp ? editExpectedContains : undefined,
    });
  };

  const handleSave = async () => {
    if (!(rule && canSaveEdit(rule))) {
      return;
    }
    setSaving(true);
    try {
      if (rule.rule_type === "service") {
        await updateServiceRule(rule);
      } else {
        await updateItemRule(rule);
      }
      setRuleSound(rule.id, editSound);
      onSaved();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to save alert rule.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={!!rule} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit alert rule</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <EditRuleFields
            rule={rule}
            hosts={hosts}
            editHost={editHost}
            onHostChange={(v) => {
              setEditHost(v);
              setEditItemId("");
              setEditItemName("");
            }}
            editItemId={editItemId}
            onItemChange={(itemid, name) => {
              setEditItemId(itemid);
              setEditItemName(name);
            }}
            editItems={editItems}
            editItemsLoading={editItemsLoading}
            editOperator={editOperator}
            onOperatorChange={setEditOperator}
            editThreshold={editThreshold}
            onThresholdChange={setEditThreshold}
            editSeverity={editSeverity}
            onSeverityChange={setEditSeverity}
            editExpectedContains={editExpectedContains}
            onExpectedContainsChange={setEditExpectedContains}
          />
          <SoundRow
            value={editSound}
            onChange={setEditSound}
            soundOptions={soundOptions}
            previewingKey={previewingKey}
            previewKey="edit"
            onPreview={handleSoundPreview}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={
              saving ||
              (rule?.rule_type !== "service" &&
                editOperator !== "contains" &&
                editOperator !== "!contains" &&
                (!editThreshold || Number.isNaN(Number.parseFloat(editThreshold))))
            }
          >
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
