"use client";
import { KeyRound, Pencil, Plus, RefreshCw, Trash2, Users2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Toast, type ToastState } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { api, type Team, type UserRow } from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { useAuth } from "../../app/context/AuthContext";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { useSync } from "../../app/context/SyncContext";
import { useRoleDirectory } from "../Roles/useRoleDirectory";
import { CreateUserWizard } from "./CreateUserWizard";
import { PasswordField, TeamSelect } from "./fields";
import { NotificationScopePicker } from "./NotificationScopePicker";
import { RestrictionPicker } from "./RestrictionPicker";
import { RolePicker } from "./RolePicker";
import {
  avatarColor,
  canManageUser,
  RESTRICTION_OPTIONS,
  ROLE_OPTIONS,
  userInitials,
} from "./shared";
import { UsersIntro, UsersIntroButton, useUsersIntro } from "./UsersIntro";

const roleColorHex = (r: string) => ROLE_OPTIONS.find((o) => o.value === r)?.color ?? "#7D8590";

const userSourceLabel = (source: UserRow["source"]) =>
  source === "ldap" ? "LDAP" : source === "zabbix" ? "Zabbix" : "Local";

// What deleting really does depends on where the account came from; the backend also removes
// the matching Zabbix user for every source (sync_bot.delete_user).
const deleteWarning = (u: UserRow): string => {
  const base =
    "This cannot be undone. Their matching Zabbix account is deleted too, and they lose all access to the portal.";
  if (u.source === "ldap") {
    return `${base} They are recreated automatically the next time they sign in with LDAP, as a new account without the roles and team you set here.`;
  }
  return base;
};

const restrictionLabel = (value: string) =>
  RESTRICTION_OPTIONS.find((o) => o.value === value)?.label ?? value;

const UserRowItem = ({
  u,
  nameOf,
  isSelf,
  canManage,
  onEdit,
  onResetPassword,
  onDeleteRequest,
}: {
  u: UserRow;
  nameOf: (role: string) => string;
  isSelf: boolean;
  canManage: boolean;
  onEdit: (u: UserRow) => void;
  onResetPassword: (u: UserRow) => void;
  onDeleteRequest: (u: UserRow) => void;
}) => {
  const displayLabel = u.display_name?.trim() || u.username;
  return (
    <AccordionItem
      value={String(u.id)}
      className="rounded-none border-x-0 border-b border-t-0 first:border-t"
    >
      <AccordionTrigger className="rounded-none px-4 py-3 hover:no-underline">
        <div className="flex flex-1 items-center gap-3 text-left">
          <Avatar className="size-9 shrink-0 border-0">
            <AvatarFallback
              className="text-xs font-semibold text-white"
              style={{ backgroundColor: avatarColor(u.username) }}
            >
              {userInitials(displayLabel)}
            </AvatarFallback>
          </Avatar>

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-text">{displayLabel}</p>
            <p className="truncate text-xs text-text-muted">
              {u.email || "—"} · {userSourceLabel(u.source)}
            </p>
          </div>

          <div className="hidden flex-1 flex-wrap gap-1 sm:flex">
            {(u.roles ?? []).map((r) => (
              <Badge
                key={r}
                variant="neutral"
                className="border-0 normal-case"
                style={{ backgroundColor: `${roleColorHex(r)}18`, color: roleColorHex(r) }}
              >
                {nameOf(r)}
              </Badge>
            ))}
            {(u.restrictions ?? []).length > 0 && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <span>
                    <Badge variant="warning" className="normal-case">
                      No write: {(u.restrictions ?? []).map(restrictionLabel).join(", ")}
                    </Badge>
                  </span>
                </TooltipTrigger>
                <TooltipContent>
                  Restricted from creating, editing or deleting these, even if the role allows it
                </TooltipContent>
              </Tooltip>
            )}
          </div>

          <div className="hidden min-w-[110px] md:block">
            {u.team_name ? (
              <Badge variant="neutral">{u.team_name}</Badge>
            ) : (
              <span className="text-xs text-text-faint">No team</span>
            )}
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="bg-surface-raised/40 px-4">
        <div className="flex flex-col gap-1 pb-2 pt-1 text-xs">
          <div className="flex items-center gap-2">
            <span className="min-w-[90px] text-text-faint">Login</span>
            <span className="font-medium text-text">{u.username}</span>
          </div>
          {u.display_name?.trim() && u.display_name !== u.username && (
            <div className="flex items-center gap-2">
              <span className="min-w-[90px] text-text-faint">Display name</span>
              <span className="font-medium text-text">{u.display_name}</span>
            </div>
          )}
          <div className="flex items-center gap-2">
            <span className="min-w-[90px] text-text-faint">Email</span>
            <span className="font-medium text-text">{u.email || "—"}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="min-w-[90px] text-text-faint">Source</span>
            <Badge variant="neutral">{userSourceLabel(u.source)}</Badge>
          </div>
        </div>
        {canManage ? (
          <div className="flex flex-wrap items-center gap-1 pb-1">
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Edit roles & team"
                  onClick={() => onEdit(u)}
                  className="cursor-pointer rounded p-1.5 text-accent hover:bg-accent-soft"
                >
                  <Pencil className="size-[15px]" />
                </button>
              </TooltipTrigger>
              <TooltipContent>Edit roles & team</TooltipContent>
            </Tooltip>
            {u.source === "ldap" ? (
              <span className="px-1 text-xs text-text-muted">
                Signs in with LDAP — change the password in your directory
              </span>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Reset password"
                    onClick={() => onResetPassword(u)}
                    className="cursor-pointer rounded p-1.5 text-warning hover:bg-warning-soft"
                  >
                    <KeyRound className="size-[15px]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Reset password</TooltipContent>
              </Tooltip>
            )}
            {isSelf ? (
              <span className="px-1 text-xs text-text-muted">This is your account</span>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Delete user"
                    onClick={() => onDeleteRequest(u)}
                    className="cursor-pointer rounded p-1.5 text-danger hover:bg-danger-soft"
                  >
                    <Trash2 className="size-[15px]" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>Delete user</TooltipContent>
              </Tooltip>
            )}
          </div>
        ) : (
          <p className="pb-1 text-xs text-text-muted">Only root can change this account.</p>
        )}
      </AccordionContent>
    </AccordionItem>
  );
};

const EditUserDialog = ({
  editUser,
  editRoles,
  setEditRoles,
  editRestrictions,
  setEditRestrictions,
  editNotificationGroups,
  setEditNotificationGroups,
  isRoot,
  customRoles,
  teams,
  editTeamId,
  setEditTeamId,
  onClose,
  onSave,
}: {
  editUser: UserRow | null;
  editRoles: string[];
  setEditRoles: React.Dispatch<React.SetStateAction<string[]>>;
  editRestrictions: string[];
  setEditRestrictions: React.Dispatch<React.SetStateAction<string[]>>;
  editNotificationGroups: string[];
  setEditNotificationGroups: React.Dispatch<React.SetStateAction<string[]>>;
  isRoot: boolean;
  customRoles: PortalRole[];
  teams: Team[];
  editTeamId: number | "";
  setEditTeamId: (id: number | "") => void;
  onClose: () => void;
  onSave: () => void;
}) => (
  <Dialog open={!!editUser} onOpenChange={(v) => !v && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          Edit User — {editUser?.display_name?.trim() || editUser?.username}
        </DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div>
          <p className="mb-1.5 text-xs font-medium text-text-muted">Roles — select one or more</p>
          <RolePicker selected={editRoles} onChange={setEditRoles} customRoles={customRoles} />
        </div>
        <div>
          <p className="mb-1.5 text-xs font-medium text-text-muted">
            Restrictions — removes write access even if the role above allows it
          </p>
          <RestrictionPicker selected={editRestrictions} onChange={setEditRestrictions} />
        </div>
        {isRoot && (
          <div className="flex flex-col gap-1.5">
            <Label>Team</Label>
            <TeamSelect
              value={editTeamId}
              onChange={setEditTeamId}
              teams={teams}
              label="Team"
              noneLabel="— No team —"
            />
          </div>
        )}
        <div>
          <p className="mb-1.5 text-xs font-medium text-text-muted">
            Notifications — host groups this user gets popups, sound and badge alerts for
          </p>
          <NotificationScopePicker
            selected={editNotificationGroups}
            onChange={setEditNotificationGroups}
            teamId={editTeamId}
            teams={teams}
          />
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={editRoles.length === 0}>
          Save
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const ResetPasswordDialog = ({
  pwUser,
  newPw,
  setNewPw,
  showNewPw,
  setShowNewPw,
  onClose,
  onSave,
}: {
  pwUser: UserRow | null;
  newPw: string;
  setNewPw: (v: string) => void;
  showNewPw: boolean;
  setShowNewPw: (fn: (v: boolean) => boolean) => void;
  onClose: () => void;
  onSave: () => void;
}) => (
  <Dialog open={!!pwUser} onOpenChange={(v) => !v && onClose()}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          Reset Password — {pwUser?.display_name?.trim() || pwUser?.username}
        </DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label>New password</Label>
        <PasswordField
          value={newPw}
          onChange={setNewPw}
          show={showNewPw}
          onToggleShow={() => setShowNewPw((v) => !v)}
          autoFocus
        />
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onSave} disabled={!newPw.trim()}>
          Update
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

export const Users = () => {
  const tick = useRefreshTick();
  const { lastSync } = useSync();
  const { user: currentUser } = useAuth();
  const isRoot = currentUser?.roles?.includes("root") ?? false;

  const intro = useUsersIntro();
  const { customRoles, nameOf } = useRoleDirectory();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterTeam, setFilterTeam] = useState<number | "">("");
  const [filterRole, setFilterRole] = useState("");

  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editRoles, setEditRoles] = useState<string[]>([]);
  const [editRestrictions, setEditRestrictions] = useState<string[]>([]);
  const [editTeamId, setEditTeamId] = useState<number | "">("");
  const [editNotificationGroups, setEditNotificationGroups] = useState<string[]>([]);

  const [pwUser, setPwUser] = useState<UserRow | null>(null);
  const [newPw, setNewPw] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [newUsername, setNewUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRoles, setNewRoles] = useState<string[]>([]);
  const [newRestrictions, setNewRestrictions] = useState<string[]>([]);
  const [newTeamId, setNewTeamId] = useState<number | "">("");
  const [newNotificationGroups, setNewNotificationGroups] = useState<string[]>([]);
  const [creatingUser, setCreatingUser] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState<UserRow | null>(null);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [toast, setToast] = useState<ToastState>({ open: false, message: "", severity: "success" });

  const showToast = useCallback((message: string, severity: "success" | "error") => {
    setToast({ open: true, message, severity });
  }, []);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
      }
      try {
        const [usersRes, teamsRes] = await Promise.all([api.listUsers(), api.getTeamsOverview()]);
        setUsers(usersRes.users);
        setTeams(teamsRes.teams);
      } catch (e) {
        showToast(e instanceof Error ? e.message : String(e), "error");
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    void load(lastSync > 0);
  }, [load, lastSync]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  const openEdit = (u: UserRow) => {
    setEditUser(u);
    setEditRoles(u.roles ?? []);
    setEditRestrictions(u.restrictions ?? []);
    setEditTeamId(u.team_id ?? "");
    setEditNotificationGroups(u.notification_groups ?? []);
  };

  const handleSaveEdit = async () => {
    if (!editUser) {
      return;
    }
    try {
      await api.updateUser(editUser.id, {
        roles: editRoles,
        restrictions: editRestrictions,
        team_id: editTeamId !== "" ? editTeamId : null,
        notification_groups: editNotificationGroups,
      });
      showToast("User updated.", "success");
      setEditUser(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleResetPassword = async () => {
    if (!(pwUser && newPw.trim())) {
      return;
    }
    try {
      await api.changePassword(pwUser.id, newPw.trim());
      showToast("Password updated.", "success");
      setPwUser(null);
      setNewPw("");
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleDelete = async (u: UserRow) => {
    try {
      await api.deleteUser(u.id);
      showToast(`User '${u.username}' deleted.`, "success");
      setConfirmDelete(null);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  const handleCreate = async () => {
    if (!(newUsername.trim() && newPassword)) {
      return;
    }
    setCreatingUser(true);
    try {
      await api.createUser({
        username: newUsername.trim(),
        password: newPassword,
        email: newEmail.trim(),
        roles: newRoles,
        restrictions: newRestrictions,
        team_id: newTeamId !== "" ? newTeamId : undefined,
        notification_groups: newNotificationGroups,
      });
      showToast("User created.", "success");
      setCreateOpen(false);
      setNewUsername("");
      setNewEmail("");
      setNewPassword("");
      setNewRoles([]);
      setNewRestrictions([]);
      setNewTeamId("");
      setNewNotificationGroups([]);
      void load();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setCreatingUser(false);
    }
  };

  const filtered = users.filter((u) => {
    const matchSearch =
      !search ||
      u.username.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase());
    const matchTeam = filterTeam === "" || u.team_id === filterTeam;
    const matchRole = !filterRole || (u.roles ?? []).includes(filterRole);
    return matchSearch && matchTeam && matchRole;
  });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-text">Portal users</p>
          <p className="mt-0.5 text-sm text-text-muted">
            {isRoot
              ? "People who sign in to Overwatch, across every team"
              : "People in your team who sign in to Overwatch"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {intro.hidden && <UsersIntroButton onClick={intro.show} />}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Refresh"
                onClick={() => void load()}
                disabled={loading}
                className={cn(
                  "cursor-pointer rounded p-1.5 text-text-muted hover:text-text",
                  loading && "cursor-default opacity-50",
                )}
              >
                <RefreshCw className={cn("size-[18px]", loading && "animate-spin")} />
              </button>
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
          <Button size="sm" onClick={() => setCreateOpen(true)} className="normal-case">
            <Plus className="size-4" />
            New User
          </Button>
        </div>
      </div>

      {!intro.hidden && <UsersIntro onDismiss={intro.hide} />}

      <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-border bg-surface p-3">
        <Input
          placeholder="Search by name or email…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs flex-1"
        />
        {isRoot && (
          <div className="w-[160px]">
            <TeamSelect
              value={filterTeam}
              onChange={setFilterTeam}
              teams={teams}
              label="Team"
              noneLabel="All teams"
            />
          </div>
        )}
        <Select
          value={filterRole || "__all__"}
          onValueChange={(v) => setFilterRole(v === "__all__" ? "" : v)}
        >
          <SelectTrigger className="w-[140px]">
            <SelectValue placeholder="Role" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__all__">All roles</SelectItem>
            {ROLE_OPTIONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-lg)] border border-border bg-surface">
        {loading && users.length === 0 ? (
          <div className="flex justify-center py-12">
            <RefreshCw className="size-7 animate-spin text-text-faint" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-12">
            <Users2 className="mb-1 size-9 text-text-faint" />
            <p className="text-sm text-text-muted">No users found</p>
          </div>
        ) : (
          <Accordion type="single" collapsible>
            {filtered.map((u) => (
              <UserRowItem
                key={u.id}
                u={u}
                nameOf={nameOf}
                isSelf={String(u.id) === String(currentUser?.sub)}
                canManage={canManageUser(isRoot, u.roles)}
                onEdit={openEdit}
                onResetPassword={(user) => {
                  setPwUser(user);
                  setNewPw("");
                }}
                onDeleteRequest={setConfirmDelete}
              />
            ))}
          </Accordion>
        )}
      </div>

      <EditUserDialog
        editUser={editUser}
        editRoles={editRoles}
        setEditRoles={setEditRoles}
        editRestrictions={editRestrictions}
        setEditRestrictions={setEditRestrictions}
        editNotificationGroups={editNotificationGroups}
        setEditNotificationGroups={setEditNotificationGroups}
        isRoot={isRoot}
        customRoles={customRoles}
        teams={teams}
        editTeamId={editTeamId}
        setEditTeamId={setEditTeamId}
        onClose={() => setEditUser(null)}
        onSave={() => void handleSaveEdit()}
      />

      <ResetPasswordDialog
        pwUser={pwUser}
        newPw={newPw}
        setNewPw={setNewPw}
        showNewPw={showNewPw}
        setShowNewPw={setShowNewPw}
        onClose={() => setPwUser(null)}
        onSave={() => void handleResetPassword()}
      />

      <CreateUserWizard
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        newUsername={newUsername}
        setNewUsername={setNewUsername}
        newPassword={newPassword}
        setNewPassword={setNewPassword}
        showCreatePw={showCreatePw}
        setShowCreatePw={setShowCreatePw}
        newEmail={newEmail}
        setNewEmail={setNewEmail}
        newRoles={newRoles}
        setNewRoles={setNewRoles}
        newRestrictions={newRestrictions}
        setNewRestrictions={setNewRestrictions}
        customRoles={customRoles}
        teams={teams}
        newTeamId={newTeamId}
        setNewTeamId={setNewTeamId}
        newNotificationGroups={newNotificationGroups}
        setNewNotificationGroups={setNewNotificationGroups}
        existingUsernames={users.map((u) => u.username)}
        submitting={creatingUser}
        onCreate={() => void handleCreate()}
      />

      <ConfirmDelete
        open={!!confirmDelete}
        name={confirmDelete?.display_name?.trim() || confirmDelete?.username || ""}
        description={confirmDelete ? deleteWarning(confirmDelete) : undefined}
        onConfirm={() => confirmDelete && void handleDelete(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
      />

      <Toast state={toast} onClose={() => setToast((s) => ({ ...s, open: false }))} />
    </div>
  );
};
