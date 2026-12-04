"use client";
import { useEffect, useId, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { api, type Team } from "../../app/api";

/** The team's own host group plus the groups linked to it. */
const useTeamGroupNames = (teamId: number | "", teams: Team[]): string[] => {
  const [linked, setLinked] = useState<{ teamId: number; groups: string[] } | null>(null);

  useEffect(() => {
    if (teamId === "") {
      return;
    }
    let cancelled = false;
    api
      .getTeamGroups(teamId)
      .then((r) => {
        if (!cancelled) {
          setLinked({ teamId, groups: r.groups });
        }
      })
      // The team's own group is still offered if the linked ones can't be loaded.
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [teamId]);

  const team = teams.find((t) => t.id === teamId);
  if (!team) {
    return [];
  }
  return [team.name, ...(linked?.teamId === team.id ? linked.groups : [])];
};

export const NotificationScopePicker = ({
  selected,
  onChange,
  teamId,
  teams,
}: {
  selected: string[];
  onChange: React.Dispatch<React.SetStateAction<string[]>>;
  teamId: number | "";
  teams: Team[];
}) => {
  const idPrefix = useId();
  const teamGroups = useTeamGroupNames(teamId, teams);
  // A saved group the current team doesn't have stays listed, so it can be unchecked.
  const options = [...new Set([...teamGroups, ...selected])];

  const toggle = (value: string) =>
    onChange((prev) => (prev.includes(value) ? prev.filter((g) => g !== value) : [...prev, value]));

  if (options.length === 0) {
    return (
      <p className="text-xs text-text-faint">
        Assign this user to a team first to pick from its host groups.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="divide-y divide-border rounded-[var(--radius-sm)] border border-border">
        {options.map((name, i) => (
          <label
            key={name}
            htmlFor={`${idPrefix}-${i}`}
            className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-text hover:bg-surface-raised/60"
          >
            <Checkbox
              id={`${idPrefix}-${i}`}
              checked={selected.includes(name)}
              onCheckedChange={() => toggle(name)}
            />
            {name}
          </label>
        ))}
      </div>
      <p className="text-xs text-text-muted">
        {selected.length === 0
          ? "Nothing checked: notified about every host group the user can see."
          : `Notified only about: ${selected.join(", ")}.`}
      </p>
    </div>
  );
};
