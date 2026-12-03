"use client";
import { cn } from "@/lib/utils";

export const StatusRow = ({
  label,
  ok,
  loading,
}: {
  label: string;
  ok: boolean;
  loading: boolean;
}) => (
  <div className="flex items-center justify-between">
    <span className="text-sm text-text-muted">{label}</span>
    {loading ? (
      <div className="h-4 w-16 animate-pulse rounded bg-surface-raised" />
    ) : (
      <div className="flex items-center gap-1.5">
        <span className={cn("size-[7px] rounded-full", ok ? "bg-success" : "bg-danger")} />
        <span className={cn("text-xs font-medium", ok ? "text-text-muted" : "text-danger")}>
          {ok ? "Operational" : "Down"}
        </span>
      </div>
    )}
  </div>
);
