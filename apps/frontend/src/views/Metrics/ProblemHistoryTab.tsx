"use client";
import { Loader2, RefreshCw, Search } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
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
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { formatDateTimeCompact } from "../../app/datetime";
import { SeverityChip } from "./shared";

// ── Problem History tab ───────────────────────────────────────────────

type HistoryProblem = {
  eventid: string;
  name: string;
  hostname: string;
  severity: number;
  severity_name: string;
  clock: number;
  r_clock: number;
  resolved: boolean;
  duration_seconds: number;
  acknowledged: boolean;
  ack_user: string | null;
  ack_note: string;
  ack_time: number | null;
};

const formatDuration = (seconds: number): string => {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  if (seconds < 3600) {
    return `${Math.floor(seconds / 60)}m`;
  }
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
};

const formatAbsTime = (clock: number): string => formatDateTimeCompact(clock);

const TIME_RANGES = [
  { label: "1h", hours: 1 },
  { label: "6h", hours: 6 },
  { label: "24h", hours: 24 },
  { label: "7d", hours: 168 },
  { label: "30d", hours: 720 },
] as const;

const StatusDotLabel = ({
  color,
  label,
  muted,
}: {
  color: string;
  label: string;
  muted?: boolean;
}) => (
  <span className="inline-flex items-center gap-1.5">
    <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
    <span
      className={muted ? "text-xs font-medium text-text-muted" : "text-xs font-medium text-danger"}
    >
      {label}
    </span>
  </span>
);

const ProblemStatusCell = ({ problem }: { problem: HistoryProblem }) =>
  problem.resolved ? (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex cursor-default">
          <StatusDotLabel color="var(--ov-success)" label="Resolved" muted />
        </span>
      </TooltipTrigger>
      <TooltipContent>{`Resolved ${formatAbsTime(problem.r_clock)}`}</TooltipContent>
    </Tooltip>
  ) : (
    <StatusDotLabel color="var(--ov-danger)" label="Active" />
  );

const ProblemAckCell = ({ problem }: { problem: HistoryProblem }) => {
  if (problem.acknowledged && problem.ack_user) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="cursor-default text-xs text-accent underline decoration-dotted">
            {problem.ack_user}
          </span>
        </TooltipTrigger>
        <TooltipContent>{problem.ack_note ? `"${problem.ack_note}"` : "No note"}</TooltipContent>
      </Tooltip>
    );
  }
  if (problem.acknowledged) {
    return <span className="text-xs text-success">✓</span>;
  }
  return <span className="text-xs text-text-faint">—</span>;
};

const HistoryProblemRow = ({ p }: { p: HistoryProblem }) => (
  <TableRow>
    <TableCell className="whitespace-nowrap font-mono text-xs text-text-muted">
      {formatAbsTime(p.clock)}
    </TableCell>
    <TableCell className="max-w-[130px] truncate font-medium">{p.hostname}</TableCell>
    <TableCell className="max-w-[320px] truncate">{p.name}</TableCell>
    <TableCell>
      <SeverityChip severity={p.severity} />
    </TableCell>
    <TableCell>
      <ProblemStatusCell problem={p} />
    </TableCell>
    <TableCell className="font-mono text-xs text-text-muted">
      {formatDuration(p.duration_seconds)}
    </TableCell>
    <TableCell>
      <ProblemAckCell problem={p} />
    </TableCell>
  </TableRow>
);

const ProblemHistorySkeletonRows = () => (
  <>
    {Array.from({ length: 6 }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length anonymous skeleton placeholders, never reordered
      <TableRow key={i} className="hover:bg-transparent">
        {[120, 120, 240, 70, 90, 60, 110].map((w, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: fixed-length anonymous skeleton placeholders, never reordered
          <TableCell key={j}>
            <div className="h-3.5 animate-pulse rounded bg-surface-raised" style={{ width: w }} />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

const ProblemHistoryFilters = ({
  hours,
  setHours,
  search,
  setSearch,
  severityMin,
  setSeverityMin,
  loading,
  onRefresh,
}: {
  hours: number;
  setHours: (h: number) => void;
  search: string;
  setSearch: (v: string) => void;
  severityMin: number;
  setSeverityMin: (v: number) => void;
  loading: boolean;
  onRefresh: () => void;
}) => (
  <div className="flex flex-wrap items-center gap-3">
    <div className="flex gap-1">
      {TIME_RANGES.map(({ label, hours: h }) => (
        <Button
          key={label}
          size="sm"
          variant={hours === h ? "default" : "outline"}
          onClick={() => setHours(h)}
          className="min-w-10 px-2"
        >
          {label}
        </Button>
      ))}
    </div>
    <div className="relative min-w-[200px] flex-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
      <Input
        placeholder="Filter by problem or host…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="pl-8"
      />
    </div>
    <Select value={String(severityMin)} onValueChange={(v) => setSeverityMin(Number(v))}>
      <SelectTrigger aria-label="Minimum severity" className="w-[150px]">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="0">All severities</SelectItem>
        <SelectItem value="2">Warning+</SelectItem>
        <SelectItem value="3">Average+</SelectItem>
        <SelectItem value="4">High+</SelectItem>
        <SelectItem value="5">Disaster only</SelectItem>
      </SelectContent>
    </Select>
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="Refresh"
          onClick={onRefresh}
          disabled={loading}
          className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
        >
          <RefreshCw className="size-[18px]" />
        </button>
      </TooltipTrigger>
      <TooltipContent>Refresh</TooltipContent>
    </Tooltip>
  </div>
);

const problemHistorySummaryText = (
  loading: boolean,
  fetchError: boolean,
  filtered: HistoryProblem[],
  rangeLabel: string,
  search: string,
): string => {
  if (loading) {
    return "Loading…";
  }
  if (fetchError) {
    return "Failed to load — Zabbix may be unreachable";
  }
  return `${filtered.length} problem${filtered.length !== 1 ? "s" : ""} in the last ${rangeLabel}${search ? " (filtered)" : ""}`;
};

const ProblemHistoryTable = ({
  fetchError,
  loading,
  problems,
  filtered,
}: {
  fetchError: boolean;
  loading: boolean;
  problems: HistoryProblem[];
  filtered: HistoryProblem[];
}) => {
  if (fetchError) {
    return (
      <div className="rounded-[var(--radius-md)] border border-warning/30 bg-warning-soft px-3 py-2 text-sm text-warning">
        Could not load problem history. Check Zabbix connectivity.
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[150px]">Started</TableHead>
            <TableHead className="w-[140px]">Host</TableHead>
            <TableHead>Problem</TableHead>
            <TableHead className="w-[100px]">Severity</TableHead>
            <TableHead className="w-[110px]">Status</TableHead>
            <TableHead className="w-[90px]">Duration</TableHead>
            <TableHead className="w-[130px]">Ack'd by</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {loading && problems.length === 0 ? (
            <ProblemHistorySkeletonRows />
          ) : filtered.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={7} className="py-10 text-center text-text-muted">
                No problems found in this window
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((p) => <HistoryProblemRow key={p.eventid} p={p} />)
          )}
        </TableBody>
      </Table>
    </div>
  );
};

export const ProblemHistoryTab = () => {
  const [hours, setHours] = useState<number>(24);
  const [severityMin, setSeverityMin] = useState(0);
  const [search, setSearch] = useState("");
  const [problems, setProblems] = useState<HistoryProblem[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setFetchError(false);
    api
      .getProblemHistory({ hours, severityMin: severityMin > 0 ? severityMin : undefined })
      .then((r) => setProblems(r.problems))
      .catch(() => setFetchError(true))
      .finally(() => setLoading(false));
  }, [hours, severityMin]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) {
      return problems;
    }
    return problems.filter(
      (p) => p.name.toLowerCase().includes(q) || p.hostname.toLowerCase().includes(q),
    );
  }, [problems, search]);

  const rangeLabel = TIME_RANGES.find((r) => r.hours === hours)?.label ?? `${hours}h`;

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Problem History"
        description="Browse resolved and active problems with severity and host filters."
      />
      <ProblemHistoryFilters
        hours={hours}
        setHours={setHours}
        search={search}
        setSearch={setSearch}
        severityMin={severityMin}
        setSeverityMin={setSeverityMin}
        loading={loading}
        onRefresh={() => void load()}
      />

      <div className="flex items-center gap-2">
        {loading && <Loader2 className="size-3.5 animate-spin text-text-faint" />}
        <span className="text-xs text-text-muted">
          {problemHistorySummaryText(loading, fetchError, filtered, rangeLabel, search)}
        </span>
      </div>

      <ProblemHistoryTable
        fetchError={fetchError}
        loading={loading}
        problems={problems}
        filtered={filtered}
      />
    </div>
  );
};
