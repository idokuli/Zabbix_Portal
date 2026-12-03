"use client";

import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";

// Section header: sentence-case title, optional count and spinner, muted
// description, right-aligned actions, closed by a hairline rule. Tabs must
// not repeat their own title in a toolbar row below — pass `count`/`actions`
// here instead.
export const TabHeader = ({
  title,
  description,
  count,
  loading = false,
  actions,
}: {
  title: string;
  description: string;
  count?: number;
  loading?: boolean;
  actions?: ReactNode;
}) => (
  <div className="mb-4 flex items-start gap-4 border-b border-border pb-3">
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <h2 className="m-0 text-base font-semibold text-text">{title}</h2>
        {loading ? (
          <Loader2 className="size-3.5 animate-spin text-text-faint" />
        ) : (
          count !== undefined && (
            <span className="rounded-full bg-surface-raised px-2 py-0.5 text-xs font-medium tabular-nums text-text-muted">
              {count}
            </span>
          )
        )}
      </div>
      <p className="m-0 mt-0.5 text-[0.8125rem] text-text-muted">{description}</p>
    </div>
    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
  </div>
);
