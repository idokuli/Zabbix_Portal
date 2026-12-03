"use client";
import { Check, ChevronDown, X } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { Badge } from "./badge";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

export type MultiSelectOption = { value: string; label: string };

// Radix's Select has no built-in multi-value mode — this is the standard
// popover + checkable-list pattern used in place of it wherever a view needs
// to pick several host groups / tags / etc. at once.
export const MultiSelect = ({
  options,
  value,
  onChange,
  placeholder = "Select…",
  className,
}: {
  options: MultiSelectOption[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const visible = query
    ? options.filter((o) => o.label.toLowerCase().includes(query.toLowerCase()))
    : options;
  const toggle = (v: string) =>
    onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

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
          className={cn(
            "flex min-h-9 w-full cursor-pointer flex-wrap items-center gap-1 rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2 py-1 text-left text-sm text-text outline-none transition-colors focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent",
            className,
          )}
        >
          {value.length === 0 ? (
            <span className="px-1 text-text-faint">{placeholder}</span>
          ) : (
            value.map((v) => {
              const opt = options.find((o) => o.value === v);
              return (
                <Badge key={v} variant="neutral" className="gap-1 pr-1">
                  {opt?.label ?? v}
                  {/* biome-ignore lint/a11y/useSemanticElements: a real <button> can't nest inside the trigger's own <button> (invalid HTML, breaks hydration) — this keyboard-operable span stands in for it */}
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={`Remove ${opt?.label ?? v}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggle(v);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        e.stopPropagation();
                        toggle(v);
                      }
                    }}
                    className="cursor-pointer rounded-full hover:text-danger"
                  >
                    <X className="size-3" />
                  </span>
                </Badge>
              );
            })
          )}
          <ChevronDown className="ml-auto size-4 shrink-0 text-text-faint" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-64 w-[--radix-popover-trigger-width] overflow-y-auto p-1"
      >
        {options.length > 8 && (
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            aria-label="Search options"
            className="mb-1 h-8 w-full rounded-[var(--radius-sm)] border border-border-strong bg-surface px-2 text-sm outline-none focus:border-accent"
          />
        )}
        {visible.length === 0 && <p className="px-2 py-2 text-sm text-text-muted">No matches</p>}
        {visible.map((o) => {
          const checked = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => toggle(o.value)}
              className="flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-sm hover:bg-surface-raised"
            >
              <span
                className={cn(
                  "flex size-4 shrink-0 items-center justify-center rounded-[4px] border",
                  checked ? "border-accent bg-accent text-accent-fg" : "border-border-strong",
                )}
              >
                {checked && <Check className="size-3" />}
              </span>
              {o.label}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
};
