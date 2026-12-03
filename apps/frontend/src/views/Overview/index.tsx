"use client";
import {
  CheckCircle2,
  Clock,
  Database,
  Download,
  ExternalLink,
  LayoutDashboard,
  Router,
  Server,
  SlidersHorizontal,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type AlertEvent, api, type Problem, type Team } from "../../app/api";
import { EmptyState } from "../../app/components/EmptyState";
import { useCan } from "../../app/context/AuthContext";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { useSync } from "../../app/context/SyncContext";
import { formatDateTime } from "../../app/datetime";
import { SEVERITIES, severityOf } from "../../app/severity";
import { AlertEventRow } from "./AlertEventRow";
import { StatusRow } from "./StatusRow";

type Stats = {
  totalHosts: number;
  onlineHosts: number;
  totalTeams: number;
  totalUsers: number;
  assignedServers: number;
};

type Health = { ok: boolean; zabbix: boolean } | null;

const fmtAge = (seconds: number): string => {
  if (seconds < 3600) {
    return `${Math.max(1, Math.floor(seconds / 60))}m`;
  }
  if (seconds < 86400) {
    return `${Math.floor(seconds / 3600)}h`;
  }
  return `${Math.floor(seconds / 86400)}d`;
};

// ── Severity band — NOC-style counters, worst first ───────────────────

const SeverityBand = ({ problems, loading }: { problems: Problem[]; loading: boolean }) => (
  <div className="mb-4 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
    {[...SEVERITIES].reverse().map((sev) => {
      const count = problems.filter((p) => p.severity === sev.value).length;
      const lit = !loading && count > 0;
      return (
        <Link
          key={sev.value}
          href="/problems"
          className="min-w-0 rounded-[var(--radius-lg)] border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-raised"
        >
          <p
            className={cn(
              "text-xl font-semibold leading-tight tabular-nums",
              lit ? "text-text" : "text-text-faint",
            )}
          >
            {loading ? "–" : count}
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-text-muted">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: lit ? sev.color : "var(--ov-border-strong)" }}
            />
            {sev.label}
          </p>
        </Link>
      );
    })}
  </div>
);

// ── Estate ticker — one mono readout line instead of stat cards ───────

const TickerItem = ({
  label,
  value,
  href,
  tone,
}: {
  label: string;
  value: string;
  href: string;
  tone?: string;
}) => (
  <Link
    href={href}
    className="flex items-baseline gap-1.5 whitespace-nowrap px-3.5 py-2.5 hover:bg-surface-raised"
  >
    <span className="text-xs font-semibold text-text-muted">{label}</span>
    <span className={cn("font-mono text-[0.8125rem] font-semibold", tone ?? "text-text")}>
      {value}
    </span>
  </Link>
);

const tickerItems = (
  stats: Stats | null,
  offlineCount: number,
  alertEvents: AlertEvent[],
  health: Health,
): Array<{ label: string; value: string; href: string; tone?: string }> => [
  { label: "Hosts", value: String(stats?.totalHosts ?? 0), href: "/hosts" },
  {
    label: "Offline",
    value: String(offlineCount),
    href: "/hosts",
    tone: offlineCount > 0 ? "text-warning" : undefined,
  },
  {
    label: "Alert events",
    value: String(alertEvents.length),
    href: "/alerts/rules",
    tone: alertEvents.length > 0 ? "text-warning" : undefined,
  },
  { label: "Teams", value: String(stats?.totalTeams ?? 0), href: "/teams" },
  { label: "Members", value: String(stats?.totalUsers ?? 0), href: "/teams" },
  {
    label: "API",
    value: health?.ok ? "UP" : "DOWN",
    href: "/",
    tone: health?.ok ? "text-success" : "text-danger",
  },
  {
    label: "Zabbix",
    value: health?.zabbix ? "UP" : "DOWN",
    href: "/",
    tone: health?.zabbix ? "text-success" : "text-danger",
  },
];

const EstateTicker = ({
  stats,
  offlineCount,
  alertEvents,
  health,
  loading,
}: {
  stats: Stats | null;
  offlineCount: number;
  alertEvents: AlertEvent[];
  health: Health;
  loading: boolean;
}) => (
  <div className="mb-4 flex flex-wrap items-center overflow-hidden rounded-[var(--radius-lg)] border border-border [&>a:not(:first-child)]:border-l [&>a:not(:first-child)]:border-border">
    {loading ? (
      <div className="mx-3.5 my-2 h-4 max-w-[420px] flex-1 animate-pulse rounded bg-surface-raised" />
    ) : (
      tickerItems(stats, offlineCount, alertEvents, health).map((item) => (
        <TickerItem key={item.label} {...item} />
      ))
    )}
  </div>
);

// ── Problem feed (master) ─────────────────────────────────────────────

const FeedRow = ({
  problem,
  selected,
  onSelect,
}: {
  problem: Problem;
  selected: boolean;
  onSelect: () => void;
}) => {
  const sev = severityOf(problem.severity);
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer items-center gap-3 rounded-[var(--radius-md)] border border-border bg-surface px-4 py-2.5 text-left transition-colors hover:bg-surface-raised",
        selected && "border-border-strong bg-surface-raised",
      )}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: sev.color }} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text">{problem.name}</p>
        <p className="truncate font-mono text-[0.6875rem] tabular-nums text-text-muted">
          {problem.hostname} · {fmtAge(problem.age_seconds)}
          {problem.acknowledged ? " · ack" : ""}
        </p>
      </div>
      <span
        className="min-w-16 shrink-0 whitespace-nowrap text-right text-xs font-bold"
        style={{ color: sev.color }}
      >
        {sev.label}
      </span>
    </button>
  );
};

// ── Inspector (detail) ────────────────────────────────────────────────

const InspectorField = ({
  icon,
  label,
  children,
}: {
  icon?: ReactNode;
  label: string;
  children: ReactNode;
}) => (
  <div className={cn("flex items-start", icon && "gap-2")}>
    {icon && <span className="mt-0.5 flex text-text-faint [&_svg]:size-[15px]">{icon}</span>}
    <div>
      <p className="mb-0.5 text-xs font-semibold text-text-muted">{label}</p>
      {children}
    </div>
  </div>
);

const ProblemInspector = ({ problem }: { problem: Problem }) => {
  const sev = severityOf(problem.severity);
  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <span className="size-[9px] rounded-full" style={{ backgroundColor: sev.color }} />
        <span className="text-xs font-bold" style={{ color: sev.color }}>
          {sev.label.toUpperCase()}
        </span>
        {problem.acknowledged && <Badge variant="success">acknowledged</Badge>}
      </div>

      <p className="text-sm font-semibold leading-relaxed text-text">{problem.name}</p>

      <div className="flex flex-col gap-3 border border-border bg-surface-raised/60 px-3.5 py-3">
        <InspectorField icon={<Server />} label="Host">
          <p className="font-mono text-sm text-text">{problem.hostname}</p>
        </InspectorField>

        <InspectorField icon={<Clock />} label="Started">
          <p className="font-mono text-sm tabular-nums text-text">
            {formatDateTime(problem.clock)} · {fmtAge(problem.age_seconds)} ago
          </p>
        </InspectorField>

        {problem.groups.length > 0 && (
          <InspectorField label="Host groups">
            <div className="mt-1 flex flex-wrap gap-1">
              {problem.groups.map((g) => (
                <Badge key={g} variant="neutral">
                  {g}
                </Badge>
              ))}
            </div>
          </InspectorField>
        )}

        {problem.acknowledged && problem.ack_user && (
          <InspectorField icon={<CheckCircle2 />} label="Acknowledged by">
            <p className="text-sm font-semibold text-success">
              {problem.ack_user}
              {problem.ack_note && (
                <span className="ml-1.5 text-xs font-normal text-text-muted">
                  — {problem.ack_note}
                </span>
              )}
            </p>
          </InspectorField>
        )}
      </div>

      <Button variant="outline" size="sm" asChild className="w-fit normal-case">
        <Link href={`/problems?host=${encodeURIComponent(problem.hostname)}`}>
          <ExternalLink className="size-3.5" />
          Open in problems
        </Link>
      </Button>
    </div>
  );
};

const InspectorHome = ({
  health,
  alertEvents,
  isAdmin,
  loading,
}: {
  health: Health;
  alertEvents: AlertEvent[];
  isAdmin: boolean;
  loading: boolean;
}) => {
  const actions: Array<{ icon: ReactNode; label: string; href: string; external?: boolean }> = [
    { icon: <Database className="size-4" />, label: "Manage hosts", href: "/hosts" },
    { icon: <LayoutDashboard className="size-4" />, label: "Dashboard", href: "/dashboard" },
    { icon: <SlidersHorizontal className="size-4" />, label: "Items & triggers", href: "/items" },
    { icon: <Router className="size-4" />, label: "Live metrics", href: "/problems" },
    ...(isAdmin
      ? [{ icon: <UsersRound className="size-4" />, label: "Manage teams", href: "/teams" }]
      : []),
    {
      icon: <Download className="size-4" />,
      label: "Export inventory",
      href: "/api/hosts/download",
      external: true,
    },
  ];

  return (
    <>
      <SectionLabel>System status</SectionLabel>
      <div className="flex flex-col gap-3 px-4 py-3">
        <StatusRow label="Backend API" ok={health?.ok ?? false} loading={loading} />
        <StatusRow label="Zabbix" ok={health?.zabbix ?? false} loading={loading} />
        <StatusRow label="Database" ok={health?.ok ?? false} loading={loading} />
      </div>

      <SectionLabel>Recent alerts</SectionLabel>
      <div className="px-4 py-2">
        {alertEvents.length === 0 ? (
          <p className="text-xs text-text-faint">Custom rules have not fired recently.</p>
        ) : (
          alertEvents.slice(0, 4).map((e) => <AlertEventRow key={e.id} event={e} />)
        )}
      </div>

      <SectionLabel>Quick actions</SectionLabel>
      <div className="py-1">
        {actions.map((a) => {
          const Wrapper = a.external ? "a" : Link;
          return (
            <Wrapper
              key={a.label}
              href={a.href}
              className="flex items-center gap-2.5 px-4 py-1.5 text-sm text-text hover:bg-surface-raised"
            >
              <span className="text-text-muted">{a.icon}</span>
              {a.label}
            </Wrapper>
          );
        })}
      </div>
    </>
  );
};

const SectionLabel = ({ children }: { children: ReactNode }) => (
  <p className="border-b border-border px-4 pb-2 pt-4 text-xs font-semibold text-text-muted">
    {children}
  </p>
);

// ── Page ──────────────────────────────────────────────────────────────

export const Overview = () => {
  const tick = useRefreshTick();
  const can = useCan();
  const { lastSync } = useSync();

  const [stats, setStats] = useState<Stats | null>(null);
  const [health, setHealth] = useState<Health>(null);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [alertEvents, setAlertEvents] = useState<AlertEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [hostsRes, teamsRes, healthRes, problemsRes, eventsRes] = await Promise.all([
        api.listHosts(),
        api.getTeamsOverview(),
        api.health(),
        api.getProblems(),
        api.getAlertEvents(10),
      ]);

      const online = hostsRes.hosts.filter((h) => h.status === "0").length;
      const teams: Team[] = teamsRes.teams;
      const users = teams.reduce((sum, t) => sum + t.users.length, 0);
      const assigned = new Set(teams.flatMap((t) => t.hosts)).size;

      setStats({
        totalHosts: hostsRes.count,
        onlineHosts: online,
        totalTeams: teams.length,
        totalUsers: users,
        assignedServers: assigned,
      });
      setHealth({ ok: healthRes.status === "online", zabbix: !!healthRes.zabbix_connected });
      setProblems(problemsRes.problems ?? []);
      setAlertEvents((eventsRes.events ?? []).slice(0, 6));
    } catch {
      /* individual sections stay in loading / empty state */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(lastSync > 0);
  }, [load, lastSync]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const offlineCount = stats ? stats.totalHosts - stats.onlineHosts : 0;
  const isAdmin = can("teams.manage");

  const sorted = [...problems].sort((a, b) => b.severity - a.severity || b.clock - a.clock);
  const selected = sorted.find((p) => p.eventid === selectedId) ?? null;

  return (
    <div>
      <SeverityBand problems={problems} loading={loading} />
      <EstateTicker
        stats={stats}
        offlineCount={offlineCount}
        alertEvents={alertEvents}
        health={health}
        loading={loading}
      />

      {/* Operations workspace: problem feed (master) · inspector (detail) */}
      <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-h-[420px] flex-col">
          <p className="mb-2.5 text-xs font-semibold text-text-muted">
            Problem feed{!loading && problems.length > 0 ? ` — ${problems.length}` : ""}
          </p>
          {loading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }).map((_, n) => (
                <div
                  // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length skeletons
                  key={n}
                  className="h-11 animate-pulse rounded-[var(--radius-md)] bg-surface-raised"
                />
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-[var(--radius-lg)] border border-border bg-surface">
              <EmptyState
                icon={<CheckCircle2 className="size-[22px]" />}
                title="No active problems"
                description="All monitored hosts are healthy"
              />
            </div>
          ) : (
            <div className="flex max-h-[520px] flex-1 flex-col gap-2 overflow-y-auto">
              {sorted.map((p) => (
                <FeedRow
                  key={p.eventid}
                  problem={p}
                  selected={p.eventid === selectedId}
                  onSelect={() => setSelectedId((cur) => (cur === p.eventid ? null : p.eventid))}
                />
              ))}
            </div>
          )}
        </div>

        <div className="min-w-0 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
          {selected ? (
            <>
              <SectionLabel>Inspector</SectionLabel>
              <ProblemInspector problem={selected} />
            </>
          ) : (
            <InspectorHome
              health={health}
              alertEvents={alertEvents}
              isAdmin={isAdmin}
              loading={loading}
            />
          )}
        </div>
      </div>
    </div>
  );
};
