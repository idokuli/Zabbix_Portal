"use client";
import { Info, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export type IntroConcept = { slug: string; title: string; text: string };

// The small "i" button that brings a dismissed SectionIntro back.
export const SectionIntroButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
      >
        <Info className="size-4" />
      </button>
    </TooltipTrigger>
    <TooltipContent>{label}</TooltipContent>
  </Tooltip>
);

// A dismissible box that explains each page of a section in plain words and marks the one
// you are on. Concepts are listed in the same order as the left menu.
export const SectionIntro = ({
  title,
  lead,
  concepts,
  current,
  onDismiss,
}: {
  title: string;
  lead: string;
  concepts: IntroConcept[];
  current: string;
  onDismiss: () => void;
}) => (
  <div className="mb-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4">
    <div className="flex items-start gap-3">
      <Info className="mt-0.5 size-4 shrink-0 text-text-faint" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-text">{title}</p>
        <p className="mt-1 text-sm text-text-muted">{lead}</p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {concepts.map((c) => (
            <div
              key={c.slug}
              className={cn(
                "rounded-[var(--radius-md)] border p-3",
                c.slug === current ? "border-border-strong bg-surface-raised" : "border-border",
              )}
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-text">
                {c.title}
                {c.slug === current && (
                  <span className="text-xs font-normal text-text-faint">you are here</span>
                )}
              </p>
              <p className="mt-1 text-sm text-text-muted">{c.text}</p>
            </div>
          ))}
        </div>
      </div>
      <button
        type="button"
        aria-label="Hide explanation"
        onClick={onDismiss}
        className="shrink-0 cursor-pointer rounded p-1 text-text-faint hover:text-text"
      >
        <X className="size-4" />
      </button>
    </div>
  </div>
);
