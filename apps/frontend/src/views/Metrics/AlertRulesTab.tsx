"use client";
import { BellRing, Pencil, Play, Plus, Square, Trash2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { Toast, type ToastState } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { type AlertEvent, type AlertRule, api, type Host } from "../../app/api";
import { AlertsIntro, AlertsIntroButton, useAlertsIntro } from "../../app/components/AlertsIntro";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { formatDateTime } from "../../app/datetime";
import { type CustomSound, listSounds } from "../../lib/soundLibrary";
import {
  AddRuleDialog,
  BUILTIN_SOUND_OPTIONS,
  EditRuleDialog,
  SEV_LABELS,
  useSoundPreview,
} from "./AlertRuleDialog";
import { getRuleSounds } from "./shared";

const LS_SOUND_PRESET = "alertSoundPreset";
const LS_RULE_SOUNDS = "alertRuleSounds";
const DEFAULT_PRESET = "beep";

const eventAgoLabel = (firedAt: number) => {
  const ago = Math.floor(Date.now() / 1000) - firedAt;
  if (ago < 60) {
    return `${ago}s ago`;
  }
  if (ago < 3600) {
    return `${Math.floor(ago / 60)}m ago`;
  }
  return `${Math.floor(ago / 3600)}h ago`;
};

const SevDot = ({ severity }: { severity: number }) => {
  const sev = SEV_LABELS[severity] ?? { label: "Unknown", color: "#888" };
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: sev.color }} />
      <span className="whitespace-nowrap text-xs font-medium text-text">{sev.label}</span>
    </span>
  );
};

const EventRow = ({ e }: { e: AlertEvent }) => (
  <TableRow>
    <TableCell className="whitespace-nowrap text-text-muted">{eventAgoLabel(e.fired_at)}</TableCell>
    <TableCell className="font-mono text-xs">{e.hostname}</TableCell>
    <TableCell>{e.item_name}</TableCell>
    <TableCell className="font-mono text-xs">
      {e.operator} {e.threshold}
    </TableCell>
    <TableCell className="font-mono text-xs text-danger">{e.actual_value}</TableCell>
    <TableCell>
      <SevDot severity={e.severity} />
    </TableCell>
  </TableRow>
);

const makeStorageHandler =
  (setRuleSoundsState: (v: Record<string, string>) => void, setGlobalPreset: (v: string) => void) =>
  (e: StorageEvent) => {
    if (e.key === LS_RULE_SOUNDS) {
      setRuleSoundsState(getRuleSounds());
    }
    if (e.key === LS_SOUND_PRESET) {
      setGlobalPreset(localStorage.getItem(LS_SOUND_PRESET) ?? DEFAULT_PRESET);
    }
  };

const applyRuleFilters = <T extends { hostname: string; item_name: string }>(
  items: T[],
  {
    search,
    groupFilter,
    hostFilter,
    hostToGroups,
  }: {
    search: string;
    groupFilter: string;
    hostFilter: string;
    hostToGroups: Map<string, string[]>;
  },
): T[] => {
  const q = search.toLowerCase();
  return items.filter((r) => {
    if (groupFilter && !(hostToGroups.get(r.hostname) ?? []).includes(groupFilter)) {
      return false;
    }
    if (hostFilter && r.hostname !== hostFilter) {
      return false;
    }
    if (q && !r.hostname.toLowerCase().includes(q) && !r.item_name.toLowerCase().includes(q)) {
      return false;
    }
    return true;
  });
};

const RuleSoundCell = ({
  ruleId,
  ruleSounds,
  globalPreset,
  soundOptions,
  previewingKey,
  onPreview,
}: {
  ruleId: number;
  ruleSounds: Record<string, string>;
  globalPreset: string;
  soundOptions: { key: string; label: string }[];
  previewingKey: string | null;
  onPreview: (previewKey: string, soundKey: string) => void;
}) => {
  const sk = ruleSounds[ruleId] ?? "default";
  const globalLabel =
    soundOptions.find((s) => s.key === globalPreset)?.label ??
    globalPreset.charAt(0).toUpperCase() + globalPreset.slice(1);
  const label =
    sk === "default"
      ? `Default (${globalLabel})`
      : (soundOptions.find((s) => s.key === sk)?.label ?? sk);
  const canPreview = sk !== "none";
  const isPreviewing = previewingKey === `row-${ruleId}`;
  const tip = isPreviewing ? "Stop preview" : canPreview ? `Preview: ${label}` : label;
  return (
    <div className="flex items-center gap-1">
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <button
              type="button"
              aria-label={tip}
              disabled={!canPreview}
              onClick={() => onPreview(`row-${ruleId}`, sk)}
              className={cn(
                "cursor-pointer rounded p-1 disabled:cursor-default",
                isPreviewing
                  ? "text-accent"
                  : sk === "none"
                    ? "text-text-faint"
                    : "text-text-muted hover:text-text",
              )}
            >
              {isPreviewing ? (
                <Square className="size-[15px]" />
              ) : sk === "none" ? (
                <VolumeX className="size-[15px]" />
              ) : (
                <Play className="size-[15px]" />
              )}
            </button>
          </span>
        </TooltipTrigger>
        <TooltipContent>{tip}</TooltipContent>
      </Tooltip>
      <span className="text-xs text-text-muted">{label}</span>
    </div>
  );
};

const RuleRow = ({
  r,
  ruleSounds,
  globalPreset,
  soundOptions,
  previewingKey,
  onPreview,
  onToggle,
  onEdit,
  onDeleteRequest,
}: {
  r: AlertRule;
  ruleSounds: Record<string, string>;
  globalPreset: string;
  soundOptions: { key: string; label: string }[];
  previewingKey: string | null;
  onPreview: (previewKey: string, soundKey: string) => void;
  onToggle: (id: number) => void;
  onEdit: (r: AlertRule) => void;
  onDeleteRequest: (r: AlertRule) => void;
}) => (
  <TableRow className={r.enabled ? undefined : "opacity-60"}>
    <TableCell>
      <div className="flex items-center gap-2">
        <span className="font-medium">{r.item_name}</span>
        {r.rule_type === "service" && <Badge variant="info">Service</Badge>}
      </div>
      <p className="text-xs text-text-muted">{r.hostname}</p>
    </TableCell>
    <TableCell>
      {r.rule_type === "service" || r.operator === "contains" || r.operator === "!contains" ? (
        <span className="text-text-muted">
          {r.operator === "!contains" ? "not " : ""}contains "{r.expected_contains}"
        </span>
      ) : (
        <span className="font-mono text-xs">
          {r.operator} {r.threshold}
        </span>
      )}
      {r.current_value != null && r.current_value !== "" && (
        <p className="mt-0.5 text-xs text-text-muted">now {r.current_value}</p>
      )}
    </TableCell>
    <TableCell>
      <SevDot severity={r.severity} />
    </TableCell>
    <TableCell>
      {r.is_firing ? <Badge variant="danger">Firing</Badge> : <Badge variant="success">OK</Badge>}
      <p className="mt-0.5 text-xs text-text-muted">
        {r.last_fired ? `Last fired ${formatDateTime(r.last_fired)}` : "Never fired"}
      </p>
    </TableCell>
    <TableCell className="whitespace-nowrap">
      <RuleSoundCell
        ruleId={r.id}
        ruleSounds={ruleSounds}
        globalPreset={globalPreset}
        soundOptions={soundOptions}
        previewingKey={previewingKey}
        onPreview={onPreview}
      />
    </TableCell>
    <TableCell>
      <Switch
        aria-label={`${r.enabled ? "Disable" : "Enable"} rule for ${r.item_name} on ${r.hostname}`}
        checked={r.enabled}
        onCheckedChange={() => onToggle(r.id)}
      />
    </TableCell>
    <TableCell className="whitespace-nowrap px-2">
      <div className="flex gap-0.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Edit rule for ${r.item_name}`}
              onClick={() => onEdit(r)}
              className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
            >
              <Pencil className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Edit rule</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Delete rule for ${r.item_name}`}
              onClick={() => onDeleteRequest(r)}
              className="cursor-pointer rounded p-1 text-text-muted hover:text-danger"
            >
              <Trash2 className="size-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Delete rule</TooltipContent>
        </Tooltip>
      </div>
    </TableCell>
  </TableRow>
);

const RulesTable = ({
  loading,
  rules,
  filteredRules,
  ruleSounds,
  globalPreset,
  soundOptions,
  previewingKey,
  onPreview,
  onToggle,
  onEdit,
  onDeleteRequest,
  onAddClick,
}: {
  loading: boolean;
  rules: AlertRule[];
  filteredRules: AlertRule[];
  ruleSounds: Record<string, string>;
  globalPreset: string;
  soundOptions: { key: string; label: string }[];
  previewingKey: string | null;
  onPreview: (previewKey: string, soundKey: string) => void;
  onToggle: (id: number) => void;
  onEdit: (r: AlertRule) => void;
  onDeleteRequest: (r: AlertRule) => void;
  onAddClick: () => void;
}) => {
  if (loading) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length anonymous skeleton placeholders, never reordered
          <div key={i} className="h-12 animate-pulse rounded bg-surface-raised" />
        ))}
      </div>
    );
  }
  if (rules.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-border-strong py-14">
        <BellRing className="size-10 text-text-faint" />
        <p className="text-sm text-text-muted">No alert rules yet</p>
        <Button size="sm" onClick={onAddClick}>
          <Plus className="size-4" />
          Add your first rule
        </Button>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead className="w-[130px]">Condition</TableHead>
            <TableHead className="w-[110px]">Severity</TableHead>
            <TableHead className="w-[150px]">Status</TableHead>
            <TableHead className="w-[150px]">Sound</TableHead>
            <TableHead className="w-[70px]">Active</TableHead>
            <TableHead className="w-[80px]">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filteredRules.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={7} className="py-8 text-center text-text-muted">
                No rules match the current filters
              </TableCell>
            </TableRow>
          ) : (
            filteredRules.map((r) => (
              <RuleRow
                key={r.id}
                r={r}
                ruleSounds={ruleSounds}
                globalPreset={globalPreset}
                soundOptions={soundOptions}
                previewingKey={previewingKey}
                onPreview={onPreview}
                onToggle={onToggle}
                onEdit={onEdit}
                onDeleteRequest={onDeleteRequest}
              />
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
};

const RecentFiringsSection = ({
  eventsLoading,
  events,
  filteredEvents,
}: {
  eventsLoading: boolean;
  events: AlertEvent[];
  filteredEvents: AlertEvent[];
}) => (
  <div className="mt-8 border-t border-border pt-6">
    <div className="mb-3 flex items-center gap-2">
      <h3 className="text-sm font-semibold text-text">Recent firings</h3>
      {!eventsLoading && events.length > 0 && (
        <Badge variant="neutral">
          {filteredEvents.length}
          {filteredEvents.length !== events.length ? ` / ${events.length}` : ""}
        </Badge>
      )}
    </div>
    {eventsLoading ? (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }).map((_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: skeleton placeholders
          <div key={i} className="h-10 animate-pulse rounded bg-surface-raised" />
        ))}
      </div>
    ) : events.length === 0 ? (
      <div className="flex items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-border-strong py-8">
        <p className="text-sm text-text-muted">
          No alert firings yet — events will appear here when rules trigger
        </p>
      </div>
    ) : (
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Time</TableHead>
              <TableHead>Host</TableHead>
              <TableHead>Item</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Actual</TableHead>
              <TableHead>Severity</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredEvents.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-8 text-center text-text-muted">
                  No firings match the current filters
                </TableCell>
              </TableRow>
            ) : (
              filteredEvents.map((e) => <EventRow key={e.id} e={e} />)
            )}
          </TableBody>
        </Table>
      </div>
    )}
  </div>
);

export const AlertRulesTab = () => {
  const intro = useAlertsIntro();
  const tick = useRefreshTick();
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [editRule, setEditRule] = useState<AlertRule | null>(null);
  const [ruleSounds, setRuleSoundsState] = useState<Record<string, string>>(getRuleSounds);
  const [confirmDeleteRule, setConfirmDeleteRule] = useState<AlertRule | null>(null);
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "error" });
  const showToast = (message: string, sev: "success" | "error") =>
    setToast({ open: true, message, severity: sev });

  const [customSounds, setCustomSounds] = useState<CustomSound[]>([]);
  useEffect(() => {
    listSounds()
      .then(setCustomSounds)
      .catch(() => {});
  }, []);

  const [globalPreset, setGlobalPreset] = useState(
    () => localStorage.getItem(LS_SOUND_PRESET) ?? DEFAULT_PRESET,
  );
  useEffect(() => {
    const onPresetChange = () =>
      setGlobalPreset(localStorage.getItem(LS_SOUND_PRESET) ?? DEFAULT_PRESET);
    window.addEventListener(`${LS_SOUND_PRESET}Changed`, onPresetChange);
    return () => window.removeEventListener(`${LS_SOUND_PRESET}Changed`, onPresetChange);
  }, []);
  useEffect(() => {
    const onStorage = makeStorageHandler(setRuleSoundsState, setGlobalPreset);
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const soundOptions = useMemo(
    () => [...BUILTIN_SOUND_OPTIONS, ...customSounds.map((s) => ({ key: s.id, label: s.name }))],
    [customSounds],
  );

  const { previewingKey, handleSoundPreview } = useSoundPreview();

  // ── Filters ──────────────────────────────────────────────────────────────
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [hostFilter, setHostFilter] = useState("");
  const [hosts, setHosts] = useState<Host[]>([]);

  useEffect(() => {
    api
      .listHosts()
      .then((r) => setHosts(r.hosts))
      .catch(() => {});
  }, []);

  const loadRules = useCallback(() => {
    setLoading(true);
    api
      .listAlertRules()
      .then((r) => setRules(r.rules))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadRules();
  }, [loadRules]);

  const handleDelete = async (id: number) => {
    try {
      await api.deleteAlertRule(id);
      const updated = getRuleSounds();
      delete updated[id];
      localStorage.setItem(LS_RULE_SOUNDS, JSON.stringify(updated));
      setRuleSoundsState({ ...updated });
      loadRules();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to delete alert rule.", "error");
    }
  };

  const handleToggle = async (id: number) => {
    try {
      await api.toggleAlertRule(id);
      loadRules();
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Failed to toggle alert rule.", "error");
    }
  };

  // ── Derived filter options ───────────────────────────────────────────────
  const ruleHostnames = useMemo(() => [...new Set(rules.map((r) => r.hostname))].sort(), [rules]);

  const hostToGroups = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const h of hosts) {
      map.set(
        h.host,
        (h.groups ?? []).map((g) => g.name),
      );
    }
    return map;
  }, [hosts]);

  const availableGroups = useMemo(() => {
    const groups = new Set<string>();
    for (const hostname of ruleHostnames) {
      for (const g of hostToGroups.get(hostname) ?? []) {
        groups.add(g);
      }
    }
    return [...groups].sort();
  }, [ruleHostnames, hostToGroups]);

  const visibleHosts = useMemo(
    () =>
      groupFilter
        ? ruleHostnames.filter((h) => (hostToGroups.get(h) ?? []).includes(groupFilter))
        : ruleHostnames,
    [groupFilter, ruleHostnames, hostToGroups],
  );

  const applyFilters = <T extends { hostname: string; item_name: string }>(items: T[]): T[] =>
    applyRuleFilters(items, { search, groupFilter, hostFilter, hostToGroups });

  // ── Fired events feed ────────────────────────────────────────────────────
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  const loadEvents = useCallback(async () => {
    try {
      const res = await api.getAlertEvents(50);
      setEvents(res.events);
    } catch {
      // silently ignore — rules table is the primary content
    } finally {
      setEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void loadEvents();
    }
  }, [tick]);

  const filteredRules = applyFilters(rules);
  const filteredEvents = applyFilters(events);

  return (
    <div>
      <TabHeader
        title="Alert Rules"
        description="Define custom threshold rules that trigger notifications based on item values."
        count={loading ? undefined : filteredRules.length}
        actions={
          <>
            {intro.hidden && <AlertsIntroButton onClick={intro.show} />}
            <Button size="sm" onClick={() => setAddOpen(true)}>
              <Plus className="size-4" />
              Add rule
            </Button>
          </>
        }
      />
      {!intro.hidden && <AlertsIntro current="rules" onDismiss={intro.hide} />}
      <div className="mb-4 flex items-center gap-3">
        <Input
          placeholder="Search host or item…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Select
          value={groupFilter || "__all__"}
          onValueChange={(v) => {
            setGroupFilter(v === "__all__" ? "" : v);
            setHostFilter("");
          }}
        >
          <SelectTrigger aria-label="Host group" className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All groups</SelectItem>
            {availableGroups.map((g) => (
              <SelectItem key={g} value={g}>
                {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={hostFilter || "__all__"}
          onValueChange={(v) => setHostFilter(v === "__all__" ? "" : v)}
        >
          <SelectTrigger aria-label="Host" className="w-[170px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All hosts</SelectItem>
            {visibleHosts.map((h) => (
              <SelectItem key={h} value={h}>
                {h}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <RulesTable
        loading={loading}
        rules={rules}
        filteredRules={filteredRules}
        ruleSounds={ruleSounds}
        globalPreset={globalPreset}
        soundOptions={soundOptions}
        previewingKey={previewingKey}
        onPreview={handleSoundPreview}
        onToggle={handleToggle}
        onEdit={setEditRule}
        onDeleteRequest={setConfirmDeleteRule}
        onAddClick={() => setAddOpen(true)}
      />

      <AddRuleDialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setRuleSoundsState(getRuleSounds());
          loadRules();
        }}
        showToast={showToast}
      />

      <EditRuleDialog
        rule={editRule}
        onClose={() => setEditRule(null)}
        onSaved={() => {
          setRuleSoundsState(getRuleSounds());
          loadRules();
        }}
        showToast={showToast}
        soundOptions={soundOptions}
        ruleSounds={ruleSounds}
      />

      <ConfirmDelete
        open={confirmDeleteRule !== null}
        name={confirmDeleteRule?.item_name ?? ""}
        description={
          <>
            Permanently delete alert rule for <strong>{confirmDeleteRule?.item_name}</strong> on{" "}
            <strong>{confirmDeleteRule?.hostname}</strong>? This cannot be undone.
          </>
        }
        onConfirm={async () => {
          if (confirmDeleteRule === null) {
            return;
          }
          await handleDelete(confirmDeleteRule.id);
          setConfirmDeleteRule(null);
        }}
        onClose={() => setConfirmDeleteRule(null)}
      />

      <RecentFiringsSection
        eventsLoading={eventsLoading}
        events={events}
        filteredEvents={filteredEvents}
      />

      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};
