"use client";
import { FileEdit, RefreshCw, Search, Server, Trash2, X } from "lucide-react";
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DetailDrawer,
  DetailDrawerBody,
  DetailDrawerFooter,
  DetailDrawerHeader,
  DetailDrawerSection,
} from "@/components/ui/detail-drawer";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type Host, type HostGroup, type Problem, type ProblemNote } from "../../app/api";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { TabHeader } from "../../app/components/TabHeader";
import { useAuth, useCan } from "../../app/context/AuthContext";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { formatDateTime, formatTime } from "../../app/datetime";
import { formatAge, SEVERITY_CONFIG } from "./shared";

// ── Problems tab ──────────────────────────────────────────────────────

// When hideAckedAfterMinutes is set, an acknowledged problem counts down to the
// moment it drops out of `filtered` in ProblemsTab — this renders that countdown
// so the disappearance isn't a surprise. Returns null once time is up (the row
// itself is about to be filtered out on the next tick).
const ackHideCountdown = (
  p: Problem,
  hideAckedAfterMinutes: number | null,
  nowTick: number,
): string | null => {
  if (hideAckedAfterMinutes === null || !p.acknowledged || !p.ack_time) {
    return null;
  }
  const remainingMs = hideAckedAfterMinutes * 60_000 - (nowTick - new Date(p.ack_time).getTime());
  if (remainingMs <= 0) {
    return null;
  }
  return formatAge(Math.ceil(remainingMs / 1000));
};

const isHiddenByAckTimer = (
  p: Problem,
  hideAckedAfterMinutes: number | null,
  nowTick: number,
): boolean => {
  if (hideAckedAfterMinutes === null || !p.acknowledged || !p.ack_time) {
    return false;
  }
  const elapsedMs = nowTick - new Date(p.ack_time).getTime();
  return elapsedMs >= hideAckedAfterMinutes * 60_000;
};

// Kept as standalone (module-scope) functions, not closures inside ProblemsTab, so their
// branching doesn't count toward that component's own cognitive-complexity budget.
const matchesProblemFilters = (
  p: Problem,
  filters: {
    selectedSeverities: number[];
    hostFilter: string;
    selectedGroups: string[];
    searchLower: string;
  },
): boolean => {
  const { selectedSeverities, hostFilter, selectedGroups, searchLower } = filters;
  if (selectedSeverities.length > 0 && !selectedSeverities.includes(p.severity)) {
    return false;
  }
  if (hostFilter && p.hostname !== hostFilter) {
    return false;
  }
  if (selectedGroups.length > 0 && !p.groups.some((g) => selectedGroups.includes(g))) {
    return false;
  }
  if (
    searchLower &&
    !p.name.toLowerCase().includes(searchLower) &&
    !p.hostname.toLowerCase().includes(searchLower)
  ) {
    return false;
  }
  return true;
};

const compareBySort = (a: Problem, b: Problem, sortBy: ProblemSortBy): number =>
  sortBy === "newest" ? b.clock - a.clock : a.clock - b.clock;

const sortProblems = (problems: Problem[], sortBy: ProblemSortBy): Problem[] =>
  sortBy === "default" ? problems : [...problems].sort((a, b) => compareBySort(a, b, sortBy));

const AckCell = ({
  p,
  acknowledging,
  onAckRequest,
  hideAckedAfterMinutes,
  nowTick,
}: {
  p: Problem;
  acknowledging: Set<string>;
  onAckRequest: (p: Problem) => void;
  hideAckedAfterMinutes: number | null;
  nowTick: number;
}) =>
  p.acknowledged ? (
    <div className="flex items-center gap-1.5">
      <Tooltip>
        <TooltipTrigger asChild>
          <span>
            <Badge variant="success">{p.ack_user ? `Ack'd by ${p.ack_user}` : "Ack'd"}</Badge>
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="font-semibold">Acknowledged{p.ack_user ? ` by ${p.ack_user}` : ""}</p>
          {p.ack_time && <p>{formatDateTime(p.ack_time)}</p>}
          {p.ack_note && <p className="italic">"{p.ack_note}"</p>}
        </TooltipContent>
      </Tooltip>
      {(() => {
        const countdown = ackHideCountdown(p, hideAckedAfterMinutes, nowTick);
        return countdown ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="whitespace-nowrap font-mono text-[0.6875rem] tabular-nums text-text-faint">
                hides in {countdown}
              </span>
            </TooltipTrigger>
            <TooltipContent>
              Time until this acknowledged problem is hidden from the list
            </TooltipContent>
          </Tooltip>
        ) : null;
      })()}
    </div>
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          onClick={(e) => {
            e.stopPropagation();
            onAckRequest(p);
          }}
          disabled={acknowledging.has(p.eventid)}
          className="h-6 min-w-[50px] px-2 text-[0.68rem] normal-case"
        >
          {acknowledging.has(p.eventid) ? "…" : "Ack"}
        </Button>
      </TooltipTrigger>
      <TooltipContent>Acknowledge this problem</TooltipContent>
    </Tooltip>
  );

// The "view details" slide-out for a single problem — built on the same
// DetailDrawer shell as Hosts' HostDetailDrawer, for the layout consistency
// the user asked for. Ack stays available both inline on the row (the
// highest-frequency action here, triage workflows want it one-click without
// opening anything) and here in the footer; Unacknowledge and Add note are
// deliberately footer-only since they're rarer and each already opens its
// own confirmation dialog, matching how Hosts' Edit/Delete hand off to a
// dialog rather than acting inline.
const ProblemDetailDrawer = ({
  problem,
  onClose,
  acknowledging,
  onAckRequest,
  onNoteRequest,
  canUnacknowledge,
  unacknowledging,
  onUnackRequest,
  currentUsername,
  canManageAllNotes,
  onDeleteNoteRequest,
}: {
  problem: Problem | null;
  onClose: () => void;
  acknowledging: Set<string>;
  onAckRequest: (p: Problem) => void;
  onNoteRequest: (p: Problem) => void;
  canUnacknowledge: boolean;
  unacknowledging: Set<string>;
  onUnackRequest: (p: Problem) => void;
  currentUsername: string;
  canManageAllNotes: boolean;
  onDeleteNoteRequest: (problem: Problem, note: ProblemNote) => void;
}) => {
  const sev = problem
    ? (SEVERITY_CONFIG.find((s) => s.severity === problem.severity) ?? SEVERITY_CONFIG[0])
    : SEVERITY_CONFIG[0];
  return (
    <DetailDrawer open={!!problem} onOpenChange={(v) => !v && onClose()}>
      {problem && (
        <>
          <DetailDrawerHeader
            icon={
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: sev.color }}
              />
            }
            title={problem.name}
            badges={
              <span className="shrink-0 text-xs font-bold" style={{ color: sev.color }}>
                {sev.label}
              </span>
            }
            meta={
              <>
                <span className="flex items-center gap-1 text-xs text-text-muted">
                  <Server className="size-3.5" />
                  {problem.hostname}
                </span>
                <span className="font-mono text-xs tabular-nums text-text-muted">
                  {formatDateTime(problem.clock)} · {formatAge(problem.age_seconds)} ago
                </span>
              </>
            }
            onClose={onClose}
          />

          <DetailDrawerBody>
            <DetailDrawerSection label="Status">
              {problem.acknowledged ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="success">
                    {problem.ack_user ? `Ack'd by ${problem.ack_user}` : "Ack'd"}
                  </Badge>
                  {problem.ack_time && (
                    <span className="text-xs text-text-muted">
                      {formatDateTime(problem.ack_time)}
                    </span>
                  )}
                </div>
              ) : (
                <Badge variant="warning">Unacknowledged</Badge>
              )}
            </DetailDrawerSection>

            <DetailDrawerSection label={problem.acknowledged ? "Acknowledgement note" : "Note"}>
              {problem.ack_note ? (
                <p className="text-sm italic text-text">"{problem.ack_note}"</p>
              ) : (
                <p className="text-xs text-text-faint">
                  {problem.acknowledged ? "No note was added." : "Not yet acknowledged."}
                </p>
              )}
            </DetailDrawerSection>

            {problem.notes && problem.notes.length > 0 && (
              <DetailDrawerSection label={`Notes (${problem.notes.length})`}>
                <div className="flex flex-col gap-1.5">
                  {problem.notes.map((n) => (
                    <div
                      key={n.id}
                      className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-border bg-surface-raised/60 px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm">{n.note}</p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {n.username} · {formatDateTime(n.created_at)}
                        </p>
                      </div>
                      {(n.username === currentUsername || canManageAllNotes) && (
                        <button
                          type="button"
                          aria-label={`Delete note by ${n.username}`}
                          title="Delete note"
                          onClick={() => onDeleteNoteRequest(problem, n)}
                          className="shrink-0 cursor-pointer rounded p-1 text-text-faint hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </DetailDrawerSection>
            )}
          </DetailDrawerBody>

          <DetailDrawerFooter>
            {problem.acknowledged ? (
              canUnacknowledge && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onUnackRequest(problem)}
                  disabled={unacknowledging.has(problem.eventid)}
                >
                  Unacknowledge
                </Button>
              )
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onAckRequest(problem)}
                disabled={acknowledging.has(problem.eventid)}
              >
                Acknowledge
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="ml-auto gap-1.5"
              onClick={() => onNoteRequest(problem)}
            >
              <FileEdit className="size-3.5" />
              Add note
            </Button>
          </DetailDrawerFooter>
        </>
      )}
    </DetailDrawer>
  );
};

// Record-list row: severity dot leads the line, the problem name carries
// primary weight, host/time/duration form a muted mono meta line underneath
// — same reading pattern as Overview's problem feed, not a spreadsheet grid.
// Clicking the row (outside the Ack button) opens the same DetailDrawer used
// by Hosts; Ack itself stays a one-click inline action since it's the
// highest-frequency thing done here.
const ProblemRow = ({
  p,
  onOpenDrawer,
  acknowledging,
  onAckRequest,
  hideAckedAfterMinutes,
  nowTick,
}: {
  p: Problem;
  onOpenDrawer: (p: Problem) => void;
  acknowledging: Set<string>;
  onAckRequest: (p: Problem) => void;
  hideAckedAfterMinutes: number | null;
  nowTick: number;
}) => {
  const sev = SEVERITY_CONFIG.find((s) => s.severity === p.severity) ?? SEVERITY_CONFIG[0];
  return (
    // biome-ignore lint/a11y/useSemanticElements: contains a real interactive Ack button — can't be a <button> itself (invalid nested button, breaks hydration)
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpenDrawer(p)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpenDrawer(p);
        }
      }}
      className="flex cursor-pointer items-center gap-3 border-b border-border px-4 py-2.5 transition-colors hover:bg-surface-raised/50"
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: sev.color }} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-text">{p.name}</p>
        <p className="truncate font-mono text-[0.6875rem] tabular-nums text-text-muted">
          {p.hostname} · {formatTime(p.clock)} · {formatAge(p.age_seconds)}
        </p>
      </div>

      <span
        className="min-w-16 shrink-0 whitespace-nowrap text-right text-xs font-bold"
        style={{ color: sev.color }}
      >
        {sev.label}
      </span>

      <div className="flex shrink-0 items-center gap-1.5">
        {p.notes && p.notes.length > 0 && (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="flex items-center gap-1 text-text-faint">
                <FileEdit className="size-[15px]" />
                <span className="text-xs tabular-nums">{p.notes.length}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {p.notes.length} note{p.notes.length !== 1 ? "s" : ""}
            </TooltipContent>
          </Tooltip>
        )}
        <AckCell
          p={p}
          acknowledging={acknowledging}
          onAckRequest={onAckRequest}
          hideAckedAfterMinutes={hideAckedAfterMinutes}
          nowTick={nowTick}
        />
      </div>
    </div>
  );
};

// Shared shape behind Acknowledge / Add note / Unacknowledge — all three are a small
// dialog confirming an action against one problem with an optional or required note.
const ProblemActionDialog = ({
  target,
  title,
  description,
  note,
  setNote,
  noteLabel,
  notePlaceholder,
  onClose,
  onSubmit,
  busy,
  submitLabel,
  noteRequired = false,
}: {
  target: Problem | null;
  title: string;
  description: ReactNode;
  note: string;
  setNote: (v: string) => void;
  noteLabel: string;
  notePlaceholder: string;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
  submitLabel: string;
  noteRequired?: boolean;
}) => (
  <Dialog open={target !== null} onOpenChange={(v) => !v && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-3">
        {target && (
          <div className="rounded-[var(--radius-sm)] bg-surface-raised/60 p-3">
            <p className="text-sm font-semibold text-text">{target.name}</p>
            <p className="text-xs text-text-muted">
              {target.hostname} · {target.severity_name}
            </p>
          </div>
        )}
        <p className="text-sm text-text-muted">{description}</p>
        <div className="flex flex-col gap-1.5">
          <Label>{noteLabel}</Label>
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={notePlaceholder}
            rows={2}
          />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onSubmit} disabled={busy || (noteRequired && !note.trim())}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const ProblemsSkeletonRows = () => (
  <>
    {Array.from({ length: 4 }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: skeleton rows
      <div key={i} className="border-b border-border px-4 py-2.5">
        <div className="mb-1.5 h-3.5 w-2/5 animate-pulse rounded bg-surface-raised" />
        <div className="h-3 w-1/4 animate-pulse rounded bg-surface-raised" />
      </div>
    ))}
  </>
);

type ProblemSortBy = "default" | "newest" | "oldest";

// Options for "hide acknowledged after" — value is minutes, null = never hide.
const HIDE_ACKED_OPTIONS: Array<{ label: string; value: number | null }> = [
  { label: "Never", value: null },
  { label: "1 minute", value: 1 },
  { label: "5 minutes", value: 5 },
  { label: "15 minutes", value: 15 },
  { label: "30 minutes", value: 30 },
  { label: "1 hour", value: 60 },
  { label: "4 hours", value: 240 },
];

// Sort order + "hide acknowledged after" preferences, persisted per-browser (localStorage),
// same pattern as theme mode/direction in ThemeContext. Pulled out of ProblemsTab so the
// load-on-mount/tick effects don't add to that component's own cognitive complexity.
const useProblemsPreferences = () => {
  const [sortBy, setSortByState] = useState<ProblemSortBy>("default");
  const [hideAckedAfterMinutes, setHideAckedAfterMinutesState] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const savedSort = localStorage.getItem("problemsSortBy");
    if (savedSort === "newest" || savedSort === "oldest" || savedSort === "default") {
      setSortByState(savedSort);
    }
    const savedHide = localStorage.getItem("problemsHideAckedAfterMinutes");
    const parsed = savedHide ? Number(savedHide) : Number.NaN;
    if (!Number.isNaN(parsed)) {
      setHideAckedAfterMinutesState(parsed);
    }
  }, []);

  // Only tick while a hide-after-ack timer is actually armed, so the countdown
  // re-renders once a second without a background timer running unconditionally.
  useEffect(() => {
    if (hideAckedAfterMinutes === null) {
      return;
    }
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [hideAckedAfterMinutes]);

  const setSortBy = (v: ProblemSortBy) => {
    setSortByState(v);
    localStorage.setItem("problemsSortBy", v);
  };

  const setHideAckedAfterMinutes = (v: number | null) => {
    setHideAckedAfterMinutesState(v);
    localStorage.setItem("problemsHideAckedAfterMinutes", v === null ? "" : String(v));
  };

  return { sortBy, setSortBy, hideAckedAfterMinutes, setHideAckedAfterMinutes, nowTick };
};

const ProblemsHeaderRow = ({
  loading,
  filtered,
  problems,
  search,
  setSearch,
  hostGroups,
  selectedGroups,
  setSelectedGroups,
  visibleHosts,
  hostFilter,
  setHostFilter,
  sortBy,
  setSortBy,
  hideAckedAfterMinutes,
  setHideAckedAfterMinutes,
  onRefresh,
}: {
  loading: boolean;
  filtered: Problem[];
  problems: Problem[];
  search: string;
  setSearch: (v: string) => void;
  hostGroups: HostGroup[];
  selectedGroups: string[];
  setSelectedGroups: (v: string[]) => void;
  visibleHosts: Host[];
  hostFilter: string;
  setHostFilter: (v: string) => void;
  sortBy: ProblemSortBy;
  setSortBy: (v: ProblemSortBy) => void;
  hideAckedAfterMinutes: number | null;
  setHideAckedAfterMinutes: (v: number | null) => void;
  onRefresh: () => void;
}) => (
  <div className="mb-4 flex flex-wrap items-center gap-3">
    {!loading && (
      <Badge variant="neutral">
        {filtered.length !== problems.length
          ? `${filtered.length} / ${problems.length} problems`
          : `${problems.length} problems`}
      </Badge>
    )}
    <div className="relative min-w-[180px] flex-1">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-text-faint" />
      <Input
        placeholder="Search problem or host…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="pl-8 pr-8"
      />
      {search && (
        <button
          type="button"
          aria-label="Clear search"
          onClick={() => setSearch("")}
          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer text-text-faint hover:text-text-muted"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
    <div className="w-[180px]">
      <MultiSelect
        placeholder="Filter by group"
        value={selectedGroups}
        onChange={setSelectedGroups}
        options={hostGroups.map((g) => ({ value: g.name, label: g.name }))}
      />
    </div>
    <Select
      value={visibleHosts.some((h) => h.host === hostFilter) ? hostFilter : "__all__"}
      onValueChange={(v) => setHostFilter(v === "__all__" ? "" : v)}
    >
      <SelectTrigger className="w-[180px]">
        <SelectValue placeholder="Filter by host" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__all__">All hosts</SelectItem>
        {visibleHosts.map((h) => (
          <SelectItem key={h.hostid} value={h.host}>
            {h.host}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    <Select value={sortBy} onValueChange={(v) => setSortBy(v as ProblemSortBy)}>
      <SelectTrigger className="w-[150px]">
        <SelectValue placeholder="Sort by" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="default">Severity (default)</SelectItem>
        <SelectItem value="newest">Newest first</SelectItem>
        <SelectItem value="oldest">Oldest first</SelectItem>
      </SelectContent>
    </Select>
    <Select
      value={hideAckedAfterMinutes === null ? "__never__" : String(hideAckedAfterMinutes)}
      onValueChange={(v) => setHideAckedAfterMinutes(v === "__never__" ? null : Number(v))}
    >
      <SelectTrigger className="w-[170px]">
        <SelectValue placeholder="Hide acked after" />
      </SelectTrigger>
      <SelectContent>
        {HIDE_ACKED_OPTIONS.map((opt) => (
          <SelectItem key={opt.label} value={opt.value === null ? "__never__" : String(opt.value)}>
            {opt.label}
          </SelectItem>
        ))}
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
          <RefreshCw className={cn("size-[18px]", loading && "animate-spin")} />
        </button>
      </TooltipTrigger>
      <TooltipContent>Refresh</TooltipContent>
    </Tooltip>
  </div>
);

const SeverityFilterChips = ({
  loading,
  severityCounts,
  selectedSeverities,
  toggleSeverity,
  hostFilter,
  selectedGroups,
  search,
  onClearFilters,
}: {
  loading: boolean;
  severityCounts: Array<{
    severity: number;
    label: string;
    color: string;
    bg: string;
    count: number;
  }>;
  selectedSeverities: number[];
  toggleSeverity: (sev: number) => void;
  hostFilter: string;
  selectedGroups: string[];
  search: string;
  onClearFilters: () => void;
}) => (
  <div className="mb-4 flex flex-wrap gap-1.5">
    {loading
      ? SEVERITY_CONFIG.map((s) => (
          <div
            key={s.severity}
            className="h-[26px] w-[90px] animate-pulse rounded-full bg-surface-raised"
          />
        ))
      : severityCounts
          .filter((s) => s.count > 0)
          .map((s) => {
            const active = selectedSeverities.includes(s.severity);
            return (
              <button
                key={s.severity}
                type="button"
                onClick={() => toggleSeverity(s.severity)}
                className="cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition-colors"
                style={{
                  color: active ? s.color : "var(--ov-text-muted)",
                  backgroundColor: active ? s.bg : "transparent",
                  borderColor: active ? `${s.color}80` : "var(--ov-border)",
                }}
              >
                {s.label} ({s.count})
              </button>
            );
          })}
    {!loading &&
      (selectedSeverities.length > 0 || hostFilter || selectedGroups.length > 0 || search) && (
        <button
          type="button"
          onClick={onClearFilters}
          className="flex cursor-pointer items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs text-text-muted hover:border-border-strong hover:text-text"
        >
          Clear filters
          <X className="size-3" />
        </button>
      )}
  </div>
);

export const ProblemsTab = ({ initialHost = "" }: { initialHost?: string }) => {
  const tick = useRefreshTick();
  const { user: authUser } = useAuth();
  const [problems, setProblems] = useState<Problem[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSeverities, setSelectedSeverities] = useState<number[]>([]);
  const [hostFilter, setHostFilter] = useState(initialHost);
  const [hosts, setHosts] = useState<Host[]>([]);
  const [hostGroups, setHostGroups] = useState<HostGroup[]>([]);
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [acknowledging, setAcknowledging] = useState<Set<string>>(new Set());
  const [selectedProblem, setSelectedProblem] = useState<Problem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Sort + "hide acknowledged after" preferences — persisted per-browser, like theme.
  const { sortBy, setSortBy, hideAckedAfterMinutes, setHideAckedAfterMinutes, nowTick } =
    useProblemsPreferences();

  // Ack dialog state
  const [ackTarget, setAckTarget] = useState<Problem | null>(null);
  const [ackNote, setAckNote] = useState("");

  // Add-note dialog state — independent of acknowledging
  const [noteTarget, setNoteTarget] = useState<Problem | null>(null);
  const [noteText, setNoteText] = useState("");
  const [addingNote, setAddingNote] = useState<Set<string>>(new Set());

  // Unacknowledge dialog state — Team Lead+ only, reopens an acknowledged problem
  const canUnacknowledge = (authUser?.roles ?? []).some((r) => r === "root" || r === "team_lead");
  const [unackTarget, setUnackTarget] = useState<Problem | null>(null);
  const [unackNote, setUnackNote] = useState("");
  const [unacknowledging, setUnacknowledging] = useState<Set<string>>(new Set());

  // Anyone can delete their own note; deleting someone else's needs the same permission the
  // backend checks.
  const canManageAllNotes = useCan()("problems.unacknowledge");
  const [deleteNoteTarget, setDeleteNoteTarget] = useState<{
    problem: Problem;
    note: ProblemNote;
  } | null>(null);
  const [deletingNote, setDeletingNote] = useState(false);

  const loadProblems = useCallback((silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setLoadError(null);
    Promise.all([api.getProblems(), api.listHosts(), api.listHostGroups({ mine: true })])
      .then(([pr, hr, gr]) => {
        setProblems(pr.problems);
        setHosts(hr.hosts);
        setHostGroups(gr.groups);
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : "Failed to load problems."))
      .finally(() => setLoading(false));
  }, []);

  const handleAcknowledge = useCallback(async (problem: Problem, note: string) => {
    const { eventid } = problem;
    setAcknowledging((prev) => new Set([...prev, eventid]));
    setAckTarget(null);
    setAckNote("");
    try {
      const res = await api.acknowledgeProblem(eventid, {
        problem_name: problem.name,
        hostname: problem.hostname,
        severity: problem.severity,
        note,
      });
      const now = new Date().toISOString();
      setProblems((prev) =>
        prev.map((p) =>
          p.eventid === eventid
            ? {
                ...p,
                acknowledged: true,
                ack_user: res.acknowledged_by,
                ack_time: now,
                ack_note: note,
              }
            : p,
        ),
      );
      window.dispatchEvent(new Event("problemAcknowledged"));
    } catch {
      // no-op — button re-enables so user can retry
    } finally {
      setAcknowledging((prev) => {
        const next = new Set(prev);
        next.delete(eventid);
        return next;
      });
    }
  }, []);

  const handleAddNote = useCallback(async (problem: Problem, note: string) => {
    const { eventid } = problem;
    setAddingNote((prev) => new Set([...prev, eventid]));
    setNoteTarget(null);
    setNoteText("");
    try {
      const res = await api.addProblemNote(eventid, { hostname: problem.hostname, note });
      setProblems((prev) =>
        prev.map((p) =>
          p.eventid === eventid
            ? {
                ...p,
                notes: [
                  ...(p.notes ?? []),
                  {
                    id: res.id,
                    username: res.username,
                    note: res.note,
                    created_at: res.created_at,
                  },
                ],
              }
            : p,
        ),
      );
    } catch {
      // no-op — button re-enables so user can retry
    } finally {
      setAddingNote((prev) => {
        const next = new Set(prev);
        next.delete(eventid);
        return next;
      });
    }
  }, []);

  const handleUnacknowledge = useCallback(
    async (problem: Problem, note: string) => {
      const { eventid } = problem;
      setUnacknowledging((prev) => new Set([...prev, eventid]));
      setUnackTarget(null);
      setUnackNote("");
      try {
        const res = await api.unacknowledgeProblem(eventid, {
          hostname: problem.hostname,
          note,
        });
        setProblems((prev) =>
          prev.map((p) =>
            p.eventid === eventid
              ? {
                  ...p,
                  acknowledged: false,
                  ack_user: undefined,
                  ack_time: undefined,
                  ack_note: undefined,
                  notes: [
                    ...(p.notes ?? []),
                    {
                      id: res.id,
                      username: authUser?.username ?? "unknown",
                      note: res.note,
                      created_at: res.created_at,
                    },
                  ],
                }
              : p,
          ),
        );
        window.dispatchEvent(new Event("problemAcknowledged"));
      } catch {
        // no-op — button re-enables so user can retry
      } finally {
        setUnacknowledging((prev) => {
          const next = new Set(prev);
          next.delete(eventid);
          return next;
        });
      }
    },
    [authUser?.username],
  );

  const handleDeleteNote = useCallback(async (problem: Problem, note: ProblemNote) => {
    setDeletingNote(true);
    const without = (p: Problem): Problem => ({
      ...p,
      notes: (p.notes ?? []).filter((n) => n.id !== note.id),
    });
    try {
      await api.deleteProblemNote(problem.eventid, note.id);
      setProblems((prev) => prev.map((p) => (p.eventid === problem.eventid ? without(p) : p)));
      setDeleteNoteTarget(null);
    } catch {
      // no-op — dialog stays open so the user can retry
    } finally {
      setDeletingNote(false);
    }
  }, []);

  useEffect(() => {
    void loadProblems();
  }, [loadProblems]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void loadProblems(true);
    }
  }, [tick]);

  const toggleSeverity = (sev: number) => {
    setSelectedSeverities((prev) =>
      prev.includes(sev) ? prev.filter((s) => s !== sev) : [...prev, sev],
    );
  };

  // Hosts that belong to any selected group (all hosts when no group selected)
  const visibleHosts =
    selectedGroups.length === 0
      ? hosts
      : hosts.filter((h) => h.groups?.some((g) => selectedGroups.includes(g.name)));

  const searchLower = search.toLowerCase();
  const filtered = problems
    .filter((p) =>
      matchesProblemFilters(p, { selectedSeverities, hostFilter, selectedGroups, searchLower }),
    )
    .filter((p) => !isHiddenByAckTimer(p, hideAckedAfterMinutes, nowTick));

  const sorted = sortProblems(filtered, sortBy);

  const severityCounts = SEVERITY_CONFIG.map((s) => ({
    ...s,
    count: problems.filter((p) => p.severity === s.severity).length,
  }));

  return (
    <div>
      <TabHeader
        title="Active Problems"
        description="View all current unresolved problems, with severity, duration, and acknowledgement status."
      />
      {loadError && <p className="mb-3 text-sm text-danger">{loadError}</p>}

      <ProblemsHeaderRow
        loading={loading}
        filtered={filtered}
        problems={problems}
        search={search}
        setSearch={setSearch}
        hostGroups={hostGroups}
        selectedGroups={selectedGroups}
        setSelectedGroups={setSelectedGroups}
        visibleHosts={visibleHosts}
        hostFilter={hostFilter}
        setHostFilter={setHostFilter}
        sortBy={sortBy}
        setSortBy={setSortBy}
        hideAckedAfterMinutes={hideAckedAfterMinutes}
        setHideAckedAfterMinutes={setHideAckedAfterMinutes}
        onRefresh={() => void loadProblems()}
      />

      <SeverityFilterChips
        loading={loading}
        severityCounts={severityCounts}
        selectedSeverities={selectedSeverities}
        toggleSeverity={toggleSeverity}
        hostFilter={hostFilter}
        selectedGroups={selectedGroups}
        search={search}
        onClearFilters={() => {
          setSelectedSeverities([]);
          setHostFilter("");
          setSelectedGroups([]);
          setSearch("");
        }}
      />

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <div className="border-b border-border px-4 py-2">
          <p className="text-xs font-semibold text-text-muted">
            {loading
              ? "Loading…"
              : `Active problems — ${filtered.length}${filtered.length !== problems.length ? ` of ${problems.length}` : ""}`}
          </p>
        </div>
        {loading ? (
          <ProblemsSkeletonRows />
        ) : filtered.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-text-muted">
              {problems.length === 0 ? "No active problems" : "No problems match filters"}
            </p>
          </div>
        ) : (
          sorted.map((p) => (
            <ProblemRow
              key={p.eventid}
              p={p}
              onOpenDrawer={setSelectedProblem}
              acknowledging={acknowledging}
              onAckRequest={(problem) => {
                setSelectedProblem(null);
                setAckTarget(problem);
                setAckNote("");
              }}
              hideAckedAfterMinutes={hideAckedAfterMinutes}
              nowTick={nowTick}
            />
          ))
        )}
      </div>

      <ProblemDetailDrawer
        problem={selectedProblem}
        onClose={() => setSelectedProblem(null)}
        acknowledging={acknowledging}
        onAckRequest={(problem) => {
          setSelectedProblem(null);
          setAckTarget(problem);
          setAckNote("");
        }}
        onNoteRequest={(problem) => {
          setSelectedProblem(null);
          setNoteTarget(problem);
          setNoteText("");
        }}
        canUnacknowledge={canUnacknowledge}
        unacknowledging={unacknowledging}
        onUnackRequest={(problem) => {
          setSelectedProblem(null);
          setUnackTarget(problem);
          setUnackNote("");
        }}
        currentUsername={authUser?.username ?? ""}
        canManageAllNotes={canManageAllNotes}
        onDeleteNoteRequest={(problem, note) => {
          setSelectedProblem(null);
          setDeleteNoteTarget({ problem, note });
        }}
      />

      <ConfirmDelete
        open={deleteNoteTarget !== null}
        name="note"
        description={
          deleteNoteTarget ? (
            <>
              Delete the note "{deleteNoteTarget.note.note}" by{" "}
              <strong className="text-text">{deleteNoteTarget.note.username}</strong>? This cannot
              be undone.
            </>
          ) : undefined
        }
        onConfirm={() =>
          deleteNoteTarget &&
          !deletingNote &&
          void handleDeleteNote(deleteNoteTarget.problem, deleteNoteTarget.note)
        }
        onClose={() => setDeleteNoteTarget(null)}
      />

      <ProblemActionDialog
        target={ackTarget}
        title="Acknowledge problem"
        description={
          <>
            Acknowledging as <strong className="text-text">{authUser?.username ?? "you"}</strong>.
            Add an optional note explaining what was done.
          </>
        }
        note={ackNote}
        setNote={setAckNote}
        noteLabel="Note (optional)"
        notePlaceholder="e.g. Restarted the service, investigating further…"
        onClose={() => setAckTarget(null)}
        onSubmit={() => ackTarget && handleAcknowledge(ackTarget, ackNote)}
        busy={ackTarget ? acknowledging.has(ackTarget.eventid) : false}
        submitLabel="Acknowledge"
      />

      <ProblemActionDialog
        target={noteTarget}
        title="Add note"
        description={
          <>
            Leave a note as <strong className="text-text">{authUser?.username ?? "you"}</strong>{" "}
            without changing the acknowledgement status.
          </>
        }
        note={noteText}
        setNote={setNoteText}
        noteLabel="Note"
        notePlaceholder="e.g. Escalated to network team, waiting on a response…"
        onClose={() => setNoteTarget(null)}
        onSubmit={() => noteTarget && handleAddNote(noteTarget, noteText.trim())}
        busy={noteTarget ? addingNote.has(noteTarget.eventid) : false}
        submitLabel="Add note"
        noteRequired
      />

      <ProblemActionDialog
        target={unackTarget}
        title="Unacknowledge problem"
        description={
          <>
            Reopening as <strong className="text-text">{authUser?.username ?? "you"}</strong>. This
            clears the acknowledgement so the problem re-enters the alert workflow. Add an optional
            reason.
          </>
        }
        note={unackNote}
        setNote={setUnackNote}
        noteLabel="Reason (optional)"
        notePlaceholder="e.g. Recurred — reopening for investigation…"
        onClose={() => setUnackTarget(null)}
        onSubmit={() => unackTarget && handleUnacknowledge(unackTarget, unackNote.trim())}
        busy={unackTarget ? unacknowledging.has(unackTarget.eventid) : false}
        submitLabel="Unacknowledge"
      />
    </div>
  );
};
