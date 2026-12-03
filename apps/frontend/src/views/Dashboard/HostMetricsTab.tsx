"use client";

import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type HostMetrics } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { formatTime } from "../../app/datetime";

const utilColor = (val: number): string => {
  if (val >= 90) {
    return "var(--ov-danger)";
  }
  if (val >= 75) {
    return "var(--ov-warning)";
  }
  return "var(--ov-success)";
};

const worst = (h: HostMetrics) => Math.max(h.cpu_util ?? 0, h.mem_util ?? 0, h.disk_util ?? 0);

const Metric = ({ label, value }: { label: string; value?: number }) => (
  <div>
    <div className="flex items-baseline justify-between">
      <span className="text-xs text-text-muted">{label}</span>
      {value === undefined ? (
        <span className="text-sm text-text-faint">—</span>
      ) : (
        <span className="text-lg font-medium leading-none tabular-nums text-text">
          {value}
          <span className="ml-0.5 text-xs font-normal text-text-muted">%</span>
        </span>
      )}
    </div>
    <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-surface-raised">
      {value !== undefined && (
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${Math.min(value, 100)}%`, backgroundColor: utilColor(value) }}
        />
      )}
    </div>
  </div>
);

// Tiny CPU line over the last hour; hidden until there are enough points to say something.
const Sparkline = ({ values, color }: { values: number[]; color: string }) => {
  if (values.length < 3) {
    return null;
  }
  const w = 100;
  const h = 22;
  const max = Math.max(...values, 1);
  const points = values
    .map(
      (v, i) =>
        `${((i / (values.length - 1)) * w).toFixed(1)},${(h - (v / max) * (h - 2) - 1).toFixed(1)}`,
    )
    .join(" ");
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="mt-1.5 h-[22px] w-full"
      role="img"
      aria-label="CPU over the last hour"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

const HostTile = ({ host, trend }: { host: HostMetrics; trend?: number[] }) => {
  const peak = worst(host);
  return (
    <Link
      href={`/hosts?host=${encodeURIComponent(host.hostname)}`}
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-4 transition-colors hover:border-border-strong hover:bg-surface-raised"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-semibold text-text">{host.hostname}</span>
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: utilColor(peak) }}
          title={peak >= 90 ? "Critical load" : peak >= 75 ? "High load" : "Healthy"}
        />
      </div>
      <div>
        <Metric label="CPU" value={host.cpu_util} />
        {trend && <Sparkline values={trend} color={utilColor(host.cpu_util ?? 0)} />}
      </div>
      <Metric label="Memory" value={host.mem_util} />
      <Metric label="Disk /" value={host.disk_util} />
    </Link>
  );
};

type StatusFilter = "all" | "attention" | "critical";
type SortMode = "busiest" | "name";

const matchesStatus = (h: HostMetrics, status: StatusFilter) =>
  status === "all" || worst(h) >= (status === "critical" ? 90 : 75);

export const HostMetricsTab = () => {
  const tick = useRefreshTick();
  const [hosts, setHosts] = useState<HostMetrics[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");
  const [group, setGroup] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [sort, setSort] = useState<SortMode>("busiest");
  const [groupsByHost, setGroupsByHost] = useState<Record<string, string[]>>({});
  const [cpuTrend, setCpuTrend] = useState<Record<string, number[]>>({});
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const load = useCallback((silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    api
      .getHostsMetrics()
      .then((res) => {
        setHosts(res.hosts);
        setLastUpdated(new Date());
      })
      .catch(() => setHosts([]))
      .finally(() => setLoading(false));
    // Sparklines are decoration: a failure here must not hide the tiles.
    api
      .getHostsCpuTrend()
      .then((res) => setCpuTrend(res.trend))
      .catch(() => setCpuTrend({}));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Host metrics only carry hostnames, so groups come from the host list (also team-scoped).
  useEffect(() => {
    api
      .listHosts()
      .then((res) => {
        const map: Record<string, string[]> = {};
        for (const h of res.hosts) {
          map[h.host] = (h.groups ?? []).map((g) => g.name);
        }
        setGroupsByHost(map);
      })
      .catch(() => setGroupsByHost({}));
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const groupOptions = useMemo(
    () => [...new Set(Object.values(groupsByHost).flat())].sort((a, b) => a.localeCompare(b)),
    [groupsByHost],
  );

  const filtered = hosts
    .filter(
      (h) =>
        h.hostname.toLowerCase().includes(filter.toLowerCase()) &&
        matchesStatus(h, status) &&
        (!group || (groupsByHost[h.hostname] ?? []).includes(group)),
    )
    .sort((a, b) => (sort === "name" ? a.hostname.localeCompare(b.hostname) : worst(b) - worst(a)));

  const filtersActive = !!filter || !!group || status !== "all";
  const clearFilters = () => {
    setFilter("");
    setGroup("");
    setStatus("all");
  };

  return (
    <div>
      <TabHeader
        title="Host Metrics"
        description="Live CPU, memory, and disk for all monitored hosts. Click a host to open it."
        count={loading ? undefined : filtered.length}
      />
      <div className="mb-4 flex items-center gap-3">
        <Input
          placeholder="Filter hosts…"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="flex-1"
        />
        <Select
          value={group || "__all__"}
          onValueChange={(v) => setGroup(v === "__all__" ? "" : v)}
        >
          <SelectTrigger aria-label="Host group" className="w-[170px]">
            <SelectValue placeholder="Host group" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All groups</SelectItem>
            {groupOptions.map((g) => (
              <SelectItem key={g} value={g}>
                {g}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(v) => setStatus(v as StatusFilter)}>
          <SelectTrigger aria-label="Status" className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All hosts</SelectItem>
            <SelectItem value="attention">Needs attention</SelectItem>
            <SelectItem value="critical">Critical only</SelectItem>
          </SelectContent>
        </Select>
        <Select value={sort} onValueChange={(v) => setSort(v as SortMode)}>
          <SelectTrigger aria-label="Sort" className="w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="busiest">Busiest first</SelectItem>
            <SelectItem value="name">Name</SelectItem>
          </SelectContent>
        </Select>
        {lastUpdated && (
          <span className="whitespace-nowrap text-xs text-text-faint">
            Updated {formatTime(lastUpdated)}
          </span>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Refresh now"
              onClick={() => load(false)}
              disabled={loading}
              className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
            >
              <RefreshCw className="size-[18px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Refresh now</TooltipContent>
        </Tooltip>
      </div>

      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
              key={i}
              className="h-[170px] animate-pulse rounded-[var(--radius-lg)] bg-surface-raised"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-text-muted">
          <p>{filtersActive ? "No hosts match the filters" : "No hosts found"}</p>
          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-2 cursor-pointer text-accent hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
          {filtered.map((h) => (
            <HostTile key={h.hostid} host={h} trend={cpuTrend[h.hostname]} />
          ))}
        </div>
      )}
    </div>
  );
};
