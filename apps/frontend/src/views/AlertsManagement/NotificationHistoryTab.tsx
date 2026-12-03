"use client";
import { RefreshCw } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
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
import { api } from "../../app/api";
import type { StoredNotif } from "../../app/api/types";
import { TabHeader } from "../../app/components/TabHeader";
import { formatDateTime } from "../../app/datetime";
import { severityOf } from "../../app/severity";
import { formatAge } from "../Metrics/shared";

const SEVERITY_OPTIONS = [
  { value: "5", label: "Disaster" },
  { value: "4", label: "High" },
  { value: "3", label: "Average" },
  { value: "2", label: "Warning" },
  { value: "1", label: "Information" },
  { value: "0", label: "Not classified" },
];

export const NotificationHistoryTab = () => {
  const [history, setHistory] = useState<StoredNotif[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState("");
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<"all" | "zabbix" | "rule">("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");

  const load = useCallback((silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    setFetchError("");
    api
      .getNotifHistory()
      .then((r) => setHistory(r.history))
      .catch((e) => setFetchError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = history.filter((n) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q || n.hostname.toLowerCase().includes(q) || n.name.toLowerCase().includes(q);
    const matchesSource = sourceFilter === "all" || n.source === sourceFilter;
    const matchesSeverity = severityFilter === "all" || n.severity === Number(severityFilter);
    return matchesSearch && matchesSource && matchesSeverity;
  });

  const now = Math.floor(Date.now() / 1000);

  return (
    <>
      <TabHeader
        title="Notification History"
        description="Full archive of the notifications shown in this portal (the bell). Records persist even after clearing the bell."
        count={history.length}
        loading={loading}
      />
      <p className="-mt-2 mb-4 text-xs text-text-muted">
        Looking for messages Zabbix sent by email, SMS or chat? Those are under{" "}
        <Link href="/reports/notifications" className="text-accent hover:underline">
          Reports → Notifications
        </Link>
        .
      </p>

      {fetchError && (
        <div className="mb-4 rounded-[var(--radius-md)] border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
          {fetchError}
        </div>
      )}

      <div className="mb-4 flex items-center gap-3">
        <Input
          placeholder="Search host or name…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="flex-1"
        />
        <Select
          value={sourceFilter}
          onValueChange={(v) => setSourceFilter(v as typeof sourceFilter)}
        >
          <SelectTrigger className="w-[150px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All sources</SelectItem>
            <SelectItem value="zabbix">Zabbix</SelectItem>
            <SelectItem value="rule">Alert rule</SelectItem>
          </SelectContent>
        </Select>
        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All severities</SelectItem>
            {SEVERITY_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[130px]">Time</TableHead>
            <TableHead className="w-[110px]">Severity</TableHead>
            <TableHead className="w-[160px]">Host</TableHead>
            <TableHead>Name</TableHead>
            <TableHead className="w-[100px]">Source</TableHead>
            <TableHead className="w-[110px]">Acknowledged</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {filtered.length === 0 && !loading ? (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-3 text-sm text-text-faint">
                {history.length === 0
                  ? "No notification history stored yet."
                  : "No notifications match the current filters."}
              </TableCell>
            </TableRow>
          ) : (
            filtered.map((n) => {
              const sev = severityOf(n.severity);
              return (
                <TableRow key={n.id}>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="cursor-default font-mono text-xs text-text-muted">
                          {formatAge(now - n.clock)} ago
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>{formatDateTime(n.clock)}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: sev.color }}
                      />
                      <span className="text-xs font-bold" style={{ color: sev.color }}>
                        {sev.label}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="truncate text-sm font-medium text-text">
                    {n.hostname || "—"}
                  </TableCell>
                  <TableCell className="text-sm text-text-muted">{n.name || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="neutral">
                      {n.source === "zabbix" ? "Zabbix" : "Alert rule"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <Badge variant={n.acknowledged ? "success" : "neutral"}>
                      {n.acknowledged ? "Yes" : "No"}
                    </Badge>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </>
  );
};
