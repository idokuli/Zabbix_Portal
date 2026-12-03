"use client";
import { Lock, Plus, RefreshCw, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Toast, type ToastState } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { api, type UserRow } from "../../app/api";
import type { PortalRole, PortalRolesResponse } from "../../app/api/portalRoles";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { useAuth, useCan } from "../../app/context/AuthContext";
import { CreateRoleWizard } from "./CreateRoleWizard";
import { type Draft, draftFromRole, RoleEditor } from "./RoleEditor";
import { RoleMembers } from "./RoleMembers";

const RoleListItem = ({
  role,
  active,
  onSelect,
}: {
  role: PortalRole;
  active: boolean;
  onSelect: () => void;
}) => (
  <button
    type="button"
    onClick={onSelect}
    aria-current={active}
    className={cn(
      "flex w-full cursor-pointer items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-sm transition-colors",
      active
        ? "bg-surface-raised font-medium text-text"
        : "text-text-muted hover:bg-surface-raised/60",
    )}
  >
    {role.builtin && <Lock className="size-3 shrink-0 text-text-faint" />}
    <span className="min-w-0 flex-1 truncate">{role.name}</span>
    {role.users + role.teams > 0 && (
      <span className="text-xs tabular-nums text-text-faint" title="People and teams using it">
        {role.users + role.teams}
      </span>
    )}
  </button>
);

const RoleList = ({
  roles,
  selected,
  canCreate,
  onSelect,
  onNew,
}: {
  roles: PortalRole[];
  selected: string;
  canCreate: boolean;
  onSelect: (key: string) => void;
  onNew: () => void;
}) => {
  const custom = roles.filter((r) => !r.builtin);
  return (
    <aside className="flex w-full shrink-0 flex-col gap-4 md:w-60">
      {canCreate && (
        <Button size="sm" className="normal-case" onClick={onNew}>
          <Plus className="size-4" />
          New role
        </Button>
      )}
      <div>
        <p className="mb-1 px-2.5 text-xs font-semibold text-text-muted">Custom roles</p>
        {custom.length === 0 ? (
          <p className="px-2.5 text-xs text-text-faint">None yet.</p>
        ) : (
          custom.map((r) => (
            <RoleListItem
              key={r.key}
              role={r}
              active={selected === r.key}
              onSelect={() => onSelect(r.key)}
            />
          ))
        )}
      </div>
      <div>
        <p className="mb-1 px-2.5 text-xs font-semibold text-text-muted">Built-in</p>
        {roles
          .filter((r) => r.builtin)
          .map((r) => (
            <RoleListItem
              key={r.key}
              role={r}
              active={selected === r.key}
              onSelect={() => onSelect(r.key)}
            />
          ))}
      </div>
    </aside>
  );
};

export const Roles = () => {
  const can = useCan();
  const { user: me } = useAuth();
  const isRoot = !!me?.roles?.includes("root");
  // Everyone listed here is someone you may manage; null when you can't view users at all.
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [data, setData] = useState<PortalRolesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("operator");
  const [draft, setDraft] = useState<Draft>(draftFromRole(null));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });

  const say = useCallback(
    (message: string, severity: "success" | "error") => setToast({ open: true, message, severity }),
    [],
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api.listPortalRoles());
      setUsers(can("users.manage") ? (await api.listUsers()).users : null);
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setLoading(false);
    }
  }, [say, can]);

  useEffect(() => {
    void load();
  }, [load]);

  const roles = data?.roles ?? [];
  const role = useMemo(() => roles.find((r) => r.key === selected) ?? null, [roles, selected]);
  const mine = useMemo(() => new Set(data?.my_permissions ?? []), [data]);

  // Reset the form when a different role is opened or the saved role itself changes. Keyed on the
  // role's content, not its identity, so reloading after adding or removing people doesn't throw
  // away switches you've flipped but not saved yet.
  const roleSignature = role
    ? `${role.name}|${role.description}|${role.permissions.join(",")}`
    : "";
  // biome-ignore lint/correctness/useExhaustiveDependencies: roleSignature stands in for `role`
  useEffect(() => {
    setDraft(draftFromRole(role));
  }, [selected, roleSignature]);

  const select = (key: string) => setSelected(key);

  const save = async () => {
    if (!role) {
      return;
    }
    setSaving(true);
    try {
      const res = await api.updatePortalRole(role.key, {
        name: draft.name.trim(),
        description: draft.description.trim(),
        permissions: [...draft.permissions],
      });
      say(res.message, "success");
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSaving(false);
    }
  };

  // Used by the New role wizard: true closes it, false keeps it open with everything typed.
  const createRole = async (body: {
    name: string;
    description: string;
    permissions: string[];
  }): Promise<boolean> => {
    try {
      const res = await api.createPortalRole(body);
      say(res.message, "success");
      setSelected(res.key);
      await load();
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), "error");
      return false;
    }
  };

  const remove = async () => {
    if (!role) {
      return;
    }
    try {
      const res = await api.deletePortalRole(role.key);
      say(res.message, "success");
      setConfirmDelete(false);
      setSelected("operator");
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), "error");
      setConfirmDelete(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="m-0 flex items-center gap-2 text-xl font-semibold tracking-tight text-text">
            <ShieldCheck className="size-5 text-text-faint" />
            Roles and permissions
          </h1>
          <p className="mt-0.5 max-w-2xl text-sm text-text-muted">
            A role is a set of permissions. Create your own roles, then give them to people under
            Portal users. You can only give a role permissions you hold yourself, so nobody can use
            a role to get more access than they have.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="normal-case"
        >
          <RefreshCw className={cn("size-4", loading && "animate-spin")} />
          Refresh
        </Button>
      </div>

      {!data ? (
        <p className="py-10 text-center text-sm text-text-muted">
          {loading ? "Loading roles…" : "Roles couldn't be loaded."}
        </p>
      ) : (
        <div className="flex flex-col gap-5 md:flex-row md:items-start">
          <RoleList
            roles={roles}
            selected={selected}
            canCreate={can("roles.manage")}
            onSelect={select}
            onNew={() => setCreateOpen(true)}
          />
          {role ? (
            <RoleEditor
              role={role}
              draft={draft}
              setDraft={setDraft}
              catalog={data.permissions}
              mine={mine}
              members={
                users ? (
                  <RoleMembers
                    role={role}
                    users={users}
                    isRoot={isRoot}
                    onChanged={load}
                    say={say}
                  />
                ) : undefined
              }
              saving={saving}
              onSave={() => void save()}
              onDiscard={() => setDraft(draftFromRole(role))}
              onDelete={() => setConfirmDelete(true)}
            />
          ) : (
            <p className="text-sm text-text-muted">Pick a role on the left.</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs text-text-muted">
        <Badge variant="neutral">Read access needs no permission</Badge>
        <span>
          Everyone signed in can read what their team's scope shows; permissions are only for
          changing things (and for seeing every team or the audit logs).
        </span>
      </div>

      {data && (
        <CreateRoleWizard
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          catalog={data.permissions}
          roles={roles}
          mine={mine}
          onCreate={createRole}
        />
      )}

      <ConfirmDelete
        open={confirmDelete}
        name={role?.name ?? ""}
        description="Nobody uses this role, so deleting it changes no one's access. This can't be undone."
        onConfirm={() => void remove()}
        onClose={() => setConfirmDelete(false)}
      />
      <Toast state={toast} onClose={() => setToast((t) => ({ ...t, open: false }))} />
    </div>
  );
};
