import { apiFetch } from "./fetch";

export type PermissionDef = { key: string; label: string; group: string; description: string };

export type PortalRole = {
  key: string;
  name: string;
  description: string;
  builtin: boolean;
  permissions: string[];
  users: number;
  teams: number;
  created_by_name: string | null;
  /** The caller may change or delete this role. */
  can_edit: boolean;
  /** The caller holds every permission in this role, so may give it to someone. */
  can_assign: boolean;
};

export type PortalRolesResponse = {
  permissions: PermissionDef[];
  my_permissions: string[];
  roles: PortalRole[];
};

export type PortalRoleBody = { name: string; description: string; permissions: string[] };

const json = (method: string, body: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export const portalRolesApi = {
  listPortalRoles: () => apiFetch<PortalRolesResponse>("/portal-roles"),
  createPortalRole: (body: PortalRoleBody) =>
    apiFetch<{ key: string; message: string }>("/portal-roles", json("POST", body)),
  updatePortalRole: (key: string, body: PortalRoleBody) =>
    apiFetch<{ message: string }>(`/portal-roles/${encodeURIComponent(key)}`, json("PUT", body)),
  addPortalRoleMembers: (key: string, userIds: number[]) =>
    apiFetch<{ changed: number; message: string }>(
      `/portal-roles/${encodeURIComponent(key)}/members`,
      json("POST", { user_ids: userIds }),
    ),
  removePortalRoleMember: (key: string, userId: number) =>
    apiFetch<{ message: string }>(`/portal-roles/${encodeURIComponent(key)}/members/${userId}`, {
      method: "DELETE",
    }),
  deletePortalRole: (key: string) =>
    apiFetch<{ message: string }>(`/portal-roles/${encodeURIComponent(key)}`, {
      method: "DELETE",
    }),
};
