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
import type { AlertEvent, Problem, WidgetConfig } from "../../app/api";
import { ChartJsGraph } from "./ChartJsGraph";
import { GraphConfigDialog } from "./GraphConfigDialog";
import { PERIOD_OPTIONS } from "./shared";

export const WidgetCard = ({
  widget,
  onRemove,
  onUpdate,
  alertEvents = [],
  problems = [],
}: {
  widget: WidgetConfig;
  onRemove: () => void;
  onUpdate: (updates: Partial<WidgetConfig>) => void;
  alertEvents?: AlertEvent[];
  problems?: Problem[];
}) => {
  const periodOption = PERIOD_OPTIONS[widget.periodIdx] ?? PERIOD_OPTIONS[5];
  const [configOpen, setConfigOpen] = useState(false);
  const displayTitle = widget.customTitle ?? widget.graphName;

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
      {/* Drag zone is only the left side so the controls stay clickable */}
      <div className="flex shrink-0 items-center px-2 pt-2">
        <div className="drag-handle flex min-w-0 flex-1 cursor-grab items-center gap-1.5 px-1 py-1 active:cursor-grabbing">
          <GripVertical className="size-3.5 shrink-0 text-text-faint" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[0.8125rem] font-semibold text-text" title={displayTitle}>
              {displayTitle}
            </p>
            {widget.hostName && (
              <p className="truncate text-xs leading-tight text-text-muted">{widget.hostName}</p>
            )}
          </div>
        </div>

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
                aria-label="Configure graph"
                onClick={() => setConfigOpen(true)}
                className="cursor-pointer rounded p-1.5 text-text-faint opacity-0 transition-opacity hover:text-text focus-visible:opacity-100 group-hover:opacity-100"
              >
                <SlidersHorizontal className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Configure graph</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Remove graph"
                onClick={onRemove}
                className="cursor-pointer rounded p-1.5 text-text-faint opacity-0 transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Remove graph</TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden px-3 pb-3 pt-1">
        <ChartJsGraph
          key={widget.graphid}
          graphid={widget.graphid}
          minutes={periodOption.minutes}
          alertEvents={alertEvents}
          problems={problems}
          lineColor={widget.lineColor}
          onPeriodChange={(delta) =>
            onUpdate({
              periodIdx: Math.max(0, Math.min(PERIOD_OPTIONS.length - 1, widget.periodIdx + delta)),
            })
          }
        />
      </div>

      <GraphConfigDialog
        open={configOpen}
        widget={widget}
        onClose={() => setConfigOpen(false)}
        onSave={(updates) => onUpdate(updates)}
      />
    </div>
  );
};
