"use client";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { useCallback, useMemo, useState } from "react";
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
import { api } from "../../app/api";
import { TabHeader } from "../../app/components/TabHeader";
import { downloadCsv } from "../../app/csv";
import { SEVERITIES } from "../../app/severity";
import { ExportCsvButton, fmtTs, ReportDetailDrawer, TimeBar } from "./shared";
import { useReportLoader } from "./useReportLoader";

const SEV_COLORS: Record<number, string> = Object.fromEntries(
  SEVERITIES.map((s) => [s.value, s.color]),
);

export const TopTriggersTab = () => {
  const [hours, setHours] = useState(24);
  const [severityMin, setSeverityMin] = useState(0);
  const [data, setData] = useState<
    Array<{
      triggerid: string;
      description: string;
      priority: number;
      severity_label: string;
      lastchange: number;
      value: number;
      problem_count: number;
      last_fired: number;
      hosts: Array<{ host: string }>;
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
        .getTopTriggers({ limit: 100, severity_min: severityMin, hours })
        .then((r) => setData(r.triggers))
        .catch((err: unknown) => {
          console.error("Failed to load top triggers:", err);
        })
        .finally(() => setLoading(false));
    },
    [hours, severityMin],
  );
  useReportLoader(load);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? data.filter(
          (t) =>
            t.description.toLowerCase().includes(q) ||
            t.hosts.some((h) => h.host.toLowerCase().includes(q)),
        )
      : data;
  }, [data, search]);

  return (
    <div className="flex flex-col gap-4">
      <TabHeader
        title="Top Triggers"
        description="Triggers ranked by how many times they went into a problem state in the selected window. A trigger that fired often but has recovered still counts."
        count={loading ? undefined : visible.length}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search triggers"
          placeholder="Search trigger or host…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-[240px]"
        />
        <TimeBar hours={hours} onChange={setHours} />
        <Select value={String(severityMin)} onValueChange={(v) => setSeverityMin(Number(v))}>
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Min severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="0">All</SelectItem>
            <SelectItem value="2">Low+</SelectItem>
            <SelectItem value="3">Medium+</SelectItem>
            <SelectItem value="4">High+</SelectItem>
            <SelectItem value="5">Critical only</SelectItem>
          </SelectContent>
        </Select>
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
              `top-triggers-last-${hours}h.csv`,
              ["Trigger", "Host", "Severity", "Problems", "Last fired", "Currently"],
              visible.map((t) => [
                t.description,
                t.hosts.map((h) => h.host).join(", "),
                t.severity_label,
                t.problem_count,
                fmtTs(t.last_fired),
                t.value === 1 ? "Problem" : "OK",
              ]),
            )
          }
        />
        {loading && <Loader2 className="size-4 animate-spin text-text-faint" />}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Trigger</TableHead>
            <TableHead>Host</TableHead>
            <TableHead className="w-[100px]">Severity</TableHead>
            <TableHead className="w-[90px]">Problems</TableHead>
            <TableHead className="w-[160px]">Last fired</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.length === 0 && !loading && (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={5} className="py-3 text-sm text-text-faint">
                {data.length === 0
                  ? "No trigger went into a problem state in this window."
                  : "No triggers match the search."}
              </TableCell>
            </TableRow>
          )}
          {visible.map((t) => (
            <TableRow
              key={t.triggerid}
              onClick={() => setSelectedId(t.triggerid)}
              className="cursor-pointer"
            >
              <TableCell className="text-sm text-text">{t.description}</TableCell>
              <TableCell className="text-sm text-text-muted">
                {t.hosts.map((h) => h.host).join(", ")}
              </TableCell>
              <TableCell>
                <Badge
                  variant="neutral"
                  className="border-0"
                  style={{
                    color: SEV_COLORS[t.priority],
                    backgroundColor: `${SEV_COLORS[t.priority]}18`,
                  }}
                >
                  {t.severity_label}
                </Badge>
              </TableCell>
              <TableCell className="text-sm font-semibold tabular-nums text-text">
                {t.problem_count}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm text-text-muted">
                {fmtTs(t.last_fired)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <ReportDetailDrawer
        item={data.find((t) => t.triggerid === selectedId) ?? null}
        onClose={() => setSelectedId(null)}
        icon={<TriangleAlert className="size-[18px] text-accent" />}
        title={(t) => t.description}
        badges={(t) => (
          <Badge
            variant="neutral"
            className="border-0"
            style={{
              color: SEV_COLORS[t.priority],
              backgroundColor: `${SEV_COLORS[t.priority]}18`,
            }}
          >
            {t.severity_label}
          </Badge>
        )}
        rows={(t) => [
          ["Trigger ID", t.triggerid],
          ["Severity", t.severity_label],
          ["All hosts", t.hosts.map((h) => h.host).join(", ") || "—"],
          ["Problems in window", String(t.problem_count)],
          ["Last fired", fmtTs(t.last_fired)],
          ["Right now", t.value === 1 ? "In problem state" : "OK"],
        ]}
      />
    </div>
  );
};
