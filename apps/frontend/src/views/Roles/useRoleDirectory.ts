"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";

const BUILTIN_LABELS: Record<string, string> = {
  root: "Root",
  team_lead: "Team Lead",
  operator: "Operator",
  member: "Member",
  auditor: "Auditor",
};

// Custom roles are stored by key (a slug); this turns a key into the name people chose, and
// lists the custom roles so pickers can offer them. Anyone who can't view roles just gets
// the built-in labels — the request is allowed to fail.
export const useRoleDirectory = () => {
  const [roles, setRoles] = useState<PortalRole[]>([]);
  const reload = useCallback(() => {
    api
      .listPortalRoles()
      .then((r) => setRoles(r.roles))
      .catch(() => setRoles([]));
  }, []);
  useEffect(reload, [reload]);

  const nameOf = useCallback(
    (key: string) =>
      BUILTIN_LABELS[key] ?? roles.find((r) => r.key === key)?.name ?? key.replaceAll("_", " "),
    [roles],
  );
  const customRoles = useMemo(() => roles.filter((r) => !r.builtin), [roles]);
  return { roles, customRoles, nameOf, reload };
};
