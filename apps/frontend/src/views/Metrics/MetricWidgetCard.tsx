"use client";
import { GripVertical, SlidersHorizontal, X } from "lucide-react";
import { useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { AlertEvent, MetricWidgetConfig } from "../../app/api";
import { ItemChart } from "./ItemChart";
import { MetricConfigDialog } from "./MetricConfigDialog";
import { PERIOD_OPTIONS } from "./shared";

export const MetricWidgetCard = ({
  widget,
  onRemove,
  onUpdate,
  alertEvents = [],
}: {
  widget: MetricWidgetConfig;
  onRemove: () => void;
  onUpdate: (updates: Partial<MetricWidgetConfig>) => void;
  alertEvents?: AlertEvent[];
}) => {
  const periodOption = PERIOD_OPTIONS[widget.periodIdx] ?? PERIOD_OPTIONS[5];
  const [configOpen, setConfigOpen] = useState(false);
  const displayTitle = widget.customTitle ?? widget.itemName;

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
      <div className="flex shrink-0 items-center px-2 pt-2">
        <button
          type="button"
          className="drag-handle flex min-w-0 flex-1 cursor-grab items-center gap-1.5 px-1 py-1 text-left active:cursor-grabbing"
          aria-label="Drag to reposition widget"
        >
          <GripVertical className="size-3.5 shrink-0 text-text-faint" />
          <span className="min-w-0 flex-1">
            <span
              className="block truncate text-[0.8125rem] font-semibold text-text"
              title={displayTitle}
            >
              {displayTitle}
            </span>
            <span className="block truncate text-xs leading-tight text-text-muted">
              {widget.hostname}
            </span>
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-0.5">
          <Select
            value={String(widget.periodIdx)}
            onValueChange={(v) => onUpdate({ periodIdx: Number(v) })}
          >
            <SelectTrigger
              aria-label="Time range"
              className="h-7 w-[68px] gap-1 border-0 bg-transparent px-2 text-xs text-text-muted"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((opt, i) => (
                <SelectItem key={opt.label} value={String(i)} className="text-xs">
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Configure metric"
                onClick={() => setConfigOpen(true)}
                className="cursor-pointer rounded p-1.5 text-text-faint opacity-0 transition-opacity hover:text-text focus-visible:opacity-100 group-hover:opacity-100"
              >
                <SlidersHorizontal className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Configure metric</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Remove widget"
                onClick={onRemove}
                className="cursor-pointer rounded p-1.5 text-text-faint opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Remove widget</TooltipContent>
          </Tooltip>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3 pt-1">
        <ItemChart
          key={widget.itemid}
          itemid={widget.itemid}
          minutes={periodOption.minutes}
          alertEvents={alertEvents}
          lineColor={widget.lineColor}
          onPeriodChange={(delta) =>
            onUpdate({
              periodIdx: Math.max(0, Math.min(PERIOD_OPTIONS.length - 1, widget.periodIdx + delta)),
            })
          }
        />
      </div>

      <MetricConfigDialog
        open={configOpen}
        widget={widget}
        onClose={() => setConfigOpen(false)}
        onSave={(updates) => onUpdate(updates)}
      />
    </div>
  );
};
