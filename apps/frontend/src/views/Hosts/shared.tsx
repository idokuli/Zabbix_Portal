"use client";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { HostInterface } from "../../app/api";

export const IFACE_BADGE: Record<string, string> = {
  "1": "ZBX",
  "2": "SNM",
  "3": "IPMI",
  "4": "JMX",
};

export const AVAIL_CONFIG: Record<
  string,
  { tone: "success" | "danger" | "neutral"; label: string }
> = {
  "1": { tone: "success", label: "Available" },
  "2": { tone: "danger", label: "Unavailable" },
  "0": { tone: "neutral", label: "Unknown" },
};

const TONE_CLASSES: Record<"success" | "danger" | "neutral", string> = {
  success: "bg-success-soft text-success",
  danger: "bg-danger-soft text-danger",
  neutral: "bg-surface-raised text-text-muted",
};

// Soft-tinted badge — a protocol/reachability tag, distinct from the plain
// dot+text pattern used for the Status column (see the G "minimal dot-status
// list" direction in the design canvas): this one carries a short code (ZBX,
// SNM, …) that a dot alone couldn't convey.
export const AvailabilityCell = ({ interfaces }: { interfaces?: HostInterface[] }) => {
  if (!interfaces || interfaces.length === 0) {
    return <span className="text-xs text-text-muted">—</span>;
  }
  const iface = interfaces.find((i) => i.type === "1") ?? interfaces[0];
  const badge = IFACE_BADGE[iface.type] ?? "N/A";
  const avail = AVAIL_CONFIG[iface.available] ?? AVAIL_CONFIG["0"];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-default select-none items-center justify-center rounded-[var(--radius-sm)] px-2 py-[3px] font-mono text-[0.65rem] font-bold tracking-wide",
            TONE_CLASSES[avail.tone],
          )}
        >
          {badge}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">{avail.label}</TooltipContent>
    </Tooltip>
  );
};

// Plain bold number, right-weighted — matches the G "minimal" table
// direction (no filled circular badge), still colour-coded by severity.
export const ProblemsCell = ({ count }: { count?: number }) => {
  if (!count) {
    return <span className="text-xs text-text-faint">—</span>;
  }
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "cursor-default text-sm font-extrabold",
            count >= 5 ? "text-danger" : "text-warning",
          )}
        >
          {count}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">
        {count} active problem{count !== 1 ? "s" : ""}
      </TooltipContent>
    </Tooltip>
  );
};
