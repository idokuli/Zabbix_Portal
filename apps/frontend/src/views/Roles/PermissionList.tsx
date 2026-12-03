"use client";
import { Lock } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { PermissionDef } from "../../app/api/portalRoles";

// The catalog arrives as a flat list; the page shows it grouped, in the backend's order.
export const groupPermissions = (catalog: PermissionDef[]) => {
  const groups: Array<{ name: string; items: PermissionDef[] }> = [];
  for (const p of catalog) {
    const group = groups.find((g) => g.name === p.group);
    if (group) {
      group.items.push(p);
    } else {
      groups.push({ name: p.group, items: [p] });
    }
  }
  return groups;
};

const PermissionRow = ({
  permission,
  on,
  disabled,
  lockedReason,
  onToggle,
}: {
  permission: PermissionDef;
  on: boolean;
  disabled: boolean;
  /** Why the switch can't be used, shown as a tooltip; omitted for a plain read-only view. */
  lockedReason?: string;
  onToggle: (next: boolean) => void;
}) => {
  const control = (
    <Switch
      aria-label={permission.label}
      checked={on}
      disabled={disabled}
      onCheckedChange={onToggle}
    />
  );
  return (
    <div className="flex items-center gap-3 border-t border-border/50 py-2.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm font-medium", on ? "text-text" : "text-text-muted")}>
          {permission.label}
          {lockedReason && !on && <Lock className="ml-1.5 inline size-3 text-text-faint" />}
        </p>
        <p className="text-xs text-text-muted">{permission.description}</p>
      </div>
      {lockedReason ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>{control}</span>
          </TooltipTrigger>
          <TooltipContent>{lockedReason}</TooltipContent>
        </Tooltip>
      ) : (
        control
      )}
    </div>
  );
};

export const PermissionList = ({
  catalog,
  selected,
  editable,
  mine,
  onChange,
}: {
  catalog: PermissionDef[];
  selected: Set<string>;
  /** False for built-in roles and roles you can't change: switches are shown but fixed. */
  editable: boolean;
  /** Permissions the signed-in user holds; they can only switch on what they have themselves. */
  mine: Set<string>;
  onChange: (next: Set<string>) => void;
}) => {
  const set = (key: string, on: boolean) => {
    const next = new Set(selected);
    if (on) {
      next.add(key);
    } else {
      next.delete(key);
    }
    onChange(next);
  };
  const setGroup = (items: PermissionDef[], on: boolean) => {
    const next = new Set(selected);
    for (const p of items) {
      if (!mine.has(p.key)) {
        continue;
      }
      if (on) {
        next.add(p.key);
      } else {
        next.delete(p.key);
      }
    }
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-5">
      {groupPermissions(catalog).map((g) => (
        <section key={g.name}>
          <div className="mb-1 flex items-center gap-3">
            <h3 className="text-xs font-semibold text-text-muted">{g.name}</h3>
            {editable && (
              <span className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setGroup(g.items, true)}
                  className="cursor-pointer text-accent hover:underline"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setGroup(g.items, false)}
                  className="cursor-pointer text-accent hover:underline"
                >
                  None
                </button>
              </span>
            )}
          </div>
          {g.items.map((p) => {
            const lacks = editable && !mine.has(p.key);
            return (
              <PermissionRow
                key={p.key}
                permission={p}
                on={selected.has(p.key)}
                disabled={!editable || lacks}
                lockedReason={lacks ? "You can only give permissions you hold yourself" : undefined}
                onToggle={(on) => set(p.key, on)}
              />
            );
          })}
        </section>
      ))}
    </div>
  );
};
