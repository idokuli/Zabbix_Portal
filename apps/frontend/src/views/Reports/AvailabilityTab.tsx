"use client";
import { Loader2, RefreshCw, Router, X } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { api, type HostGroup } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { downloadCsv } from "../../app/csv";
import { ExportCsvButton, ReportDetailDrawer, TimeBar } from "./shared";
import { useReportLoader } from "./useReportLoader";

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// "YYYY-MM" — sortable as a plain string, and trivial to split back into year/month.
const monthKey = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, "0")}`;

const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
};

const monthDiff = (from: string, to: string) => {
  const [fy, fm] = from.split("-").map(Number);
  const [ty, tm] = to.split("-").map(Number);
  return (ty - fy) * 12 + (tm - fm);
};

// The report's month-range picker allows a span of up to 6 calendar months.
const MAX_RANGE_MONTHS = 6;

// Last 24 months, newest first, as picker options.
const MONTH_OPTIONS = (() => {
  const now = new Date();
  const opts: string[] = [];
  for (let i = 0; i < 24; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    opts.push(monthKey(d.getFullYear(), d.getMonth()));
  }
  return opts;
})();

const monthStartEpoch = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, 1) / 1000);
};

const monthEndEpoch = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return Math.floor(Date.UTC(y, m, 1) / 1000) - 1;
};

// Mode-independent bar fill (chart-series style) + mode-aware text token.
// A host meets the target (green), is within a point of it (amber) or is well short (red).
const availabilityTone = (pct: number, target: number) => {
  if (pct >= target) {
    return { bar: "#2EA043", text: "text-success" };
  }
  if (pct >= target - 1) {
    return { bar: "#DBA243", text: "text-warning" };
  }
  return { bar: "#E45959", text: "text-danger" };
};

const DEFAULT_TARGET = 99.9;
const TARGET_KEY = "availabilityTarget";

// Any goal above 0 and up to 100 is valid; "99." and "" are just half-typed.
const parseGoal = (text: string): number | null => {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() !== "" && Number.isFinite(n) && n > 0 && n <= 100 ? n : null;
};

// The goal is a per-browser preference, like other report view choices.
const readTarget = (): number => {
  try {
    return parseGoal(localStorage.getItem(TARGET_KEY) ?? "") ?? DEFAULT_TARGET;
  } catch {
    return DEFAULT_TARGET;
  }
};

type ShowMode = "all" | "below" | "exact" | "above";

// Hosts are compared at the two decimals the table shows, so "exactly 99.9" matches a 99.90% row.
const matchesShow = (pct: number, target: number, show: ShowMode): boolean => {
  const shown = Number(pct.toFixed(2));
  switch (show) {
    case "below":
      return shown < target;
    case "exact":
      return shown === target;
    case "above":
      return shown > target;
    default:
      return true;
  }
};

export const AvailabilityTab = () => {
  const [hours, setHours] = useState(24);
  const [fromMonth, setFromMonth] = useState("");
  const [toMonth, setToMonth] = useState("");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [groups, setGroups] = useState<HostGroup[]>([]);
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [goalText, setGoalText] = useState(String(DEFAULT_TARGET));
  const [show, setShow] = useState<ShowMode>("all");
  const [data, setData] = useState<
    Array<{
      hostid: string;
      hostname: string;
      availability_pct: number;
      downtime_seconds: number;
      problem_count: number;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Memoized so `load` below only gets a new identity when fromMonth/toMonth
  // actually change — a plain ternary object literal here would be a fresh
  // reference every render, making `load` (and its effect in useReportLoader)
  // re-fire on every render, which sets state, which re-renders, forever.
  const range = useMemo(
    () => (fromMonth && toMonth ? { from: fromMonth, to: toMonth } : null),
    [fromMonth, toMonth],
  );

  const toMonthOptions = useMemo(
    () =>
      fromMonth
        ? MONTH_OPTIONS.filter((m) => {
            const d = monthDiff(fromMonth, m);
            return d >= 0 && d < MAX_RANGE_MONTHS;
          })
        : [],
    [fromMonth],
  );

  const clearRange = () => {
    setFromMonth("");
    setToMonth("");
  };

  const load = useCallback(
    (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      const params = range
        ? { time_from: monthStartEpoch(range.from), time_to: monthEndEpoch(range.to) }
        : { hours };
      const withGroup = group ? { ...params, groupid: group } : params;
      api
        .getAvailability(withGroup)
        .then((r) => setData(r.hosts))
        .catch((err: unknown) => {
          console.error("Failed to load availability data:", err);
        })
        .finally(() => setLoading(false));
    },
    [hours, range, group],
  );
  useReportLoader(load);

  useEffect(() => {
    const stored = readTarget();
    setTarget(stored);
    setGoalText(String(stored));
    api
      .listHostGroups({ mine: true })
      .then((r) => setGroups(r.groups))
      .catch(() => setGroups([]));
  }, []);

  // Only a valid number replaces the goal, so half-typed text never changes the colours or filter.
  const changeGoalText = (text: string) => {
    setGoalText(text);
    const next = parseGoal(text);
    if (next === null) {
      return;
    }
    setTarget(next);
    try {
      localStorage.setItem(TARGET_KEY, String(next));
    } catch {
      // the target still applies for this visit
    }
  };
  const goalInvalid = parseGoal(goalText) === null;

  // Worst hosts first: the ones that miss the target are what the report is read for.
  const searched = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter((h) => !q || h.hostname.toLowerCase().includes(q));
  }, [data, search]);
  const visible = useMemo(
    () =>
      searched
        .filter((h) => matchesShow(h.availability_pct, target, show))
        .sort(
          (a, b) => a.availability_pct - b.availability_pct || a.hostname.localeCompare(b.hostname),
        ),
    [searched, show, target],
  );
  // Counted over the searched list, not the "show" filter, so the sentence stays true while filtering.
  const meeting = searched.filter((h) => h.availability_pct >= target).length;

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Availability Report"
        description="Uptime per host over a time window, worst first, compared with an availability goal."
        count={loading ? undefined : visible.length}
      />
      <div className="flex flex-wrap items-center gap-3">
        <TimeBar
          hours={hours}
          onChange={(h) => {
            clearRange();
            setHours(h);
          }}
        />
        <span className="text-xs text-text-faint">or a custom range —</span>
        <Select
          value={fromMonth || "__none__"}
          onValueChange={(v) => {
            const next = v === "__none__" ? "" : v;
            setFromMonth(next);
            if (
              !next ||
              (toMonth &&
                (monthDiff(next, toMonth) < 0 || monthDiff(next, toMonth) >= MAX_RANGE_MONTHS))
            ) {
              setToMonth("");
            }
          }}
        >
          <SelectTrigger className="w-[130px]">
            <SelectValue placeholder="From month" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">—</SelectItem>
            {MONTH_OPTIONS.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={toMonth || "__none__"}
          onValueChange={(v) => setToMonth(v === "__none__" ? "" : v)}
          disabled={!fromMonth}
        >
          <SelectTrigger className="w-[130px]">
            <SelectValue placeholder="To month" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none__">—</SelectItem>
            {toMonthOptions.map((m) => (
              <SelectItem key={m} value={m}>
                {monthLabel(m)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {range && (
          <Badge variant="neutral" className="gap-1">
            {monthLabel(range.from)} – {monthLabel(range.to)}
            <button type="button" onClick={clearRange} className="cursor-pointer hover:text-danger">
              <X className="size-3" />
            </button>
          </Badge>
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="normal-case"
        >
          <RefreshCw className="size-4" />
          Refresh
        </Button>
        <ExportCsvButton
          disabled={visible.length === 0}
          onExport={() =>
            downloadCsv(
              range
                ? `availability-${range.from}-to-${range.to}.csv`
                : `availability-last-${hours}h.csv`,
              ["Host", "Availability %", "Downtime (minutes)", "Problems", `Meets ${target}% goal`],
              visible.map((h) => [
                h.hostname,
                Number(h.availability_pct.toFixed(2)),
                Math.round(h.downtime_seconds / 60),
                h.problem_count,
                h.availability_pct >= target ? "Yes" : "No",
              ]),
            )
          }
        />
        {loading && <Loader2 className="size-4 animate-spin text-text-faint" />}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search hosts"
          placeholder="Search hosts…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[220px]"
        />
        <Select
          value={group || "__all__"}
          onValueChange={(v) => setGroup(v === "__all__" ? "" : v)}
        >
          <SelectTrigger aria-label="Host group" className="w-[180px]">
            <SelectValue placeholder="Host group" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All groups</SelectItem>
            {groups.map((g) => (
              <SelectItem key={g.groupid} value={g.groupid}>
                {g.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={show} onValueChange={(v) => setShow(v as ShowMode)}>
          <SelectTrigger aria-label="Show hosts" className="w-[190px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Show all hosts</SelectItem>
            <SelectItem value="below">Below the goal</SelectItem>
            <SelectItem value="exact">Exactly at the goal</SelectItem>
            <SelectItem value="above">Above the goal</SelectItem>
          </SelectContent>
        </Select>
        {show !== "all" && (
          <div className="flex items-center gap-2">
            <label htmlFor="availability-goal" className="text-sm text-text-muted">
              Goal
            </label>
            <div className="relative">
              <Input
                id="availability-goal"
                type="text"
                inputMode="decimal"
                value={goalText}
                onChange={(e) => changeGoalText(e.target.value)}
                aria-invalid={goalInvalid}
                className={cn("w-[96px] pr-7 text-right", goalInvalid && "border-danger")}
              />
              <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-text-muted">
                %
              </span>
            </div>
            {goalInvalid && <span className="text-xs text-danger">Enter a number up to 100</span>}
          </div>
        )}
      </div>
      <p className="text-xs text-text-muted">
        Calculated from the problems Zabbix recorded in the window; a host with no problems shows
        100%.{" "}
        {!loading && searched.length > 0 && (
          <>
            Colours use your goal of <strong>{target}%</strong> (the uptime you promise): at or
            above it green, within one point below amber, worse red.{" "}
            <strong className={meeting === searched.length ? "text-success" : "text-text"}>
              {meeting} of {searched.length}
            </strong>{" "}
            hosts meet it.{show === "all" && " To change the goal, pick a goal option in Show."}
          </>
        )}
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Host</TableHead>
            <TableHead className="w-[200px]">Availability</TableHead>
            <TableHead className="w-[100px]">Uptime %</TableHead>
            <TableHead className="w-[120px]">Downtime</TableHead>
            <TableHead className="w-[80px]">Problems</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && !loading && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-3 text-sm text-text-faint">
                {data.length === 0
                  ? "No data — all hosts may be 100% available."
                  : "No hosts match the search or filter."}
              </TableCell>
            </TableRow>
          )}
          {visible.map((h) => {
            const pct = h.availability_pct;
            const tone = availabilityTone(pct, target);
            const downMins = Math.floor(h.downtime_seconds / 60);
            const downStr =
              downMins >= 60 ? `${Math.floor(downMins / 60)}h ${downMins % 60}m` : `${downMins}m`;
            return (
              <TableRow
                key={h.hostid}
                onClick={() => setSelectedId(h.hostid)}
                className="cursor-pointer"
              >
                <TableCell className="text-sm font-medium text-text">{h.hostname}</TableCell>
                <TableCell>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-raised">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${Math.min(100, pct)}%`, backgroundColor: tone.bar }}
                    />
                  </div>
                </TableCell>
                <TableCell className={cn("text-sm font-bold", tone.text)}>
                  {pct.toFixed(2)}%
                </TableCell>
                <TableCell className="text-sm text-text-muted">
                  {h.downtime_seconds > 0 ? downStr : "—"}
                </TableCell>
                <TableCell className="text-sm text-text-muted">{h.problem_count}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <ReportDetailDrawer
        item={data.find((h) => h.hostid === selectedId) ?? null}
        onClose={() => setSelectedId(null)}
        icon={<Router className="size-[18px] text-accent" />}
        title={(h) => h.hostname}
        badges={(h) => {
          const tone = availabilityTone(h.availability_pct, target);
          return (
            <span className={cn("text-xs font-bold", tone.text)}>
              {h.availability_pct.toFixed(2)}%
            </span>
          );
        }}
        rows={(h) => {
          const downMins = Math.floor(h.downtime_seconds / 60);
          const downStr =
            downMins >= 60 ? `${Math.floor(downMins / 60)}h ${downMins % 60}m` : `${downMins}m`;
          return [
            ["Host ID", h.hostid],
            ["Availability", `${h.availability_pct.toFixed(3)}%`],
            ["Downtime", h.downtime_seconds > 0 ? downStr : "—"],
            ["Problems", String(h.problem_count)],
            ["Window", range ? `${monthLabel(range.from)} – ${monthLabel(range.to)}` : `${hours}h`],
          ];
        }}
      />
    </div>
  );
};
