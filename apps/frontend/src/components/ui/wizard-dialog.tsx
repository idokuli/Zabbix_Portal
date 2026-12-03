"use client";
import { Check, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "./dialog";

// Shared shell for every "create" form (host, item, trigger, user, role, team): a
// stepper in the header, the current step's fields on the left, and a live
// "You are about to create" summary on the right. Callers own the field state and
// validation; this component only owns layout, the stepper and the footer buttons.
// Build create forms from these exports rather than a bespoke Dialog layout.

export type WizardStep = { id: string; label: string };

const Stepper = ({
  steps,
  step,
  onStepChange,
}: {
  steps: WizardStep[];
  step: number;
  onStepChange: (next: number) => void;
}) => (
  <ol className="m-0 flex min-w-0 flex-1 list-none items-center justify-center gap-2.5 p-0 text-xs">
    {steps.map((s, i) => {
      const done = i < step;
      const current = i === step;
      return (
        <li key={s.id} className="flex items-center gap-2.5">
          {i > 0 && <span aria-hidden="true" className="h-px w-5 bg-border-strong sm:w-7" />}
          <button
            type="button"
            disabled={!done}
            onClick={() => onStepChange(i)}
            aria-current={current ? "step" : undefined}
            className={cn(
              "flex items-center gap-2 rounded disabled:cursor-default",
              done && "cursor-pointer text-text-muted hover:text-text",
              current && "font-semibold text-text",
              !(done || current) && "text-text-faint",
            )}
          >
            <span
              className={cn(
                "flex size-[22px] shrink-0 items-center justify-center rounded-full text-[11px]",
                done && "bg-border-strong text-text",
                current && "bg-accent text-accent-fg",
                !(done || current) && "border border-border-strong",
              )}
            >
              {done ? <Check className="size-3" strokeWidth={3} /> : i + 1}
            </span>
            <span className="hidden sm:inline">{s.label}</span>
          </button>
        </li>
      );
    })}
  </ol>
);

export const WizardDialog = ({
  open,
  onOpenChange,
  title,
  description,
  steps,
  step,
  onStepChange,
  canContinue,
  onSubmit,
  submitLabel,
  submitting = false,
  hidePrimary = false,
  cancelLabel = "Cancel",
  summary,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** Screen-reader description of the dialog. */
  description: string;
  steps: WizardStep[];
  step: number;
  onStepChange: (next: number) => void;
  /** Whether the current step is valid enough to move on (or, on the last step, to submit). */
  canContinue: boolean;
  onSubmit: () => void;
  submitLabel: string;
  submitting?: boolean;
  /** Hide Continue / the submit button on this step, for a step whose content has its own. */
  hidePrimary?: boolean;
  /** Label of the left-hand cancel button, e.g. "Close" once there is nothing left to cancel. */
  cancelLabel?: string;
  /** Content of the right-hand "You are about to create" panel. */
  summary: ReactNode;
  children: ReactNode;
}) => {
  const last = step === steps.length - 1;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showClose={false}
        // A stray click on the backdrop (or on a notification toast floating above the
        // dialog) must not throw away a half-filled form; Esc and the X still close it.
        onInteractOutside={(e) => e.preventDefault()}
        className="flex h-[600px] max-h-[88vh] w-[min(900px,94vw)] max-w-none flex-col gap-0 overflow-hidden p-0"
      >
        <DialogDescription className="sr-only">{description}</DialogDescription>
        <div className="flex items-center gap-4 border-b border-border px-6 py-4">
          <DialogTitle className="shrink-0">{title}</DialogTitle>
          <Stepper steps={steps} step={step} onStepChange={onStepChange} />
          <DialogClose
            aria-label="Close"
            className="cursor-pointer rounded p-1 text-text-faint transition-colors hover:text-text"
          >
            <X className="size-[18px]" />
          </DialogClose>
        </div>

        <div className="flex min-h-0 flex-1">
          <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto px-7 py-6">
            {children}
          </div>
          <aside
            aria-label="Summary"
            className="hidden w-[290px] shrink-0 flex-col gap-4 overflow-y-auto border-l border-border bg-sidebar px-5 py-6 md:flex"
          >
            <p className="text-[11px] text-text-faint">You are about to create</p>
            {summary}
          </aside>
        </div>

        <div className="flex items-center gap-2.5 border-t border-border px-6 py-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {cancelLabel}
          </Button>
          <span className="flex-1" />
          {step > 0 && (
            <Button variant="outline" onClick={() => onStepChange(step - 1)}>
              Back
            </Button>
          )}
          {hidePrimary ? null : last ? (
            <Button onClick={onSubmit} disabled={!canContinue || submitting}>
              {submitLabel}
            </Button>
          ) : (
            <Button onClick={() => onStepChange(step + 1)} disabled={!canContinue}>
              Continue
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** Heading + hint at the top of a step. */
export const WizardStepHeader = ({ title, hint }: { title: string; hint: string }) => (
  <div className="flex flex-col gap-1">
    <h2 className="m-0 text-lg font-semibold text-text">{title}</h2>
    <p className="m-0 text-[0.8125rem] text-text-muted">{hint}</p>
  </div>
);

/** Label + control + optional hint/error, the one field layout every wizard step uses. */
export const WizardField = ({
  label,
  htmlFor,
  hint,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}) => (
  <div className="flex flex-col gap-1.5">
    <label htmlFor={htmlFor} className="text-xs text-text-muted">
      {label}
    </label>
    {children}
    {error ? (
      <p className="m-0 text-xs text-danger">{error}</p>
    ) : (
      hint && <p className="m-0 text-xs text-text-faint">{hint}</p>
    )}
  </div>
);

/** Summary panel: the thing being created, big, with a secondary mono line. */
export const WizardSummaryTitle = ({
  title,
  detail,
  dot,
  dotColor,
}: {
  title: string;
  detail?: string;
  /** Status dot colour class, e.g. "bg-success". Omit for no dot. */
  dot?: string;
  /** Status dot as a raw CSS colour (e.g. a severity colour); wins over `dot`. */
  dotColor?: string;
}) => (
  <div className="flex flex-col gap-1 border-b border-border pb-4">
    <div className="flex items-center gap-2">
      {(dot || dotColor) && (
        <span
          className={cn("size-2 rounded-full", !dotColor && dot)}
          style={dotColor ? { backgroundColor: dotColor } : undefined}
        />
      )}
      <span className="truncate text-[0.9375rem] font-semibold text-text">{title}</span>
    </div>
    {detail && <span className="truncate font-mono text-xs text-text-muted">{detail}</span>}
  </div>
);

/** Pass/fail validation list pinned to the bottom of the summary panel. */
export const WizardChecks = ({ checks }: { checks: Array<{ ok: boolean; label: string }> }) => (
  <ul className="m-0 mt-auto flex list-none flex-col gap-2 p-0 text-xs text-text-muted">
    {checks.map((c) => (
      <li key={c.label} className="flex items-center gap-2">
        {c.ok ? (
          <Check className="size-3.5 shrink-0 text-success" strokeWidth={3} />
        ) : (
          <span className="flex size-3.5 shrink-0 items-center justify-center">
            <span className="size-1.5 rounded-full bg-border-strong" />
          </span>
        )}
        {c.label}
      </li>
    ))}
  </ul>
);
