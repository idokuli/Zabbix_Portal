"use client";
import { Bell, RefreshCw, Terminal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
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
import { type AlertEvent, api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { useCan } from "../../app/context/AuthContext";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { downloadCsv } from "../../app/csv";
import { formatDateTime } from "../../app/datetime";
import { ExportCsvButton, ReportDetailDrawer } from "../Reports/shared";
import { formatAge, SEVERITY_CONFIG, SeverityChip } from "./shared";

const SkeletonRows = ({ rows, cols }: { rows: number; cols: number }) => (
  <>
    {Array.from({ length: rows }).map((_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: skeleton rows
      <TableRow key={i} className="hover:bg-transparent">
        {Array.from({ length: cols }).map((__, j) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: skeleton cells
          <TableCell key={j}>
            <div className="h-4 animate-pulse rounded bg-surface-raised" />
          </TableCell>
        ))}
      </TableRow>
    ))}
  </>
);

type ZabbixNotification = {
  alertid: string;
  clock: number;
  sendto: string;
  subject: string;
  status: number;
  status_label: string;
  error: string;
  username: string;
  media_type: string;
  message?: string;
  retries?: number;
  eventid?: string;
  alerttype?: number;
};

const isCommand = (n: ZabbixNotification) => n.alerttype === 1;

const notificationStatusVariant = (s: number) =>
  s === 1 ? "success" : s === 2 ? "danger" : "neutral";

const AgeCell = ({ clock }: { clock: number }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span className="cursor-default text-xs text-text-muted">
        {formatAge(Math.floor(Date.now() / 1000) - clock)} ago
      </span>
    </TooltipTrigger>
    <TooltipContent>{formatDateTime(clock)}</TooltipContent>
  </Tooltip>
);

const NotificationRow = ({ n, onClick }: { n: ZabbixNotification; onClick: () => void }) => (
  <TableRow className="cursor-pointer" onClick={onClick}>
    <TableCell>
      <AgeCell clock={n.clock} />
    </TableCell>
    <TableCell>
      <p className="flex items-center gap-1.5 text-accent">
        {isCommand(n) && (
          <Terminal className="size-3.5 shrink-0 text-text-muted" aria-label="Remote command" />
        )}
        {n.subject || (isCommand(n) ? "Remote command" : "—")}
      </p>
      {n.error && <p className="text-xs text-danger">{n.error}</p>}
    </TableCell>
    <TableCell className="max-w-[200px]">
      <Tooltip>
        <TooltipTrigger asChild>
          <p className="truncate">{n.sendto || "—"}</p>
        </TooltipTrigger>
        {n.sendto && <TooltipContent>{n.sendto}</TooltipContent>}
      </Tooltip>
    </TableCell>
    <TableCell>{n.username || "—"}</TableCell>
    <TableCell>{isCommand(n) ? "Remote command" : n.media_type || "—"}</TableCell>
    <TableCell>
      <Badge variant={notificationStatusVariant(n.status)}>{n.status_label}</Badge>
    </TableCell>
  </TableRow>
);

const PortalEventRow = ({ e, onClick }: { e: AlertEvent; onClick: () => void }) => {
  const sev = SEVERITY_CONFIG.find((s) => s.severity === e.severity) ?? SEVERITY_CONFIG[5];
  return (
    <TableRow className="cursor-pointer" onClick={onClick}>
      <TableCell>
        <SeverityChip severity={e.severity} />
      </TableCell>
      <TableCell className="font-medium text-accent">{e.hostname}</TableCell>
      <TableCell>{e.item_name}</TableCell>
      <TableCell className="font-mono text-xs">
        {e.operator} {e.threshold}
      </TableCell>
      <TableCell className="font-semibold" style={{ color: sev.color }}>
        {e.actual_value}
      </TableCell>
      <TableCell>
        <AgeCell clock={e.fired_at} />
      </TableCell>
    </TableRow>
  );
};

const NotificationStats = ({
  total,
  sent,
  failed,
  pending,
}: {
  total: number;
  sent: number;
  failed: number;
  pending: number;
}) => (
  <>
    <Badge variant="neutral">{total} total</Badge>
    {sent > 0 && <Badge variant="success">{sent} sent</Badge>}
    {failed > 0 && <Badge variant="danger">{failed} failed</Badge>}
    {pending > 0 && <Badge variant="warning">{pending} pending</Badge>}
  </>
);

export const NotificationsTab = () => {
  const tick = useRefreshTick();
  const router = useRouter();
  const can = useCan();
  // Remote commands and message bodies are Team Lead+ only on the backend as well.
  const isAdmin = can("reports.audit");
  const [search, setSearch] = useState("");
  const [showCommands, setShowCommands] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notifs, setNotifs] = useState<ZabbixNotification[]>([]);
  const [portalEvents, setPortalEvents] = useState<AlertEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [hours, setHours] = useState(24);
  const [statusFilter, setStatusFilter] = useState<number | "">("");

  const loadAll = useCallback(
    (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      setFetchError("");
      Promise.all([
        api.getNotificationHistory({
          hours,
          limit: 500,
          include_commands: isAdmin && showCommands,
        }),
        api.getAlertEvents(500),
      ])
        .then(([nr, ar]) => {
          setNotifs(nr.notifications);
          setPortalEvents(ar.events);
        })
        .catch((e) => setFetchError(e instanceof Error ? e.message : String(e)))
        .finally(() => setLoading(false));
    },
    [hours, isAdmin, showCommands],
  );

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void loadAll(true);
    }
  }, [tick]);

  const selected = notifs.find((n) => n.alertid === selectedId) ?? null;
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notifs.filter(
      (n) =>
        (statusFilter === "" || n.status === statusFilter) &&
        (!q ||
          [n.subject, n.sendto, n.username, n.media_type, n.error].some((f) =>
            (f ?? "").toLowerCase().includes(q),
          )),
    );
  }, [notifs, statusFilter, search]);

  const sentCount = notifs.filter((n) => n.status === 1).length;
  const failedCount = notifs.filter((n) => n.status === 2).length;
  const pendingCount = notifs.filter((n) => n.status === 0).length;

  return (
    <div>
      <TabHeader
        title="Notifications"
        description="Messages Zabbix sent through its media types (email, chat, SMS, webhook), whether they were delivered, and why one failed. Click a row for the full message."
      />
      {fetchError && (
        <div className="mb-4 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {fetchError}
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <h3 className="text-sm font-semibold text-text">Zabbix notification deliveries</h3>
        {!loading && (
          <NotificationStats
            total={notifs.length}
            sent={sentCount}
            failed={failedCount}
            pending={pendingCount}
          />
        )}
        <div className="flex-1" />
        <Input
          aria-label="Search notifications"
          placeholder="Search subject, recipient, user…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[240px]"
        />
        {isAdmin && (
          <Select
            value={showCommands ? "all" : "messages"}
            onValueChange={(v) => setShowCommands(v === "all")}
          >
            <SelectTrigger aria-label="Type" className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="messages">Messages only</SelectItem>
              <SelectItem value="all">Messages + remote commands</SelectItem>
            </SelectContent>
          </Select>
        )}
        <Select value={String(hours)} onValueChange={(v) => setHours(Number(v))}>
          <SelectTrigger aria-label="Period" className="w-[120px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">Last 1h</SelectItem>
            <SelectItem value="6">Last 6h</SelectItem>
            <SelectItem value="24">Last 24h</SelectItem>
            <SelectItem value="168">Last 7d</SelectItem>
            <SelectItem value="720">Last 30d</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={statusFilter === "" ? "all" : String(statusFilter)}
          onValueChange={(v) => setStatusFilter(v === "all" ? "" : Number(v))}
        >
          <SelectTrigger aria-label="Status" className="w-[130px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="1">Sent</SelectItem>
            <SelectItem value="2">Failed</SelectItem>
            <SelectItem value="0">Not sent</SelectItem>
          </SelectContent>
        </Select>
        <ExportCsvButton
          disabled={filtered.length === 0}
          onExport={() =>
            downloadCsv(
              `notifications-last-${hours}h.csv`,
              ["Time", "Subject", "Sent to", "User", "Media type", "Status", "Error"],
              filtered.map((n) => [
                formatDateTime(n.clock),
                n.subject,
                n.sendto,
                n.username,
                isCommand(n) ? "Remote command" : n.media_type,
                n.status_label,
                n.error,
              ]),
            )
          }
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label="Refresh"
              onClick={() => void loadAll()}
              disabled={loading}
              className="cursor-pointer rounded p-1.5 text-text-muted hover:text-text disabled:opacity-50"
            >
              <RefreshCw className="size-[18px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent>Refresh</TooltipContent>
        </Tooltip>
      </div>

      <div className="mb-8 overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[130px]">Time</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead className="w-[160px]">Sent to</TableHead>
              <TableHead className="w-[120px]">User</TableHead>
              <TableHead className="w-[120px]">Media type</TableHead>
              <TableHead className="w-[90px]">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <SkeletonRows rows={4} cols={6} />
            ) : filtered.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-8 text-center text-text-muted">
                  {notifs.length === 0
                    ? "No notification deliveries in this period"
                    : "No notifications match filters"}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((n) => (
                <NotificationRow key={n.alertid} n={n} onClick={() => setSelectedId(n.alertid)} />
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <ReportDetailDrawer
        item={selected}
        onClose={() => setSelectedId(null)}
        icon={
          selected && isCommand(selected) ? (
            <Terminal className="size-[18px] text-accent" />
          ) : (
            <Bell className="size-[18px] text-accent" />
          )
        }
        title={(n) => n.subject || (isCommand(n) ? "Remote command" : "Notification")}
        badges={(n) => (
          <Badge variant={notificationStatusVariant(n.status)}>{n.status_label}</Badge>
        )}
        meta={(n) => (
          <span className="font-mono text-xs text-text-muted">{formatDateTime(n.clock)}</span>
        )}
        rows={(n) => [
          ["Type", isCommand(n) ? "Remote command" : "Message"],
          ["Status", n.status_label],
          ["Sent to", n.sendto || "—"],
          ["User", n.username || "—"],
          ["Media type", isCommand(n) ? "—" : n.media_type || "—"],
          ["Retries", String(n.retries ?? 0)],
          ...(n.error
            ? ([
                [
                  "Error",
                  <span key="e" className="break-all text-danger">
                    {n.error}
                  </span>,
                ],
              ] as Array<[string, React.ReactNode]>)
            : []),
          ...(n.message
            ? ([
                [
                  isCommand(n) ? "Command" : "Message",
                  <span key="m" className="whitespace-pre-wrap break-words">
                    {n.message}
                  </span>,
                ],
              ] as Array<[string, React.ReactNode]>)
            : []),
          ...(n.eventid
            ? ([
                [
                  "Problem",
                  <button
                    key="p"
                    type="button"
                    onClick={() => router.push("/problems")}
                    className="cursor-pointer text-accent hover:underline"
                  >
                    Open problems
                  </button>,
                ],
              ] as Array<[string, React.ReactNode]>)
            : []),
        ]}
      />

      <div className="mb-3 flex items-center gap-3">
        <h3 className="text-sm font-semibold text-text">Portal alert events</h3>
        {!loading && <Badge variant="neutral">{portalEvents.length}</Badge>}
        <span className="text-xs text-text-muted">
          Custom threshold rules defined in Alert Rules
        </span>
      </div>
      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[110px]">Severity</TableHead>
              <TableHead className="w-[150px]">Host</TableHead>
              <TableHead>Item</TableHead>
              <TableHead className="w-[120px]">Condition</TableHead>
              <TableHead className="w-[90px]">Value</TableHead>
              <TableHead className="w-[100px]">Fired</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <SkeletonRows rows={3} cols={6} />
            ) : portalEvents.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={6} className="py-8 text-center text-text-muted">
                  No portal alert events
                </TableCell>
              </TableRow>
            ) : (
              portalEvents.map((e) => (
                <PortalEventRow
                  key={e.id}
                  e={e}
                  onClick={() => router.push(`/problems?host=${encodeURIComponent(e.hostname)}`)}
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
};
