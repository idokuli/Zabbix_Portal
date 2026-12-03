"use client";
import { useEffect } from "react";
import { cn } from "@/lib/utils";

export type ToastState = { open: boolean; message: string; severity: "success" | "error" };

// A single-toast-at-a-time notification, matching the pattern most views
// already used with MUI's Snackbar+Alert (local `{open, message, severity}`
// state) — swap the import, keep the same state shape, so migrating a view
// doesn't also require redesigning its toast plumbing.
export const Toast = ({
  state,
  onClose,
  durationMs = 3500,
}: {
  state: ToastState;
  onClose: () => void;
  durationMs?: number;
}) => {
  // biome-ignore lint/correctness/useExhaustiveDependencies: onClose intentionally excluded — including it would re-arm the timer every render if the caller doesn't memoize it
  useEffect(() => {
    if (!state.open) return;
    const timer = setTimeout(onClose, durationMs);
    return () => clearTimeout(timer);
  }, [state.open, state.message, durationMs]);

  if (!state.open) {
    return null;
  }

  return (
    <div
      className={cn(
        "fixed bottom-6 right-6 z-[2000] max-w-sm whitespace-pre-line rounded-[var(--radius-sm)] px-4 py-2.5 text-sm font-medium text-white shadow-2xl",
        state.severity === "success" ? "bg-success" : "bg-danger",
      )}
    >
      {state.message}
    </div>
  );
};
