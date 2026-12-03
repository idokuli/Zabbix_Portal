"use client";
import { Download } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DetailDrawer, DetailDrawerBody, DetailDrawerHeader } from "@/components/ui/detail-drawer";

export { fmtTs } from "../../app/utils";

export const ExportCsvButton = ({
  onExport,
  disabled,
}: {
  onExport: () => void;
  disabled?: boolean;
}) => (
  <Button
    variant="outline"
    size="sm"
    onClick={onExport}
    disabled={disabled}
    className="normal-case"
    aria-label="Export to CSV"
  >
    <Download className="size-4" />
    Export CSV
  </Button>
);

export const TIME_OPTS = [
  { label: "1h", hours: 1 },
  { label: "6h", hours: 6 },
  { label: "24h", hours: 24 },
  { label: "7d", hours: 168 },
  { label: "30d", hours: 720 },
];

export const TimeBar = ({ hours, onChange }: { hours: number; onChange: (h: number) => void }) => (
  <div className="flex gap-1">
    {TIME_OPTS.map((o) => (
      <Button
        key={o.label}
        size="sm"
        variant={hours === o.hours ? "default" : "outline"}
        onClick={() => onChange(o.hours)}
        className="h-8 min-w-10 px-2 normal-case"
      >
        {o.label}
      </Button>
    ))}
  </div>
);

// Label/value pairs in a fixed-width-label grid — the detail panel content
// shared by every expandable report row (Top Triggers, Audit Log, Action
// Log, Availability).
export const DetailGrid = ({ rows }: { rows: Array<[string, ReactNode]> }) => (
  <div className="grid grid-cols-[140px_1fr] gap-x-3 gap-y-1">
    {rows.map(([label, value]) => (
      <div className="contents" key={label}>
        <span className="self-center text-xs font-semibold text-text-muted">{label}</span>
        <span className="text-[0.78rem] text-text">{value}</span>
      </div>
    ))}
  </div>
);

// The "view details" slide-out shared by every report tab's clickable row
// (Top Triggers, Audit Log, Action Log, Availability) — same DetailDrawer
// shell used by Hosts/Problems/Items/Triggers, with just a DetailGrid body.
// Generic over the row's own data shape so each tab only has to describe how
// to render its row, not re-derive the drawer scaffolding.
export const ReportDetailDrawer = <T,>({
  item,
  onClose,
  title,
  icon,
  badges,
  meta,
  rows,
}: {
  item: T | null;
  onClose: () => void;
  title: (item: T) => ReactNode;
  icon?: ReactNode;
  badges?: (item: T) => ReactNode;
  meta?: (item: T) => ReactNode;
  rows: (item: T) => Array<[string, ReactNode]>;
}) => (
  <DetailDrawer open={!!item} onOpenChange={(v) => !v && onClose()}>
    {item && (
      <>
        <DetailDrawerHeader
          icon={icon}
          title={title(item)}
          badges={badges?.(item)}
          meta={meta?.(item)}
          onClose={onClose}
        />
        <DetailDrawerBody>
          <DetailGrid rows={rows(item)} />
        </DetailDrawerBody>
      </>
    )}
  </DetailDrawer>
);
