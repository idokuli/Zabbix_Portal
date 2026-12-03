import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TickerStat = { label: string; value: ReactNode; href?: string; tone?: string };

// Mono readout line — the new-system equivalent of the old MUI `StatTicker`
// (`src/app/components/StatTicker.tsx`, kept as-is for still-MUI pages like
// Teams). Same instrument-panel language as Overview's EstateTicker.
export const StatTicker = ({ stats, className }: { stats: TickerStat[]; className?: string }) => (
  <div
    className={cn(
      "mb-4 flex flex-wrap items-center overflow-hidden rounded-[var(--radius-lg)] border border-border [&>a:not(:first-child)]:border-l [&>a:not(:first-child)]:border-border [&>div:not(:first-child)]:border-l [&>div:not(:first-child)]:border-border",
      className,
    )}
  >
    {stats.map((s) => {
      const content = (
        <>
          <span className="text-xs font-semibold text-text-muted">{s.label}</span>
          <span className={cn("font-mono text-[0.8125rem] font-semibold", s.tone ?? "text-text")}>
            {s.value}
          </span>
        </>
      );
      const itemClass = "flex items-baseline gap-1.5 whitespace-nowrap px-3.5 py-2.5";
      return s.href ? (
        <Link key={s.label} href={s.href} className={cn(itemClass, "hover:bg-surface-raised")}>
          {content}
        </Link>
      ) : (
        <div key={s.label} className={itemClass}>
          {content}
        </div>
      );
    })}
  </div>
);
