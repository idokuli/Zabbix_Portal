"use client";
import type { AlertEvent } from "../../app/api";
import { formatTime } from "../../app/datetime";

export const AlertEventRow = ({ event }: { event: AlertEvent }) => (
  <div className="flex items-center gap-2.5 border-border py-2 not-last:border-b">
    <span className="size-2 shrink-0 rounded-full bg-warning" />
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-medium text-text">{event.item_name}</p>
      <p className="text-xs text-text-muted">
        {event.hostname} · {event.operator}
        {event.threshold}
      </p>
    </div>
    <span className="shrink-0 text-xs text-text-faint">{formatTime(event.fired_at)}</span>
  </div>
);
