"use client";
import {
  AlertTriangle,
  Bell,
  Clock3,
  Inbox,
  Mail,
  MonitorDot,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Problem, StoredNotif } from "../api";
import { formatDateTimeCompact } from "../datetime";
import { getSev } from "./alertSounds";

const formatAge = (clock: number) => {
  const s = Math.floor(Date.now() / 1000) - clock;
  if (s < 60) {
    return `${s}s ago`;
  }
  if (s < 3600) {
    return `${Math.floor(s / 60)}m ago`;
  }
  if (s < 86400) {
    return `${Math.floor(s / 3600)}h ago`;
  }
  if (s < 7 * 86400) {
    return `${Math.floor(s / 86400)}d ago`;
  }
  if (s < 30 * 86400) {
    return `${Math.floor(s / (7 * 86400))}w ago`;
  }
  if (s < 365 * 86400) {
    return `${Math.floor(s / (30 * 86400))}mo ago`;
  }
  return `${Math.floor(s / (365 * 86400))}y ago`;
};

const formatEventTime = (ts: number) => formatDateTimeCompact(ts);

// Duration options for the repeat-ring snooze — minutes.
const SNOOZE_OPTIONS: Array<{ label: string; minutes: number }> = [
  { label: "5 minutes", minutes: 5 },
  { label: "15 minutes", minutes: 15 },
  { label: "30 minutes", minutes: 30 },
  { label: "1 hour", minutes: 60 },
];

// Toast popup — rendered in a fixed stack (NotificationStack, AppShell), not
// inside the drawer below. Same severity-dot + source + row shape as the
// drawer's own rows, just boxed, so a toast and its later history entry read
// as the same notification in two places, not two different designs.
export const NotifCard = ({
  problem,
  onDismiss,
  onSnooze,
}: {
  problem: Problem;
  onDismiss: () => void;
  onSnooze?: (minutes: number) => void;
}) => {
  const sev = getSev(problem.severity);
  // Alert-rule events (synthetic "rule-" ids) never acknowledge, so there's nothing
  // to snooze — the repeat-ring only tracks real Zabbix problems.
  const canSnooze = !!onSnooze && !problem.eventid.startsWith("rule-");
  return (
    // shrink-0: the stack is height-capped, and without it a full stack squashes the cards
    // (cutting off the reason line) instead of scrolling.
    <div className="flex w-80 shrink-0 animate-in fade-in slide-in-from-right-8 flex-col overflow-hidden rounded-[var(--radius-md)] border border-border bg-surface shadow-2xl duration-200">
      <div className="flex items-center gap-2 px-3 pt-2.5">
        <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: sev.color }} />
        <span className="flex-1 truncate text-xs font-semibold">{sev.label}</span>
        <span className="shrink-0 text-[0.6875rem] text-text-faint">
          {formatAge(problem.clock)}
        </span>
        {canSnooze && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Snooze the repeat-ring for this problem"
                className="shrink-0 cursor-pointer rounded p-0.5 text-text-faint hover:text-text"
              >
                <Clock3 className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="z-[2100]">
              {SNOOZE_OPTIONS.map((opt) => (
                <DropdownMenuItem
                  key={opt.minutes}
                  className="text-xs"
                  onClick={() => onSnooze?.(opt.minutes)}
                >
                  Snooze {opt.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className="shrink-0 cursor-pointer rounded p-0.5 text-text-faint hover:text-text"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="px-3 pb-2.5 pt-1.5">
        <p className="truncate text-[0.8rem] font-semibold">{problem.hostname}</p>
        <p className="mt-0.5 line-clamp-3 break-words text-xs text-text-muted">{problem.name}</p>
      </div>
    </div>
  );
};

const IconAction = ({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
        className="shrink-0 cursor-pointer rounded-[var(--radius-sm)] p-1.5 text-text-faint transition-colors hover:bg-surface-raised hover:text-text disabled:pointer-events-none disabled:opacity-30"
      >
        {children}
      </button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

// A real <button> can't contain the row's own nested Acknowledge <button> (the
// Button component) — that passes tsc/biome clean but breaks at runtime with a
// React hydration error ("<button> cannot be a descendant of <button>"), same
// as the MultiSelect/RolePicker cases documented in CLAUDE.md. The clickable
// variant is a <div role="button"> with its own click/keyboard handling instead.
const RowShell = ({ onClick, children }: { onClick?: () => void; children: React.ReactNode }) =>
  onClick ? (
    // biome-ignore lint/a11y/useSemanticElements: can't be a real <button> — it nests the row's own Acknowledge button
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className="flex w-full cursor-pointer gap-2.5 border-b border-border/50 px-4 py-3 text-left transition-colors hover:bg-surface-raised"
    >
      {children}
    </div>
  ) : (
    <div className="flex gap-2.5 border-b border-border/50 px-4 py-3">{children}</div>
  );

const HistoryItemRow = ({
  n,
  lastReadClock,
  ackingId,
  onAcknowledge,
  setAckingId,
}: {
  n: StoredNotif;
  lastReadClock: number;
  ackingId: string | null;
  onAcknowledge: (id: string) => Promise<void>;
  setAckingId: (id: string | null) => void;
}) => {
  const sev = getSev(n.severity);
  const isNew = n.clock > lastReadClock;
  const isAcking = ackingId === n.id;
  return (
    <RowShell>
      <span
        className="mt-1.5 size-2 shrink-0 rounded-full"
        style={{ backgroundColor: sev.color }}
      />
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="whitespace-nowrap text-xs font-semibold">{sev.label}</span>
          <span className="whitespace-nowrap text-xs text-text-muted">
            {n.source === "zabbix" ? "Zabbix" : "Rule"}
          </span>
          {isNew && (
            <span className="whitespace-nowrap text-xs font-semibold text-accent">New</span>
          )}
          {n.acknowledged && (
            <span className="whitespace-nowrap text-xs text-success">Acknowledged</span>
          )}
          <span className="ml-auto shrink-0 text-xs text-text-faint">
            {formatEventTime(n.clock)}
          </span>
        </div>
        <p className="truncate text-sm font-semibold">{n.hostname}</p>
        <p className="truncate text-xs text-text-muted">{n.name}</p>
        {n.source === "zabbix" && !n.acknowledged && (
          <Button
            variant="outline"
            size="sm"
            disabled={isAcking}
            onClick={async () => {
              setAckingId(n.id);
              await onAcknowledge(n.id);
              setAckingId(null);
            }}
            className="mt-2 h-6 px-2 text-[0.6875rem]"
          >
            {isAcking ? "Acknowledging…" : "Acknowledge"}
          </Button>
        )}
      </div>
    </RowShell>
  );
};

const ProblemRow = ({
  p,
  ackingId,
  onClose,
  router,
  onAcknowledge,
  setAckingId,
  setAckError,
}: {
  p: Problem;
  ackingId: string | null;
  onClose: () => void;
  router: ReturnType<typeof useRouter>;
  onAcknowledge: (id: string) => Promise<void>;
  setAckingId: (id: string | null) => void;
  setAckError: (msg: string | null) => void;
}) => {
  const sev = getSev(p.severity);
  const isAcking = ackingId === p.eventid;
  return (
    <RowShell
      onClick={() => {
        onClose();
        router.push(`/problems?host=${encodeURIComponent(p.hostname)}`);
      }}
    >
      <span
        className="mt-1.5 size-2 shrink-0 rounded-full"
        style={{ backgroundColor: sev.color }}
      />
      <div className="min-w-0 flex-1">
        <div className="mb-0.5 flex items-center gap-2">
          <span className="whitespace-nowrap text-xs font-semibold">{sev.label}</span>
          <span
            className={cn(
              "whitespace-nowrap text-xs",
              p.acknowledged ? "text-success" : "text-text-muted",
            )}
          >
            {p.acknowledged ? "Acknowledged" : "Unacknowledged"}
          </span>
          <span className="ml-auto shrink-0 text-xs tabular-nums text-text-faint">
            {formatEventTime(p.clock)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <MonitorDot className="size-3.5 shrink-0 text-text-faint" />
          <p className="truncate text-sm font-semibold">{p.hostname}</p>
        </div>
        <p className="truncate text-xs text-text-muted">{p.name}</p>
        {!p.acknowledged && (
          <Button
            variant="outline"
            size="sm"
            disabled={isAcking}
            onClick={async (e) => {
              e.stopPropagation();
              setAckingId(p.eventid);
              setAckError(null);
              try {
                await onAcknowledge(p.eventid);
              } catch (err) {
                setAckError(err instanceof Error ? err.message : "Failed to acknowledge");
              } finally {
                setAckingId(null);
              }
            }}
            className="mt-2 h-6 px-2 text-[0.6875rem]"
          >
            {isAcking ? "Acknowledging…" : "Acknowledge"}
          </Button>
        )}
      </div>
    </RowShell>
  );
};

const SkeletonRows = ({ count }: { count: number }) => (
  <div className="flex flex-col gap-2 p-4">
    {[...new Array(count)].map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: skeleton
      <div key={i} className="h-16 animate-pulse rounded-[var(--radius-sm)] bg-surface-raised" />
    ))}
  </div>
);

const EmptyState = ({ icon, label }: { icon: React.ReactNode; label: string }) => (
  <div className="flex flex-col items-center gap-2 py-16 text-center">
    {icon}
    <p className="text-sm text-text-muted">{label}</p>
  </div>
);

export const NotificationCenter = ({
  open,
  onClose,
  history,
  problems,
  lastReadClock,
  clearedBefore,
  onMarkAllRead,
  onClearHistory,
  onRefresh,
  onAcknowledge,
  onOpenSettings,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  history: StoredNotif[];
  problems: Problem[];
  lastReadClock: number;
  clearedBefore: number;
  onMarkAllRead: () => void;
  onClearHistory: () => void;
  onRefresh: () => void;
  onAcknowledge: (id: string) => Promise<void>;
  onOpenSettings: () => void;
  loading: boolean;
}) => {
  const router = useRouter();
  const [tab, setTab] = useState<"activity" | "problems">("activity");
  const [ackingId, setAckingId] = useState<string | null>(null);
  const [ackError, setAckError] = useState<string | null>(null);

  const visibleHistory = history.filter((n) => n.clock > clearedBefore);
  const unreadEvents = visibleHistory.filter((n) => n.clock > lastReadClock);

  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          onClose();
        }
      }}
    >
      <SheetContent side="right" className="flex w-[420px] max-w-[92vw] flex-col gap-0 p-0">
        <SheetTitle className="sr-only">Notifications</SheetTitle>

        <div className="flex shrink-0 items-center gap-1 border-b border-border py-3.5 pl-4 pr-11">
          <Bell className="mr-1 size-4 shrink-0 text-text-faint" />
          <p className="flex-1 truncate text-sm font-bold">Notifications</p>
          {unreadEvents.length > 0 && (
            <Badge variant="danger" className="mr-1 shrink-0">
              {unreadEvents.length} new
            </Badge>
          )}
          <IconAction label="Refresh" onClick={onRefresh} disabled={loading}>
            <RefreshCw className={cn("size-3.5", loading && "animate-spin")} />
          </IconAction>
          <IconAction
            label="Mark all as read"
            onClick={onMarkAllRead}
            disabled={unreadEvents.length === 0}
          >
            <Mail className="size-3.5" />
          </IconAction>
          <IconAction
            label="Clear alert history"
            onClick={onClearHistory}
            disabled={visibleHistory.length === 0}
          >
            <Trash2 className="size-3.5" />
          </IconAction>
          <IconAction label="Notification settings" onClick={onOpenSettings}>
            <SlidersHorizontal className="size-3.5" />
          </IconAction>
        </div>

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as typeof tab)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <TabsList className="shrink-0 px-4">
            <TabsTrigger value="activity" className="gap-1.5">
              Activity
              {visibleHistory.length > 0 && (
                <Badge variant="neutral">{visibleHistory.length}</Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="problems" className="gap-1.5">
              Active problems
              {problems.length > 0 && <Badge variant="danger">{problems.length}</Badge>}
            </TabsTrigger>
          </TabsList>

          {tab === "activity" && (
            <div className="ov-scrollbar min-h-0 flex-1 overflow-y-auto">
              {loading ? (
                <SkeletonRows count={4} />
              ) : visibleHistory.length === 0 ? (
                <EmptyState
                  icon={<Inbox className="size-9 text-text-faint" />}
                  label="No notifications yet"
                />
              ) : (
                visibleHistory.map((n) => (
                  <HistoryItemRow
                    key={n.id}
                    n={n}
                    lastReadClock={lastReadClock}
                    ackingId={ackingId}
                    onAcknowledge={onAcknowledge}
                    setAckingId={setAckingId}
                  />
                ))
              )}
            </div>
          )}

          {tab === "problems" && (
            <div className="ov-scrollbar min-h-0 flex-1 overflow-y-auto">
              {ackError && (
                <div className="mx-4 mt-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-danger/40 bg-danger-soft px-3 py-2 text-xs text-danger">
                  <span className="flex-1">{ackError}</span>
                  <button
                    type="button"
                    aria-label="Dismiss error"
                    onClick={() => setAckError(null)}
                    className="shrink-0 cursor-pointer hover:opacity-70"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}
              {loading ? (
                <SkeletonRows count={3} />
              ) : problems.length === 0 ? (
                <EmptyState
                  icon={<AlertTriangle className="size-9 text-text-faint" />}
                  label="No active Zabbix problems"
                />
              ) : (
                problems.map((p) => (
                  <ProblemRow
                    key={p.eventid}
                    p={p}
                    ackingId={ackingId}
                    onClose={onClose}
                    router={router}
                    onAcknowledge={onAcknowledge}
                    setAckingId={setAckingId}
                    setAckError={setAckError}
                  />
                ))
              )}
            </div>
          )}
        </Tabs>

        <div className="shrink-0 border-t border-border px-4 py-2">
          <p className="text-[0.65rem] text-text-faint">
            {tab === "activity"
              ? `${visibleHistory.length} notification${visibleHistory.length !== 1 ? "s" : ""} · Zabbix problems + alert rules`
              : `${problems.length} active problem${problems.length !== 1 ? "s" : ""} · from Zabbix triggers`}
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
};
