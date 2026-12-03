"use client";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { RESTRICTION_OPTIONS } from "./shared";

const SECTION_ORDER = ["Data Collection", "Monitoring"] as const;

export const RestrictionPicker = ({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
}) => {
  const toggle = (value: string) =>
    onChange((prev) => (prev.includes(value) ? prev.filter((r) => r !== value) : [...prev, value]));

  return (
    <div className="flex flex-col gap-3">
      {SECTION_ORDER.map((section) => (
        <div key={section}>
          <p className="mb-1 text-xs font-semibold text-text-muted">{section}</p>
          <div className="flex flex-col gap-1.5">
            {RESTRICTION_OPTIONS.filter((r) => r.section === section).map((r) => {
              const checked = selected.includes(r.value);
              return (
                // biome-ignore lint/a11y/useSemanticElements: wraps a real Checkbox <button> — a <button> can't nest inside another <button> (invalid HTML, breaks hydration); the Checkbox itself stays the real keyboard-operable control, this just extends its hit target to the whole row
                <div
                  key={r.value}
                  role="button"
                  tabIndex={0}
                  onClick={() => toggle(r.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(r.value);
                    }
                  }}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors",
                    checked
                      ? "border-danger/40 bg-danger-soft hover:border-danger/60"
                      : "border-border hover:bg-surface-raised/60",
                  )}
                >
                  <Checkbox
                    checked={checked}
                    className={cn("mt-0.5", checked && "border-danger bg-danger")}
                  />
                  <div className="flex-1">
                    <p
                      className={cn(
                        "text-sm font-semibold leading-tight",
                        checked ? "text-danger" : "text-text",
                      )}
                    >
                      Restrict {r.label}
                    </p>
                    <p className="text-xs leading-relaxed text-text-muted">{r.description}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
};
