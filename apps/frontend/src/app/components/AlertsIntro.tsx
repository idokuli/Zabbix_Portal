"use client";
import { Info, X } from "lucide-react";
import Link from "next/link";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useDismissible } from "./useDismissible";

// Shared by every page that shows the box, so dismissing it once hides it everywhere.
export const useAlertsIntro = () => useDismissible("alertsIntroDismissed");

export const AlertsIntroButton = ({ onClick }: { onClick: () => void }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <button
        type="button"
        aria-label="How alerting works"
        onClick={onClick}
        className="cursor-pointer rounded p-1 text-text-muted hover:text-text"
      >
        <Info className="size-4" />
      </button>
    </TooltipTrigger>
    <TooltipContent>How alerting works</TooltipContent>
  </Tooltip>
);

type Current = "rules" | "actions";

const Part = ({
  title,
  href,
  here,
  children,
}: {
  title: string;
  href: string;
  here: boolean;
  children: React.ReactNode;
}) => (
  <div
    className={cn(
      "rounded-[var(--radius-md)] border p-3",
      here ? "border-border-strong bg-surface-raised" : "border-border",
    )}
  >
    <p className="flex items-center gap-2 text-sm font-semibold text-text">
      {here ? (
        title
      ) : (
        <Link href={href} className="hover:underline">
          {title}
        </Link>
      )}
      {here && <span className="text-xs font-normal text-text-faint">you are here</span>}
    </p>
    <p className="mt-1 text-sm text-text-muted">{children}</p>
  </div>
);

export const AlertsIntro = ({
  current,
  onDismiss,
}: {
  current: Current;
  onDismiss: () => void;
}) => (
  <div className="mb-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4">
    <div className="flex items-start gap-3">
      <Info className="mt-0.5 size-4 shrink-0 text-text-faint" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-text">How alerting works here</p>
        <p className="mt-1 text-sm text-text-muted">
          Three separate things can tell you something is wrong. They don't depend on each other.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <Part title="Triggers" href="/triggers" here={false}>
            Zabbix watches items and decides when something is wrong, and how serious it is.
          </Part>
          <Part title="Alert rules" href="/alerts/rules" here={current === "rules"}>
            Simple threshold checks run by this portal. When one fires you get a notification, popup
            and sound in the browser — no email or scripts. They're usually set at a lower threshold
            than the trigger, as an early warning before it fires.
          </Part>
          <Part
            title="Zabbix actions"
            href="/alerts/actions/trigger-actions"
            here={current === "actions"}
          >
            What Zabbix itself does about a problem: send email, SMS or chat messages, run a script,
            escalate to someone else.
          </Part>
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
