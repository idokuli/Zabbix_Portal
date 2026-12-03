"use client";
import { SEVERITIES } from "../../app/severity";

export type TriggerRow = {
  triggerid: string;
  description: string;
  expression: string;
  priority: number;
  status: number;
  value: number; // 0 = OK, 1 = PROBLEM
  lastchange: number; // unix timestamp of last state change
  tags?: Array<{ tag: string; value: string }>;
  dependencies?: string[];
  hostname?: string;
  hostAvailable?: string; // '0'=Unknown '1'=Available '2'=Unavailable
};

// Host-filter value meaning "every host", chosen on purpose. An empty selection means no host has
// been picked yet and nothing is loaded — fetching every host's triggers on entry made the page slow.
export const ALL_HOSTS = "__all__";

export const SEVERITY_CONFIG = SEVERITIES.map((s) => ({
  severity: s.value,
  label: s.label,
  color: s.color,
}));

export const timeAgo = (ts: number): string => {
  if (!ts) {
    return "never";
  }
  const secs = Math.floor(Date.now() / 1000) - ts;
  if (secs < 60) {
    return `${secs}s ago`;
  }
  if (secs < 3600) {
    return `${Math.floor(secs / 60)}m ago`;
  }
  if (secs < 86400) {
    return `${Math.floor(secs / 3600)}h ago`;
  }
  return `${Math.floor(secs / 86400)}d ago`;
};

export const SeverityChip = ({ priority }: { priority: number }) => {
  const cfg = SEVERITY_CONFIG.find((s) => s.severity === priority) ?? SEVERITY_CONFIG[0];
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: cfg.color }} />
      <span className="whitespace-nowrap text-xs font-medium text-text">{cfg.label}</span>
    </div>
  );
};

export const operators = [
  { value: ">", label: ">" },
  { value: ">=", label: ">=" },
  { value: "<", label: "<" },
  { value: "<=", label: "<=" },
  { value: "=", label: "=" },
  { value: "<>", label: "≠" },
];
