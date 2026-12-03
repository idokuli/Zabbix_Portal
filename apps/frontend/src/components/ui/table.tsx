import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

// "Editorial" table: hairline dividers only, no outer border/card, no
// header shading — the table sits flat on the page canvas rather than in
// its own bordered box. The header row gets a full-strength bottom rule to
// separate it from data; data rows get a subtler one. Row padding is
// generous (py-4) rather than dense, matching the rest of this direction.
export const Table = ({ className, ...props }: HTMLAttributes<HTMLTableElement>) => (
  <div className="ov-scrollbar w-full overflow-auto">
    <table className={cn("w-full caption-bottom text-[0.8125rem]", className)} {...props} />
  </div>
);

export const TableHeader = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <thead className={className} {...props} />
);

export const TableBody = ({ className, ...props }: HTMLAttributes<HTMLTableSectionElement>) => (
  <tbody className={cn("[&_tr:last-child]:border-0", className)} {...props} />
);

export const TableRow = ({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) => (
  <tr
    className={cn(
      "border-b border-border/50 transition-colors hover:bg-surface-raised/50 data-[state=selected]:bg-accent-soft",
      className,
    )}
    {...props}
  />
);

export const TableHead = ({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) => (
  <th
    className={cn(
      "h-11 border-b border-border px-4 text-left align-middle text-xs font-medium text-text-muted",
      className,
    )}
    {...props}
  />
);

export const TableCell = ({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) => (
  <td
    className={cn("px-4 py-4 align-middle text-text [&:has([role=checkbox])]:pr-0", className)}
    {...props}
  />
);

export const TableCaption = ({ className, ...props }: HTMLAttributes<HTMLTableCaptionElement>) => (
  <caption className={cn("mt-3 text-xs text-text-muted", className)} {...props} />
);
