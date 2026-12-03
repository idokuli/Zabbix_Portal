"use client";
import { Check, ChevronDown, Loader2 } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type ComboboxOption = { value: string; label: string };

// Single-select with a search box — Radix Select has no filtering, which is
// unusable for long host lists.
export const Combobox = ({
  options,
  value,
  onChange,
  placeholder = "Select…",
  loading = false,
  disabled = false,
  className,
  "aria-label": ariaLabel,
}: {
  options: ComboboxOption[];
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const visible = query
    ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : options;
  const selected = options.find((o) => o.value === value);

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setQuery("");
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          disabled={disabled || loading}
          className={cn(
            "flex h-9 w-full cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-3 text-left text-sm text-text outline-none transition-colors focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          {loading && <Loader2 className="size-3.5 shrink-0 animate-spin text-text-faint" />}
          <span className={cn("min-w-0 flex-1 truncate", !selected && "text-text-faint")}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown className="size-4 shrink-0 text-text-faint" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-64 w-[--radix-popover-trigger-width] overflow-y-auto p-1"
      >
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search…"
          aria-label="Search options"
          className="mb-1 h-8 w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2 text-sm outline-none focus:border-accent"
        />
        {visible.length === 0 && <p className="px-2 py-2 text-sm text-text-muted">No matches</p>}
        {visible.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => {
              onChange(o.value);
              setOpen(false);
            }}
            className="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-sm hover:bg-surface-raised"
          >
            <Check
              className={cn("size-3.5 shrink-0 text-accent", o.value === value ? "" : "invisible")}
            />
            <span className="truncate">{o.label}</span>
          </button>
        ))}
      </PopoverContent>
    </Popover>
  );
};
