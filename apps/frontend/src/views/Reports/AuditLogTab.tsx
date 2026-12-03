"use client";
import { FileClock, Loader2, RefreshCw } from "lucide-react";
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
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { downloadCsv } from "../../app/csv";
import { ExportCsvButton, fmtTs, ReportDetailDrawer, TimeBar } from "./shared";
import { useReportLoader } from "./useReportLoader";

export const AuditLogTab = () => {
  const [hours, setHours] = useState(24);
  const [data, setData] = useState<
    Array<{
      auditid: string;
      username: string;
      clock: number;
      action: string;
      resourcetype: string;
      resourcename: string;
      ip: string;
      details: string;
    }>
  >([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const load = useCallback(
    (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      api
        .getAuditLog({ limit: 200, hours })
        .then((r) => setData(r.entries))
        .catch((err: unknown) => {
          console.error("Failed to load audit log:", err);
        })
        .finally(() => setLoading(false));
    },
    [hours],
  );
  useReportLoader(load);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? data.filter((e) =>
          [e.username, e.action, e.resourcetype, e.resourcename, e.ip].some((f) =>
            (f ?? "").toLowerCase().includes(q),
          ),
        )
      : data;
  }, [data, search]);

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Audit Log"
        description="Track configuration changes and user activity across the Zabbix server."
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search audit log"
          placeholder="Search user, action, resource…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[260px]"
        />
        <TimeBar hours={hours} onChange={setHours} />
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
              `audit-log-last-${hours}h.csv`,
              ["Time", "User", "Action", "Resource type", "Resource", "IP", "Details"],
              visible.map((e) => [
                fmtTs(e.clock),
                e.username,
                e.action,
                e.resourcetype,
                e.resourcename,
                e.ip,
                e.details,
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
            <TableHead className="w-[120px]">User</TableHead>
            <TableHead className="w-[90px]">Action</TableHead>
            <TableHead className="w-[130px]">Resource type</TableHead>
            <TableHead>Resource</TableHead>
            <TableHead className="w-[120px]">IP</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && !loading && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={6} className="py-3 text-sm text-text-faint">
                {data.length === 0
                  ? "No audit entries in this window."
                  : "No entries match the search."}
              </TableCell>
            </TableRow>
          )}
          {visible.map((e) => (
            <TableRow
              key={e.auditid}
              onClick={() => setSelectedId(e.auditid)}
              className="cursor-pointer"
            >
              <TableCell className="whitespace-nowrap font-mono text-xs text-text-muted">
                {fmtTs(e.clock)}
              </TableCell>
              <TableCell className="text-sm font-medium text-text">{e.username || "—"}</TableCell>
              <TableCell>
                <Badge variant="neutral">{e.action}</Badge>
              </TableCell>
              <TableCell className="text-sm text-text-muted">{e.resourcetype}</TableCell>
              <TableCell className="max-w-[280px] truncate text-sm text-text">
                {e.resourcename || "—"}
              </TableCell>
              <TableCell className="font-mono text-xs text-text-faint">{e.ip || "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ReportDetailDrawer
        item={data.find((e) => e.auditid === selectedId) ?? null}
        onClose={() => setSelectedId(null)}
        icon={<FileClock className="size-[18px] text-accent" />}
        title={(e) => e.resourcename || e.action}
        badges={(e) => <Badge variant="neutral">{e.action}</Badge>}
        meta={(e) => <span className="font-mono text-xs text-text-muted">{fmtTs(e.clock)}</span>}
        rows={(e) => [
          ["User", e.username || "—"],
          ["Action", e.action],
          ["Resource type", e.resourcetype],
          ["Resource", e.resourcename || "—"],
          ["IP", e.ip || "—"],
          [
            "Details",
            <span key="details" className="break-all font-mono text-[0.72rem]">
              {e.details || "—"}
            </span>,
          ],
        ]}
      />
    </div>
  );
};
