"use client";
import { useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import type { PortalRole } from "../../app/api/portalRoles";
import { ROLE_OPTIONS } from "./shared";

// Hierarchy from lowest to highest (auditor is standalone — not part of the chain)
const ROLE_HIERARCHY = ["member", "operator", "team_lead"] as const;

const cascadeSelect = (current: string[], clicked: string): string[] => {
  const idx = (ROLE_HIERARCHY as readonly string[]).indexOf(clicked);
  if (idx === -1) {
    // auditor: simple toggle, no cascade
    return current.includes(clicked) ? current.filter((r) => r !== clicked) : [...current, clicked];
  }
  if (current.includes(clicked)) {
    // Unchecking: remove this role + all lower (reverse the cascade)
    const toRemove = new Set((ROLE_HIERARCHY as readonly string[]).slice(0, idx + 1));
    const afterRemoval = current.filter((r) => !toRemove.has(r));
    // Also drop any higher hierarchy roles whose prerequisites were just removed
    return afterRemoval.filter((r) => {
      const rIdx = (ROLE_HIERARCHY as readonly string[]).indexOf(r);
      if (rIdx === -1) {
        return true; // root / auditor are unaffected
      }
      return (ROLE_HIERARCHY as readonly string[])
        .slice(0, rIdx)
        .every((p) => afterRemoval.includes(p));
    });
  }
  // Checking: add this role AND all lower roles
  const toAdd = (ROLE_HIERARCHY as readonly string[]).slice(0, idx + 1);
  return [...new Set([...current, ...toAdd])];
};

const isInherited = (role: string, selected: string[]): boolean => {
  const idx = (ROLE_HIERARCHY as readonly string[]).indexOf(role);
  if (idx === -1 || idx === ROLE_HIERARCHY.length - 1) {
    return false;
  }
  return (ROLE_HIERARCHY as readonly string[]).slice(idx + 1).some((r) => selected.includes(r));
};

// A custom role is a plain toggle. You can only hand out a role whose permissions you hold; one
// you can't give is still listed (so you can see it) and can be removed but not added. The label
// is tied to the Checkbox by id because Biome can't see through the custom Checkbox component.
const CustomRoleRow = ({
  role,
  checked,
  onToggle,
}: {
  role: PortalRole;
  checked: boolean;
  onToggle: () => void;
}) => {
  const id = useId();
  const blocked = !(checked || role.can_assign);
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex items-start gap-3 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors",
        blocked ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-surface-raised/60",
        checked ? "border-accent bg-accent-soft" : "border-border",
      )}
      title={blocked ? "It has permissions you don't hold yourself" : undefined}
    >
      <Checkbox
        id={id}
        checked={checked}
        disabled={blocked}
        onCheckedChange={onToggle}
        className="mt-0.5"
      />
      <div className="flex-1">
        <span className="text-sm font-semibold leading-tight">{role.name}</span>
        <p className="text-xs leading-relaxed text-text-muted">
          {role.description || `${role.permissions.length} permissions`}
        </p>
      </div>
    </label>
  );
};

export const RolePicker = ({
  selected,
  onChange,
  customRoles = [],
}: {
  selected: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
  /** Roles made on the Roles page. Each is a plain toggle: they don't inherit from each other. */
  customRoles?: PortalRole[];
}) => {
  const toggleRole = (value: string) => onChange((prev) => cascadeSelect(prev, value));
  const toggleCustom = (key: string) =>
    onChange((prev) => (prev.includes(key) ? prev.filter((r) => r !== key) : [...prev, key]));

  return (
    <div className="flex flex-col gap-1.5">
      {ROLE_OPTIONS.map((r) => {
        const checked = selected.includes(r.value);
        const inherited = isInherited(r.value, selected);
        return (
          // biome-ignore lint/a11y/useSemanticElements: wraps a real Checkbox <button> — a <button> can't nest inside another <button> (invalid HTML, breaks hydration); the Checkbox itself stays the real keyboard-operable control, this just extends its hit target to the whole row
          <div
            key={r.value}
            role="button"
            tabIndex={0}
            onClick={() => toggleRole(r.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleRole(r.value);
              }
            }}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-[var(--radius-sm)] border px-3 py-2 text-left transition-colors",
              !checked && "border-border hover:bg-surface-raised/60",
            )}
            style={
              checked ? { borderColor: `${r.color}55`, backgroundColor: `${r.color}12` } : undefined
            }
          >
            <Checkbox
              checked={checked}
              className="mt-0.5"
              style={
                checked
                  ? ({ borderColor: r.color, backgroundColor: r.color } as React.CSSProperties)
                  : undefined
              }
            />
            <div className="flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="text-sm font-semibold leading-tight"
                  style={{ color: checked ? r.color : undefined }}
                >
                  {r.label}
                </span>
                {inherited && (
                  <span className="text-[0.6rem] font-medium opacity-70" style={{ color: r.color }}>
                    inherited
                  </span>
                )}
              </div>
              <p className="text-xs leading-relaxed text-text-muted">{r.description}</p>
            </div>
          </div>
        );
      })}
      {customRoles.length > 0 && (
        <>
          <p className="mt-1 text-xs font-medium text-text-muted">Custom roles</p>
          {customRoles.map((r) => (
            <CustomRoleRow
              key={r.key}
              role={r}
              checked={selected.includes(r.key)}
              onToggle={() => toggleCustom(r.key)}
            />
          ))}
        </>
      )}
    </div>
  );
};
