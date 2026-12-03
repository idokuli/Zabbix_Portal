"use client";
import { Loader2, X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTitle } from "./sheet";

// Shared shell for every "view details" slide-out across the app (Hosts,
// Problems, Reports, Items, ...) so they all read as the same component
// wearing different content, not a handful of one-off layouts. Structure is
// fixed: header (icon + title + badges + close), scrollable body of
// `DetailDrawerSection`s, optional sticky footer for quick actions.
export const DetailDrawer = ({
  open,
  onOpenChange,
  children,
  widthClassName = "w-[520px] max-w-[92vw]",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  widthClassName?: string;
}) => (
  <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" hideClose className={cn(widthClassName, "flex flex-col p-0")}>
      {children}
    </SheetContent>
  </Sheet>
);

export const DetailDrawerHeader = ({
  icon,
  title,
  badges,
  meta,
  onClose,
}: {
  icon?: ReactNode;
  title: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  onClose: () => void;
}) => (
  <div className="flex-shrink-0 border-b border-border px-5 pb-4 pt-5">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          {icon}
          <SheetTitle className="truncate text-base font-bold">{title}</SheetTitle>
          {badges}
        </div>
        {meta && <div className="flex flex-wrap items-center gap-3">{meta}</div>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="shrink-0 cursor-pointer text-text-faint hover:text-text"
      >
        <X className="size-[18px]" />
      </button>
    </div>
  </div>
);

export const DetailDrawerBody = ({
  children,
  loading,
}: {
  children: ReactNode;
  loading?: boolean;
}) => (
  <div className="ov-scrollbar flex-1 overflow-y-auto px-5 py-4">
    {loading ? (
      <div className="flex justify-center pt-8">
        <Loader2 className="size-7 animate-spin text-text-faint" />
      </div>
    ) : (
      <div className="flex flex-col gap-5">{children}</div>
    )}
  </div>
);

export const DetailDrawerSection = ({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) => (
  <div>
    <p className="mb-2 text-xs font-semibold text-text-muted">{label}</p>
    {children}
  </div>
);

export const DetailDrawerDivider = () => <div className="h-px bg-border" />;

export const DetailDrawerFooter = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-shrink-0 items-center gap-2 border-t border-border px-5 py-3">
    {children}
  </div>
);
