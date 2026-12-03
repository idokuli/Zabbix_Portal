"use client";
import { Loader2, RefreshCw } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { downloadCsv } from "../../app/csv";
import { ExportCsvButton, fmtTs, TimeBar } from "./shared";
import { useReportLoader } from "./useReportLoader";

const ACTION_VARIANT: Record<string, "success" | "info" | "danger" | "neutral"> = {
  create: "success",
  update: "info",
  delete: "danger",
};

export const PortalActionsTab = () => {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState<
    Array<{
      id: number;
      username: string;
      method: string;
      path: string;
      action: string;
      status_code: number;
      ip: string;
      clock: number;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [failedOnly, setFailedOnly] = useState(false);

  const load = useCallback(
    (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      api
        .getPortalActions({ limit: 200, hours })
        .then((r) => setData(r.entries))
        .catch((err: unknown) => {
          console.error("Failed to load portal action log:", err);
        })
        .finally(() => setLoading(false));
    },
    [hours],
  );
  useReportLoader(load);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.filter(
      (e) =>
        (!failedOnly || e.status_code >= 400) &&
        (!q ||
          [e.username, e.action, e.method, e.path, e.ip].some((f) =>
            (f ?? "").toLowerCase().includes(q),
          )),
    );
  }, [data, search, failedOnly]);

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Portal Actions"
        description="Who did what inside the portal, correctly attributed to the real logged-in user. Unlike the Zabbix Audit Log, every write to Zabbix goes through one shared service account, so Zabbix's own log can't show this."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search portal actions"
          placeholder="Search user, action, endpoint…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[260px]"
        />
        <TimeBar hours={hours} onChange={setHours} />
        <Button
          variant={failedOnly ? "default" : "outline"}
          size="sm"
          onClick={() => setFailedOnly((v) => !v)}
          aria-pressed={failedOnly}
          className="normal-case"
        >
          Refused / failed only
        </Button>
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
              `portal-actions-last-${hours}h.csv`,
              ["Time", "User", "Action", "Method", "Path", "Status", "IP"],
              visible.map((e) => [
                fmtTs(e.clock),
                e.username,
                e.action,
                e.method,
                e.path,
                e.status_code,
                e.ip,
              ]),
            )
          }
        />
        {loading && <Loader2 className="size-4 animate-spin text-text-faint" />}
        <Badge variant="neutral">{visible.length} entries</Badge>
        {data.length >= 200 && (
          <span className="text-xs text-text-muted">
            Showing the newest 200 — narrow the time range for older ones.
          </span>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-[140px]">Time</TableHead>
            <TableHead className="w-[130px]">User</TableHead>
            <TableHead className="w-[90px]">Action</TableHead>
            <TableHead>Endpoint</TableHead>
            <TableHead className="w-[90px]">Status</TableHead>
            <TableHead className="w-[120px]">IP</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && !loading && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-3 text-sm text-text-faint">
                {data.length === 0 ? "No portal actions in this window." : "No entries match."}
              </TableCell>
            </TableRow>
          )}
          {visible.map((e) => (
            <TableRow key={e.id}>
              <TableCell className="whitespace-nowrap font-mono text-xs text-text-muted">
                {fmtTs(e.clock)}
              </TableCell>
              <TableCell className="text-sm font-medium text-text">{e.username || "—"}</TableCell>
              <TableCell>
                <Badge variant={ACTION_VARIANT[e.action] ?? "neutral"}>{e.action}</Badge>
              </TableCell>
              <TableCell className="truncate font-mono text-sm text-text">
                {e.method} {e.path}
              </TableCell>
              <TableCell
                className={cn(
                  "font-mono text-xs",
                  e.status_code >= 400 ? "text-danger" : "text-text-faint",
                )}
              >
                {e.status_code}
              </TableCell>
              <TableCell className="font-mono text-xs text-text-faint">{e.ip || "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
