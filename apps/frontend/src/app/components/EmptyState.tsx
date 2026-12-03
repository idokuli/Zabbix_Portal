"use client";

import type { ReactNode } from "react";

export const EmptyState = ({
  icon,
  title,
  description,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
}) => (
  <div className="flex flex-1 flex-col items-center justify-center gap-1 py-8 text-text-faint">
    {icon}
    <p className="text-sm font-medium text-text-muted">{title}</p>
    {description && <p className="text-xs text-text-faint">{description}</p>}
  </div>
);
