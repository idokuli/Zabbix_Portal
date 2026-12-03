"use client";
import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";

const HK_FIELDS: Array<{ key: string; label: string; unit?: string }> = [
  { key: "hk_events_mode", label: "Enable internal housekeeping for events" },
  { key: "hk_events_trigger", label: "Trigger events storage period", unit: "days" },
  { key: "hk_events_discovery", label: "Discovery events storage period", unit: "days" },
  { key: "hk_events_autoreg", label: "Autoregistration events", unit: "days" },
  { key: "hk_events_internal", label: "Internal events", unit: "days" },
  { key: "hk_services_mode", label: "Enable internal housekeeping for services" },
  { key: "hk_services", label: "Service data storage period", unit: "days" },
  { key: "hk_audit_mode", label: "Enable internal housekeeping for audit" },
  { key: "hk_audit", label: "Audit log storage period", unit: "days" },
  { key: "hk_sessions_mode", label: "Enable internal housekeeping for user sessions" },
  { key: "hk_sessions", label: "User sessions storage period", unit: "days" },
  { key: "hk_history_mode", label: "Enable internal housekeeping for history" },
  { key: "hk_history_global", label: "Override item history period" },
  { key: "hk_history", label: "Data storage period (history)", unit: "days" },
  { key: "hk_trends_mode", label: "Enable internal housekeeping for trends" },
  { key: "hk_trends_global", label: "Override item trend period" },
  { key: "hk_trends", label: "Data storage period (trends)", unit: "days" },
];

const isToggleKey = (key: string) =>
  key.endsWith("_mode") ||
  key.startsWith("hk_history_global") ||
  key.startsWith("hk_trends_global");

// A Zabbix time period: a number with an optional unit (365d, 24h, 2y). A bare number is seconds.
const PERIOD_RE = /^\d+[smhdwy]?$/;
const UNIT_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
  w: 604_800,
  y: 31_536_000,
};
const periodSeconds = (v: string): number | null => {
  const m = v.trim().match(/^(\d+)([smhdwy]?)$/);
  return m ? Number(m[1]) * (UNIT_SECONDS[m[2] || "s"] ?? 1) : null;
};

type Change = { label: string; from: string; to: string; destructive: boolean };

// What saving would change, and which of those changes make Zabbix delete data at its next
// cleanup: a shorter storage period, or switching a housekeeping/override switch on.
const describeChanges = (
  settings: Record<string, string>,
  edited: Record<string, string>,
): Change[] =>
  HK_FIELDS.filter((f) => f.key in edited && edited[f.key] !== (settings[f.key] ?? "")).map((f) => {
    const from = settings[f.key] ?? "";
    const to = edited[f.key];
    let destructive = false;
    if (isToggleKey(f.key)) {
      destructive = to === "1";
    } else {
      const a = periodSeconds(from);
      const b = periodSeconds(to);
      destructive = a !== null && b !== null && b < a;
    }
    const show = (v: string) => (isToggleKey(f.key) ? (v === "1" ? "On" : "Off") : v || "—");
    return { label: f.label, from: show(from), to: show(to), destructive };
  });

export const HousekeepingTab = ({
  showToast,
}: {
  showToast: (m: string, s: "success" | "error") => void;
}) => {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const tick = useRefreshTick();

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const s = await api.getAdminSettings();
        setSettings(s);
        setEdited({});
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
  }, [load]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const current = (key: string) => edited[key] ?? settings[key] ?? "";
  const changes = describeChanges(settings, edited);
  const invalid = Object.fromEntries(
    HK_FIELDS.filter(
      (f) => !isToggleKey(f.key) && f.key in edited && !PERIOD_RE.test(edited[f.key].trim()),
    ).map((f) => [f.key, true]),
  );
  const hasInvalid = Object.keys(invalid).length > 0;

  const onSave = async () => {
    if (Object.keys(edited).length === 0) {
      return;
    }
    setSaving(true);
    try {
      await api.updateHousekeeping(edited);
      showToast("Settings saved.", "success");
      setConfirmOpen(false);
      setEdited({});
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  const isToggle = isToggleKey;

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Housekeeping"
        description="Configure data retention periods and automatic cleanup settings."
        actions={
          <>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Refresh"
                  onClick={() => void load()}
                  disabled={loading}
                  className="cursor-pointer rounded p-1 text-text-muted hover:text-text disabled:opacity-50"
                >
                  <RefreshCw className="size-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Refresh</TooltipContent>
            </Tooltip>
            <Button
              size="sm"
              className="normal-case"
              onClick={() => setConfirmOpen(true)}
              disabled={saving || changes.length === 0 || hasInvalid}
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Save changes"}
            </Button>
          </>
        }
      />
      {Object.keys(settings).length === 0 && !loading && (
        <div className="rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
          Could not load Zabbix settings. Check that the backend Zabbix user has admin rights.
        </div>
      )}
      <div className="rounded-[var(--radius-lg)] border border-border bg-surface p-4">
        <div className="flex flex-col gap-1.5">
          {HK_FIELDS.map((f) => {
            const val = current(f.key);
            return (
              <div
                key={f.key}
                className="flex items-center justify-between gap-4 border-b border-border py-1.5 last:border-0"
              >
                <p className="flex-1 text-sm text-text">{f.label}</p>
                {isToggle(f.key) ? (
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={val === "1"}
                      onCheckedChange={(v) => setEdited((e) => ({ ...e, [f.key]: v ? "1" : "0" }))}
                    />
                    <span className="text-xs text-text-muted">{val === "1" ? "On" : "Off"}</span>
                  </div>
                ) : (
                  <div className="relative w-[120px]">
                    <Input
                      value={val}
                      onChange={(e) => setEdited((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      aria-invalid={!!invalid[f.key]}
                      title={
                        invalid[f.key]
                          ? "Use a number with an optional unit, e.g. 365d, 24h or 2y"
                          : undefined
                      }
                      className={cn(
                        f.unit ? "pr-11 text-right" : "text-right",
                        invalid[f.key] && "border-danger",
                      )}
                    />
                    {f.unit && (
                      <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-text-faint">
                        {f.unit}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <Dialog open={confirmOpen} onOpenChange={(v) => !v && setConfirmOpen(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Save housekeeping changes?</DialogTitle>
          </DialogHeader>
          <ul className="flex flex-col gap-1 text-sm">
            {changes.map((c) => (
              <li key={c.label} className="flex items-baseline justify-between gap-3">
                <span className="text-text-muted">{c.label}</span>
                <span className={cn("shrink-0 font-mono text-xs", c.destructive && "text-danger")}>
                  {c.from} → {c.to}
                </span>
              </li>
            ))}
          </ul>
          {changes.some((c) => c.destructive) && (
            <p className="rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
              Shortening a storage period, or turning a housekeeping switch on, makes Zabbix delete
              older data at its next cleanup. Deleted history can't be recovered.
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : "Save and apply"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
