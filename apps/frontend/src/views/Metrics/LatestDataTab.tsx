"use client";

import { Loader2, RefreshCw, Search, WifiOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type Host } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { formatDateTime, formatTime } from "../../app/datetime";
import { parseDelaySecs } from "../Items/shared";

// ── Latest Data tab ───────────────────────────────────────────────────

type LatestItem = {
  itemid: string;
  name: string;
  key_: string;
  value_type: string;
  delay: string;
  status: string;
  hostname: string;
  tags: Array<{ tag: string; value: string }>;
  lastvalue: string;
  lastclock: number | null;
  templateid: string;
};

const VALUE_TYPE_LABELS: Record<string, string> = {
  "0": "Float",
  "1": "String",
  "2": "Log",
  "3": "Integer",
  "4": "Text",
};

const isLatestItemStale = (item: LatestItem): boolean => {
  const delaySecs = parseDelaySecs(item.delay);
  if (delaySecs === 0) {
    return false;
  }
  if (!item.lastclock) {
    return true;
  }
  return Math.floor(Date.now() / 1000) - item.lastclock > delaySecs * 3;
};

const formatLastCheck = (clock: number | null): string => {
  if (!clock) {
    return "—";
  }
  const diff = Math.floor(Date.now() / 1000) - clock;
  if (diff < 60) {
    return `${diff}s ago`;
  }
  if (diff < 3600) {
    return `${Math.floor(diff / 60)}m ago`;
  }
  if (diff < 86400) {
    return `${Math.floor(diff / 3600)}h ago`;
  }
  return `${Math.floor(diff / 86400)}d ago`;
};

const LastValueCell = ({
  item,
  hasValue,
  isStale,
}: {
  item: LatestItem;
  hasValue: boolean;
  isStale: boolean;
}) => (
  <TableCell className="max-w-[260px]">
    <Tooltip>
      <TooltipTrigger asChild>
        <p
          className={cn(
            "max-w-[240px] truncate font-mono text-[0.8125rem]",
            !isStale && hasValue ? "text-text" : "text-text-faint",
          )}
        >
          {isStale ? "—" : item.lastvalue || "—"}
        </p>
      </TooltipTrigger>
      <TooltipContent>
        {hasValue && !isStale
          ? item.lastvalue
          : isStale
            ? "Value is stale — host may be unreachable"
            : "No data collected yet"}
      </TooltipContent>
    </Tooltip>
  </TableCell>
);

const ItemStatusCell = ({ isStale, isEnabled }: { isStale: boolean; isEnabled: boolean }) => (
  <TableCell>
    {isStale ? (
      <Badge variant="danger">No data</Badge>
    ) : (
      <Badge variant={isEnabled ? "success" : "neutral"}>
        {isEnabled ? "Enabled" : "Disabled"}
      </Badge>
    )}
  </TableCell>
);

const LatestItemRow = ({ item }: { item: LatestItem }) => {
  const isEnabled = item.status === "0";
  const hasValue = !!item.lastvalue;
  const isStale = isLatestItemStale(item);
  return (
    <TableRow className={isEnabled ? undefined : "opacity-60"}>
      <TableCell>
        <div className="flex items-center gap-2">
          <span className="font-medium">{item.name}</span>
          {item.templateid === "0" && <Badge variant="accent">custom</Badge>}
        </div>
      </TableCell>
      <TableCell className="max-w-[220px]">
        <Tooltip>
          <TooltipTrigger asChild>
            <p className="truncate font-mono text-xs text-text-muted">{item.key_}</p>
          </TooltipTrigger>
          <TooltipContent>{item.key_}</TooltipContent>
        </Tooltip>
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs text-text-muted">
        {VALUE_TYPE_LABELS[item.value_type] ?? item.value_type}
      </TableCell>
      <TableCell className="whitespace-nowrap text-xs text-text-muted">
        {item.delay || "—"}
      </TableCell>
      <LastValueCell item={item} hasValue={hasValue} isStale={isStale} />
      <TableCell className="whitespace-nowrap">
        <Tooltip>
          <TooltipTrigger asChild>
            <span className={cn("text-xs", isStale ? "text-warning" : "text-text-muted")}>
              {formatLastCheck(item.lastclock)}
            </span>
          </TooltipTrigger>
          <TooltipContent>{formatDateTime(item.lastclock, "Never collected")}</TooltipContent>
        </Tooltip>
      </TableCell>
      <ItemStatusCell isStale={isStale} isEnabled={isEnabled} />
      <TableCell>
        <div className="flex flex-wrap gap-1">
          {(item.tags ?? []).map((t: { tag: string; value: string }) => (
            <Badge key={`${t.tag}:${t.value}`} variant="neutral">
              {t.value ? `${t.tag}: ${t.value}` : t.tag}
            </Badge>
          ))}
        </div>
      </TableCell>
    </TableRow>
  );
};

const LatestDataSkeletonRows = () => (
  <>
    {Array.from({ length: 8 }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
      <TableRow key={i} className="hover:bg-transparent">
        {Array.from({ length: 8 }).map((__, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
          <TableCell key={j}>
            <div className="h-4 animate-pulse rounded bg-surface-raised" />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

const SummaryChips = ({
  items,
  filtered,
  enabledCount,
}: {
  items: LatestItem[];
  filtered: LatestItem[];
  enabledCount: number;
}) => (
  <div className="flex flex-wrap gap-2">
    <Badge variant="neutral">{items.length} total items</Badge>
    <Badge variant="success">{enabledCount} enabled</Badge>
    {items.length - enabledCount > 0 && (
      <Badge variant="neutral">{items.length - enabledCount} disabled</Badge>
    )}
    {filtered.length !== items.length && <Badge variant="accent">{filtered.length} shown</Badge>}
  </div>
);

const HostUnreachableBanner = ({ host }: { host: Host | undefined }) => {
  // biome-ignore lint/style/useExplicitLengthCheck: `=== 0` breaks TS's narrowing of host/host.interfaces below
  if (!host?.interfaces?.length) {
    return null;
  }
  const primary = host.interfaces.find((i) => i.type === "1") ?? host.interfaces[0];
  if (primary?.available !== "2") {
    return null;
  }
  return (
    <div className="flex items-start gap-2 rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
      <WifiOff className="mt-0.5 size-4 shrink-0" />
      <span>
        <strong>Host agent unreachable.</strong> Zabbix cannot collect data from this host. Items
        showing a <strong>No data</strong> badge have not reported within their expected polling
        interval — values below are stale.
      </span>
    </div>
  );
};

const matchesLatestItemFilters = (
  item: LatestItem,
  search: string,
  statusFilter: "all" | "enabled" | "disabled",
): boolean => {
  const q = search.toLowerCase();
  const matchSearch =
    !q ||
    item.name.toLowerCase().includes(q) ||
    item.key_.toLowerCase().includes(q) ||
    item.lastvalue.toLowerCase().includes(q);
  const matchStatus =
    statusFilter === "all" ||
    (statusFilter === "enabled" ? item.status === "0" : item.status !== "0");
  return matchSearch && matchStatus;
};

type StatusFilterValue = "all" | "enabled" | "disabled";

const LatestDataControls = ({
  search,
  setSearch,
  hosts,
  selectedHost,
  setSelectedHost,
  hostsLoading,
  statusFilter,
  setStatusFilter,
  autoRefresh,
  setAutoRefresh,
  loading,
  onRefresh,
  lastRefreshed,
}: {
  search: string;
  setSearch: (v: string) => void;
  hosts: Host[];
  selectedHost: string;
  setSelectedHost: (v: string) => void;
  hostsLoading: boolean;
  statusFilter: StatusFilterValue;
  setStatusFilter: (v: StatusFilterValue) => void;
  autoRefresh: boolean;
  setAutoRefresh: (fn: (v: boolean) => boolean) => void;
  loading: boolean;
  onRefresh: () => void;
  lastRefreshed: Date | null;
}) => (
  <div className="flex flex-wrap items-center gap-3">
    <div className="relative min-w-[220px] flex-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
      <Input
        placeholder="Search name, key, or value…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="pl-8"
      />
    </div>

    <Select
      value={selectedHost || undefined}
      onValueChange={setSelectedHost}
      disabled={hostsLoading}
    >
      <SelectTrigger aria-label="Host" className="w-[240px]">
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

    <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilterValue)}>
      <SelectTrigger aria-label="Status" className="w-[140px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All items</SelectItem>
        <SelectItem value="enabled">Enabled</SelectItem>
        <SelectItem value="disabled">Disabled</SelectItem>
      </SelectContent>
    </Select>

    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Toggle auto-refresh"
          aria-pressed={autoRefresh}
          onClick={() => setAutoRefresh((v) => !v)}
          className={cn(
            "cursor-pointer rounded p-1.5",
            autoRefresh ? "bg-accent-soft text-accent" : "text-text-muted hover:text-text",
          )}
        >
          <RefreshCw className="size-[18px]" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{autoRefresh ? "Auto-refresh on (10s)" : "Auto-refresh off"}</TooltipContent>
    </Tooltip>

    <Button variant="outline" size="sm" onClick={onRefresh} disabled={loading || !selectedHost}>
      {loading ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
      Refresh
    </Button>

    {lastRefreshed && (
      <span className="whitespace-nowrap text-xs text-text-muted">
        Updated {formatTime(lastRefreshed)}
      </span>
    )}
  </div>
);

export const LatestDataTab = () => {
  const tick = useRefreshTick();
  const [hosts, setHosts] = useState<Host[]>([]);
  const [hostsLoading, setHostsLoading] = useState(true);
  const [selectedHost, setSelectedHost] = useState("");
  const [items, setItems] = useState<LatestItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "enabled" | "disabled">("enabled");
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchHosts = useCallback((silent = false) => {
    if (!silent) {
      setHostsLoading(true);
    }
    api
      .listHosts()
      .then((r) => setHosts(r.hosts))
      .catch(() => {})
      .finally(() => setHostsLoading(false));
  }, []);

  useEffect(() => {
    fetchHosts();
  }, [fetchHosts]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      fetchHosts(true);
    }
  }, [tick]);

  const loadItems = useCallback(async (host: string, silent = false) => {
    if (!host) {
      return;
    }
    if (!silent) {
      setLoading(true);
    }
    try {
      const res = await api.listAllItems({ hostname: host, limit: 5000 });
      setItems(res.items);
      setLastRefreshed(new Date());
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedHost) {
      void loadItems(selectedHost);
    } else {
      setItems([]);
    }
  }, [selectedHost, loadItems]);

  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
    if (autoRefresh && selectedHost) {
      intervalRef.current = setInterval(() => void loadItems(selectedHost, true), 10000);
    }
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [autoRefresh, selectedHost, loadItems]);

  const filtered = items.filter((item) => matchesLatestItemFilters(item, search, statusFilter));

  const enabledCount = items.filter((i) => i.status === "0").length;

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Latest Data"
        description="See the most recent collected value for every item on monitored hosts."
      />
      <LatestDataControls
        search={search}
        setSearch={setSearch}
        hosts={hosts}
        selectedHost={selectedHost}
        setSelectedHost={setSelectedHost}
        hostsLoading={hostsLoading}
        statusFilter={statusFilter}
        setStatusFilter={setStatusFilter}
        autoRefresh={autoRefresh}
        setAutoRefresh={setAutoRefresh}
        loading={loading}
        onRefresh={() => {
          if (selectedHost) {
            void loadItems(selectedHost);
          }
        }}
        lastRefreshed={lastRefreshed}
      />

      {selectedHost && !loading && items.length > 0 && (
        <SummaryChips items={items} filtered={filtered} enabledCount={enabledCount} />
      )}

      {!selectedHost && (
        <div className="rounded-[var(--radius-md)] border border-info/30 bg-info-soft px-3 py-2 text-sm text-info">
          Select a host above to see its monitoring items and their latest collected values.
        </div>
      )}

      {selectedHost && (
        <HostUnreachableBanner host={hosts.find((hh) => hh.host === selectedHost)} />
      )}

      {selectedHost && (
        <div className="ov-scrollbar max-h-[600px] overflow-auto rounded-[var(--radius-lg)] border border-border bg-surface">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Key</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Interval</TableHead>
                <TableHead>Last value</TableHead>
                <TableHead>Last check</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Tags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <LatestDataSkeletonRows />
              ) : filtered.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={8} className="py-8 text-center text-text-muted">
                    {items.length === 0
                      ? "No items found on this host."
                      : "No items match the current filters."}
                  </TableCell>
                </TableRow>
              ) : (
                filtered.map((item) => <LatestItemRow key={item.itemid} item={item} />)
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
};
