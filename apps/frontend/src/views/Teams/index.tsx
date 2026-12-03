"use client";

import { ArrowLeftRight, Loader2, Plus, UserPlus } from "lucide-react";
import type { Dispatch, SetStateAction } from "react";
import { useCallback, useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { StatTicker } from "@/components/ui/stat-ticker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toast, type ToastState } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import {
  api,
  type Host,
  type HostGroup,
  type Team,
  type TeamUser,
  type UserRow,
} from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";
import { ConfirmDelete } from "../../app/components/ConfirmDelete";
import { useAuth, useCan } from "../../app/context/AuthContext";
import { useRefreshTick } from "../../app/context/RefreshContext";
import { useSync } from "../../app/context/SyncContext";
import { useRoleDirectory } from "../Roles/useRoleDirectory";
import { CreateTeamWizard } from "./CreateTeamWizard";
import { GroupOrderDialog } from "./GroupOrderDialog";
import { TeamCard } from "./TeamCard";
import { TeamsIntro, TeamsIntroButton, useTeamsIntro } from "./TeamsIntro";

type Snack = { msg: string; sev: "success" | "error" };

const ROLE_OPTIONS = [
  {
    value: "team_lead",
    label: "Team Lead",
    description: "Full team management — add/remove users, assign servers, reset passwords.",
  },
  {
    value: "operator",
    label: "Operator",
    description:
      "Create and delete hosts, items, and triggers within the team. Cannot manage users.",
  },
  {
    value: "member",
    label: "Member",
    description: "Read-only access to the team's hosts. Cannot create, delete, or modify anything.",
  },
  {
    value: "auditor",
    label: "Auditor",
    description: "Read-only access across ALL teams. Intended for compliance and security reviews.",
  },
] as const;

const ROLE_HIERARCHY = ["member", "operator", "team_lead"] as const;

const cascadeSelect = (current: string[], clicked: string): string[] => {
  const idx = (ROLE_HIERARCHY as readonly string[]).indexOf(clicked);
  if (idx === -1) {
    return current.includes(clicked) ? current.filter((r) => r !== clicked) : [...current, clicked];
  }
  if (current.includes(clicked)) {
    const toRemove = new Set((ROLE_HIERARCHY as readonly string[]).slice(idx));
    return current.filter((r) => !toRemove.has(r));
  }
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

const ROLE_LEVELS: Record<string, number> = { member: 1, operator: 2, team_lead: 3, root: 4 };

const grantableRoles = (callerRoles: string[]): Set<string> => {
  if (callerRoles.includes("root")) {
    return new Set(["member", "operator", "team_lead", "auditor", "root"]);
  }
  const max = Math.max(0, ...callerRoles.map((r) => ROLE_LEVELS[r] ?? 0));
  return new Set(
    Object.entries(ROLE_LEVELS)
      .filter(([, level]) => level <= max)
      .map(([role]) => role),
  );
};

type GroupEntry = { name: string; hosts: string[] };

const buildGroupHostMap = (
  allHosts: Host[],
  excludeHostnames: Set<string>,
): Record<string, GroupEntry> => {
  const groupHostMap: Record<string, GroupEntry> = {};
  for (const h of allHosts) {
    for (const g of h.groups ?? []) {
      if (!groupHostMap[g.groupid]) {
        groupHostMap[g.groupid] = { name: g.name, hosts: [] };
      }
      if (!excludeHostnames.has(h.host)) {
        groupHostMap[g.groupid].hosts.push(h.host);
      }
    }
  }
  return groupHostMap;
};

// Shared "checkbox select row" look — wraps a real Checkbox, so the row
// itself must stay a non-button element (see RolePicker.tsx for the same
// button-in-button constraint).
const SelectRow = ({
  checked,
  onToggle,
  children,
}: {
  checked: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) => (
  // biome-ignore lint/a11y/useSemanticElements: wraps a real Checkbox <button>
  <div
    role="button"
    tabIndex={0}
    onClick={onToggle}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onToggle();
      }
    }}
    className={cn(
      "flex cursor-pointer items-center gap-2 border-b border-border px-2 py-1.5 last:border-0",
      checked ? "bg-accent-soft" : "hover:bg-surface-raised",
    )}
  >
    <Checkbox checked={checked} />
    {children}
  </div>
);

const MemberRow = ({
  u,
  checked,
  onToggle,
}: {
  u: UserRow;
  checked: boolean;
  onToggle: () => void;
}) => {
  const label = u.display_name?.trim() || u.username;
  const showUsername = label !== u.username;
  return (
    <SelectRow checked={checked} onToggle={onToggle}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.83rem] font-medium text-text">{label}</p>
        {(showUsername || u.team_name) && (
          <p className="truncate text-xs text-text-muted">
            {showUsername ? u.username : ""}
            {showUsername && u.team_name ? " · " : ""}
            {u.team_name ?? ""}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        {(u.roles ?? []).map((r) => (
          <Badge key={r} variant="neutral">
            {r}
          </Badge>
        ))}
      </div>
    </SelectRow>
  );
};

const RoleOptionRow = ({
  r,
  selected,
  inherited,
  onToggle,
}: {
  r: (typeof ROLE_OPTIONS)[number];
  selected: boolean;
  inherited: boolean;
  onToggle: () => void;
}) => (
  // biome-ignore lint/a11y/useSemanticElements: wraps a real Checkbox <button>
  <div
    role="button"
    tabIndex={0}
    onClick={onToggle}
    onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        onToggle();
      }
    }}
    className={cn(
      "flex cursor-pointer items-start gap-2.5 rounded-[var(--radius-sm)] border px-3 py-2 transition-colors",
      selected ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-raised",
    )}
  >
    <Checkbox checked={selected} className="mt-0.5" />
    <div className="flex-1">
      <div className="flex items-center gap-1.5">
        <p className="text-sm font-semibold leading-tight text-text">{r.label}</p>
        {inherited && <span className="text-xs text-text-faint">inherited</span>}
      </div>
      <p className="text-xs leading-snug text-text-muted">{r.description}</p>
    </div>
  </div>
);

const CreateUserDialog = ({
  open,
  onClose,
  username,
  setUsername,
  userPassword,
  setUserPassword,
  userEmail,
  setUserEmail,
  userRoles,
  setUserRoles,
  currentUserRoles,
  teams,
  userTeamId,
  setUserTeamId,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  username: string;
  setUsername: (v: string) => void;
  userPassword: string;
  setUserPassword: (v: string) => void;
  userEmail: string;
  setUserEmail: (v: string) => void;
  userRoles: string[];
  setUserRoles: Dispatch<SetStateAction<string[]>>;
  currentUserRoles: string[];
  teams: Team[];
  userTeamId: number | "";
  setUserTeamId: (id: number | "") => void;
  onCreate: () => void;
}) => (
  <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-xs">
      <DialogHeader>
        <DialogTitle>New User</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>Username</Label>
          <Input value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Password</Label>
          <Input
            type="password"
            value={userPassword}
            onChange={({ target: { value } }) => setUserPassword(value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Email (optional)</Label>
          <Input value={userEmail} onChange={({ target: { value } }) => setUserEmail(value)} />
        </div>
        <div>
          <Label className="mb-1.5 block">Roles — select one or more</Label>
          <div className="flex flex-col gap-1.5">
            {ROLE_OPTIONS.filter((r) => grantableRoles(currentUserRoles).has(r.value)).map((r) => (
              <RoleOptionRow
                key={r.value}
                r={r}
                selected={userRoles.includes(r.value)}
                inherited={isInherited(r.value, userRoles)}
                onToggle={() => setUserRoles((prev) => cascadeSelect(prev, r.value))}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Team (optional)</Label>
          <Select
            value={userTeamId === "" ? "__none__" : String(userTeamId)}
            onValueChange={(v) => setUserTeamId(v === "__none__" ? "" : Number(v))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none__">— No team —</SelectItem>
              {teams.map((t: Team) => (
                <SelectItem key={t.id} value={String(t.id)}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onCreate} disabled={!username.trim()}>
          Create
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const AddMemberDialog = ({
  addMemberDialogTeamId,
  addMemberTeam,
  addableUsers,
  selectedMembers,
  setSelectedMembers,
  memberSearch,
  setMemberSearch,
  onClose,
  onAdd,
}: {
  addMemberDialogTeamId: number | null;
  addMemberTeam: Team | undefined;
  addableUsers: UserRow[];
  selectedMembers: number[];
  setSelectedMembers: Dispatch<SetStateAction<number[]>>;
  memberSearch: string;
  setMemberSearch: (v: string) => void;
  onClose: () => void;
  onAdd: () => void;
}) => (
  <Dialog open={addMemberDialogTeamId !== null} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-xs">
      <DialogHeader>
        <DialogTitle>
          Add Member{selectedMembers.length > 0 ? ` (${selectedMembers.length} selected)` : ""} —{" "}
          {addMemberTeam?.name}
        </DialogTitle>
      </DialogHeader>
      {addableUsers.length === 0 ? (
        <p className="py-4 text-sm text-text-muted">All users are already members of this team.</p>
      ) : (
        <>
          <div className="mb-2 flex items-center gap-2">
            <Input
              placeholder="Search users…"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              className="flex-1"
            />
            <Button
              variant="outline"
              size="sm"
              className="normal-case"
              onClick={() => setSelectedMembers(addableUsers.map((u) => u.id))}
            >
              All
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="normal-case"
              onClick={() => setSelectedMembers([])}
              disabled={selectedMembers.length === 0}
            >
              Clear
            </Button>
          </div>
          <div className="ov-scrollbar max-h-[320px] overflow-y-auto rounded-[var(--radius-sm)] border border-border">
            {addableUsers
              .filter((u) => {
                const q = memberSearch.toLowerCase();
                return (
                  u.username.toLowerCase().includes(q) ||
                  (u.display_name ?? "").toLowerCase().includes(q) ||
                  (u.team_name ?? "").toLowerCase().includes(q)
                );
              })
              .map((u) => (
                <MemberRow
                  key={u.id}
                  u={u}
                  checked={selectedMembers.includes(u.id)}
                  onToggle={() =>
                    setSelectedMembers((prev) =>
                      prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                    )
                  }
                />
              ))}
          </div>
        </>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button onClick={onAdd} disabled={selectedMembers.length === 0}>
          Add {selectedMembers.length > 0 ? `(${selectedMembers.length})` : ""}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const HostSelectRow = ({
  h,
  checked,
  otherTeams,
  onToggle,
}: {
  h: Host;
  checked: boolean;
  otherTeams: string[];
  onToggle: () => void;
}) => (
  <SelectRow checked={checked} onToggle={onToggle}>
    <div>
      <p className="text-[0.83rem] font-medium text-text">{h.host}</p>
      {otherTeams.length > 0 && (
        <p className="text-xs text-text-muted">also on {otherTeams.join(", ")}</p>
      )}
    </div>
  </SelectRow>
);

const GroupSelectRow = ({
  g,
  checked,
  onToggle,
}: {
  g: GroupEntry;
  checked: boolean;
  onToggle: () => void;
}) => (
  <SelectRow checked={checked} onToggle={onToggle}>
    <div className="flex-1">
      <p className="text-[0.83rem] font-medium text-text">{g.name}</p>
      <p className="text-xs text-text-muted">
        {g.hosts.length} server{g.hosts.length !== 1 ? "s" : ""}
      </p>
    </div>
  </SelectRow>
);

const AssignHostsTab = ({
  assignableHosts,
  hostSearch,
  setHostSearch,
  selectedHosts,
  setSelectedHosts,
  teams,
  assignDialogTeamId,
}: {
  assignableHosts: Host[];
  hostSearch: string;
  setHostSearch: (v: string) => void;
  selectedHosts: string[];
  setSelectedHosts: Dispatch<SetStateAction<string[]>>;
  teams: Team[];
  assignDialogTeamId: number | null;
}) => {
  if (assignableHosts.length === 0) {
    return <p className="py-4 text-sm text-text-muted">All servers are already on this team.</p>;
  }
  return (
    <>
      <Input
        placeholder="Search servers…"
        value={hostSearch}
        onChange={(e) => setHostSearch(e.target.value)}
        className="mb-2"
      />
      <div className="ov-scrollbar max-h-[280px] overflow-y-auto rounded-[var(--radius-sm)] border border-border">
        {assignableHosts
          .filter((h) => h.host.toLowerCase().includes(hostSearch.toLowerCase()))
          .map((h) => (
            <HostSelectRow
              key={h.hostid}
              h={h}
              checked={selectedHosts.includes(h.host)}
              otherTeams={teams
                .filter((t) => t.id !== assignDialogTeamId && t.hosts.includes(h.host))
                .map((t) => t.name)}
              onToggle={() =>
                setSelectedHosts((prev) =>
                  prev.includes(h.host) ? prev.filter((x) => x !== h.host) : [...prev, h.host],
                )
              }
            />
          ))}
      </div>
      <div className="mt-1.5 flex justify-between">
        <Button
          variant="outline"
          size="sm"
          className="normal-case"
          onClick={() => setSelectedHosts(assignableHosts.map((h) => h.host))}
          disabled={selectedHosts.length === assignableHosts.length}
        >
          Select all
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="normal-case"
          onClick={() => setSelectedHosts([])}
          disabled={selectedHosts.length === 0}
        >
          Clear
        </Button>
      </div>
    </>
  );
};

const AssignGroupsTab = ({
  assignableGroups,
  groupSearch,
  setGroupSearch,
  selectedGroups,
  setSelectedGroups,
}: {
  assignableGroups: [string, GroupEntry][];
  groupSearch: string;
  setGroupSearch: (v: string) => void;
  selectedGroups: string[];
  setSelectedGroups: Dispatch<SetStateAction<string[]>>;
}) => {
  if (assignableGroups.length === 0) {
    return <p className="py-4 text-sm text-text-muted">No host groups with unassigned servers.</p>;
  }
  return (
    <>
      <Input
        placeholder="Search groups…"
        value={groupSearch}
        onChange={(e) => setGroupSearch(e.target.value)}
        className="mb-2"
      />
      <div className="ov-scrollbar max-h-[280px] overflow-y-auto rounded-[var(--radius-sm)] border border-border">
        {assignableGroups
          .filter(([, g]) => g.name.toLowerCase().includes(groupSearch.toLowerCase()))
          .map(([gid, g]) => (
            <GroupSelectRow
              key={gid}
              g={g}
              checked={selectedGroups.includes(gid)}
              onToggle={() =>
                setSelectedGroups((prev) =>
                  prev.includes(gid) ? prev.filter((x) => x !== gid) : [...prev, gid],
                )
              }
            />
          ))}
      </div>
      <div className="mt-1.5 flex justify-between">
        <Button
          variant="outline"
          size="sm"
          className="normal-case"
          onClick={() => setSelectedGroups(assignableGroups.map(([gid]) => gid))}
          disabled={selectedGroups.length === assignableGroups.length}
        >
          Select all
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="normal-case"
          onClick={() => setSelectedGroups([])}
          disabled={selectedGroups.length === 0}
        >
          Clear
        </Button>
      </div>
    </>
  );
};

const AssignHostsDialog = ({
  assignDialogTeamId,
  onClose,
  selectedHosts,
  setSelectedHosts,
  selectedGroups,
  setSelectedGroups,
  groupHostMap,
  assignMode,
  setAssignMode,
  assignableHosts,
  hostSearch,
  setHostSearch,
  assignableGroups,
  groupSearch,
  setGroupSearch,
  teams,
  onAssign,
}: {
  assignDialogTeamId: number | null;
  onClose: () => void;
  selectedHosts: string[];
  setSelectedHosts: Dispatch<SetStateAction<string[]>>;
  selectedGroups: string[];
  setSelectedGroups: Dispatch<SetStateAction<string[]>>;
  groupHostMap: Record<string, GroupEntry>;
  assignMode: "hosts" | "groups";
  setAssignMode: (v: "hosts" | "groups") => void;
  assignableHosts: Host[];
  hostSearch: string;
  setHostSearch: (v: string) => void;
  assignableGroups: [string, GroupEntry][];
  groupSearch: string;
  setGroupSearch: (v: string) => void;
  teams: Team[];
  onAssign: () => void;
}) => (
  <Dialog open={assignDialogTeamId !== null} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-xs">
      <DialogHeader>
        <DialogTitle>
          Assign Servers
          {selectedHosts.length + selectedGroups.length > 0 && (
            <span className="ml-1.5 text-sm font-normal text-accent">
              (
              {selectedHosts.length +
                selectedGroups.reduce(
                  (s: number, gid: string) => s + (groupHostMap[gid]?.hosts.length ?? 0),
                  0,
                )}{" "}
              hosts)
            </span>
          )}
        </DialogTitle>
      </DialogHeader>
      <Tabs value={assignMode} onValueChange={(v) => setAssignMode(v as "hosts" | "groups")}>
        <TabsList>
          <TabsTrigger value="hosts">Individual Hosts</TabsTrigger>
          <TabsTrigger value="groups">Host Groups</TabsTrigger>
        </TabsList>
        <TabsContent value="hosts">
          <AssignHostsTab
            assignableHosts={assignableHosts}
            hostSearch={hostSearch}
            setHostSearch={setHostSearch}
            selectedHosts={selectedHosts}
            setSelectedHosts={setSelectedHosts}
            teams={teams}
            assignDialogTeamId={assignDialogTeamId}
          />
        </TabsContent>
        <TabsContent value="groups">
          <AssignGroupsTab
            assignableGroups={assignableGroups}
            groupSearch={groupSearch}
            setGroupSearch={setGroupSearch}
            selectedGroups={selectedGroups}
            setSelectedGroups={setSelectedGroups}
          />
        </TabsContent>
      </Tabs>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={onAssign}
          disabled={selectedHosts.length === 0 && selectedGroups.length === 0}
        >
          Assign
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
);

const LinkGroupSelectRow = ({
  group,
  checked,
  onToggle,
}: {
  group: HostGroup;
  checked: boolean;
  onToggle: () => void;
}) => (
  <SelectRow checked={checked} onToggle={onToggle}>
    <p className="flex-1 text-[0.83rem] font-medium text-text">{group.name}</p>
  </SelectRow>
);

const AssignGroupsToTeamDialog = ({
  teamId,
  teamName,
  onClose,
  assignableGroups,
  selectedGroups,
  setSelectedGroups,
  search,
  setSearch,
  onAssign,
}: {
  teamId: number | null;
  teamName: string | undefined;
  onClose: () => void;
  assignableGroups: HostGroup[];
  selectedGroups: string[];
  setSelectedGroups: Dispatch<SetStateAction<string[]>>;
  search: string;
  setSearch: (v: string) => void;
  onAssign: () => void;
}) => {
  const filtered = assignableGroups.filter((g) =>
    g.name.toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <Dialog open={teamId !== null} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xs">
        <DialogHeader>
          <DialogTitle>
            Assign Host Groups{teamName ? ` — ${teamName}` : ""}
            {selectedGroups.length > 0 && (
              <span className="ml-1.5 text-sm font-normal text-accent">
                ({selectedGroups.length})
              </span>
            )}
          </DialogTitle>
        </DialogHeader>
        <Input
          placeholder="Search groups…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="mb-2"
        />
        {assignableGroups.length === 0 ? (
          <p className="py-4 text-sm text-text-muted">No other host groups available to link.</p>
        ) : (
          <div className="ov-scrollbar max-h-[280px] overflow-y-auto rounded-[var(--radius-sm)] border border-border">
            {filtered.map((g) => (
              <LinkGroupSelectRow
                key={g.groupid}
                group={g}
                checked={selectedGroups.includes(g.name)}
                onToggle={() =>
                  setSelectedGroups((prev) =>
                    prev.includes(g.name) ? prev.filter((x) => x !== g.name) : [...prev, g.name],
                  )
                }
              />
            ))}
          </div>
        )}
        {assignableGroups.length > 0 && (
          <div className="mt-1.5 flex justify-between">
            <Button
              variant="outline"
              size="sm"
              className="normal-case"
              onClick={() => setSelectedGroups(assignableGroups.map((g) => g.name))}
              disabled={selectedGroups.length === assignableGroups.length}
            >
              Select all
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="normal-case"
              onClick={() => setSelectedGroups([])}
              disabled={selectedGroups.length === 0}
            >
              Clear
            </Button>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onAssign} disabled={selectedGroups.length === 0}>
            Assign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

const ChangePasswordDialog = ({
  changePwUser,
  newPw,
  setNewPw,
  onClose,
  onSave,
}: {
  changePwUser: TeamUser | null;
  newPw: string;
  setNewPw: (v: string) => void;
  onClose: () => void;
  onSave: () => void;
}) => (
  <Dialog open={changePwUser !== null} onOpenChange={(v) => !v && onClose()}>
    <DialogContent className="max-w-xs">
      <DialogHeader>
        <DialogTitle>Change Password — {changePwUser?.username}</DialogTitle>
      </DialogHeader>
      <div className="flex flex-col gap-1.5">
        <Label>New password</Label>
        <Input
          type="password"
          value={newPw}
          onChange={({ target: { value } }) => setNewPw(value)}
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

const TeamsHeader = ({
  isAdmin,
  isSuperadmin,
  onNewUser,
  onNewTeam,
  onGroupOrder,
  onShowIntro,
}: {
  isAdmin: boolean;
  isSuperadmin: boolean;
  onNewUser: () => void;
  onNewTeam: () => void;
  onGroupOrder: () => void;
  /** Set only while the explainer box is hidden; renders the "i" button that brings it back. */
  onShowIntro?: () => void;
}) => (
  <div className="mb-4 flex items-start justify-between">
    <div>
      <h1 className="text-xl font-semibold tracking-tight text-text">Teams</h1>
      <p className="mt-0.5 text-sm text-text-muted">
        Manage teams, assign users, and control host access.
      </p>
    </div>
    <div className="flex items-center gap-2">
      {onShowIntro && <TeamsIntroButton onClick={onShowIntro} />}
      {isAdmin && (
        <Button variant="outline" size="sm" className="normal-case" onClick={onGroupOrder}>
          <ArrowLeftRight className="size-3.5" />
          Group Order
        </Button>
      )}
      {isAdmin && (
        <Button variant="outline" size="sm" className="normal-case" onClick={onNewUser}>
          <UserPlus className="size-3.5" />
          New User
        </Button>
      )}
      {isSuperadmin && (
        <Button size="sm" className="normal-case" onClick={onNewTeam}>
          <Plus className="size-3.5" />
          New Team
        </Button>
      )}
    </div>
  </div>
);

const TeamCardsGrid = ({
  teams,
  isSuperadmin,
  isAdmin,
  roleLabel,
  customRoles,
  currentUserTeamId,
  onDeleteTeam,
  onRemoveFromTeam,
  onChangePassword,
  onUnassignHost,
  onAssignHostRequest,
  onAddMemberRequest,
  onAssignGroupRequest,
  hostStatusColor,
  onRolesUpdated,
  showToast,
  linkedGroupsByTeam,
}: {
  teams: Team[];
  isSuperadmin: boolean;
  isAdmin: boolean;
  roleLabel: (key: string) => string;
  customRoles: PortalRole[];
  currentUserTeamId: number | null | undefined;
  onDeleteTeam: (id: number) => void;
  onRemoveFromTeam: (userId: number, teamId: number) => void;
  onChangePassword: (u: TeamUser) => void;
  onUnassignHost: (teamId: number, hostname: string) => void;
  onAssignHostRequest: (teamId: number) => void;
  onAddMemberRequest: (teamId: number) => void;
  onAssignGroupRequest: (teamId: number) => void;
  hostStatusColor: (hostname: string) => "success" | "default";
  onRolesUpdated: () => void;
  showToast: (msg: string, sev: "success" | "error") => void;
  linkedGroupsByTeam: Record<number, string[]>;
}) =>
  teams.length === 0 ? (
    <p className="py-12 text-center text-sm text-text-faint">
      No teams yet. Create one to get started.
    </p>
  ) : (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {teams.map((team) => (
        <TeamCard
          key={team.id}
          team={team}
          canManage={isSuperadmin || (isAdmin && currentUserTeamId === team.id)}
          actorIsRoot={isSuperadmin}
          roleLabel={roleLabel}
          customRoles={customRoles}
          canDeleteTeam={isSuperadmin}
          onDeleteTeam={onDeleteTeam}
          onRemoveFromTeam={onRemoveFromTeam}
          onChangePassword={onChangePassword}
          onUnassignHost={onUnassignHost}
          onAssignHost={() => onAssignHostRequest(team.id)}
          onAddMember={() => onAddMemberRequest(team.id)}
          onAssignGroup={() => onAssignGroupRequest(team.id)}
          hostStatusColor={hostStatusColor}
          hostOtherTeams={(hostname) =>
            teams.filter((t) => t.id !== team.id && t.hosts.includes(hostname)).map((t) => t.name)
          }
          onRolesUpdated={onRolesUpdated}
          showToast={showToast}
          linkedGroups={linkedGroupsByTeam[team.id] ?? []}
        />
      ))}
    </div>
  );

const UnassignedServersSection = ({ unassignedHosts }: { unassignedHosts: Host[] }) => (
  <div className="mt-6">
    <div className="mb-3 h-px bg-border" />
    <p className="mb-2 text-sm font-semibold text-text-muted">
      Unassigned servers ({unassignedHosts.length})
    </p>
    <div className="flex flex-wrap gap-1.5">
      {unassignedHosts.map((h) => (
        <Badge key={h.hostid} variant={h.status === "0" ? "success" : "neutral"}>
          {h.host}
        </Badge>
      ))}
    </div>
  </div>
);

export const Teams = () => {
  const tick = useRefreshTick();
  const { lastSync } = useSync();
  const [teams, setTeams] = useState<Team[]>([]);
  const [allHosts, setAllHosts] = useState<Host[]>([]);
  const [allHostGroups, setAllHostGroups] = useState<HostGroup[]>([]);
  const [allUsers, setAllUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [snack, setSnack] = useState<Snack | null>(null);

  // ── Dialog visibility ────────────────────────────────────────────────
  const [teamDialogOpen, setTeamDialogOpen] = useState(false);
  const [userDialogOpen, setUserDialogOpen] = useState(false);
  const [groupOrderOpen, setGroupOrderOpen] = useState(false);
  const [assignDialogTeamId, setAssignDialogTeamId] = useState<number | null>(null);
  const [addMemberDialogTeamId, setAddMemberDialogTeamId] = useState<number | null>(null);
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<{
    userId: number;
    teamId: number;
  } | null>(null);
  const [confirmDeleteTeamId, setConfirmDeleteTeamId] = useState<number | null>(null);

  // ── Form state ───────────────────────────────────────────────────────
  const [teamName, setTeamName] = useState("");
  const [teamDesc, setTeamDesc] = useState("");
  const [creatingTeam, setCreatingTeam] = useState(false);
  const { user: currentUser } = useAuth();
  const can = useCan();
  const { customRoles, nameOf } = useRoleDirectory();
  const intro = useTeamsIntro();
  const isSuperadmin = currentUser?.roles?.includes("root") ?? false;
  const isAdmin = isSuperadmin || can("teams.manage");

  const [username, setUsername] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [userEmail, setUserEmail] = useState("");
  const [userRoles, setUserRoles] = useState<string[]>(["member"]);
  const [userTeamId, setUserTeamId] = useState<number | "">("");
  const [selectedHosts, setSelectedHosts] = useState<string[]>([]);
  const [hostSearch, setHostSearch] = useState("");
  const [assignMode, setAssignMode] = useState<"hosts" | "groups">("hosts");
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState("");
  const [memberSearch, setMemberSearch] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<number[]>([]);
  const [changePwUser, setChangePwUser] = useState<TeamUser | null>(null);
  const [newPw, setNewPw] = useState("");
  const [linkedGroupsByTeam, setLinkedGroupsByTeam] = useState<Record<number, string[]>>({});
  const [linkGroupDialogTeamId, setLinkGroupDialogTeamId] = useState<number | null>(null);
  const [selectedLinkGroups, setSelectedLinkGroups] = useState<string[]>([]);
  const [linkGroupSearch, setLinkGroupSearch] = useState("");

  const load = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [overview, hostsRes, usersRes, groupsRes] = await Promise.all([
        api.getTeamsOverview(),
        api.listHosts(),
        api.listUsers(),
        api.listHostGroups(),
      ]);
      setTeams(overview.teams);
      setAllHosts(hostsRes.hosts);
      setAllUsers(usersRes.users);
      setAllHostGroups(groupsRes.groups);
      const linkedEntries = await Promise.all(
        overview.teams.map(
          async (t): Promise<[number, string[]]> => [t.id, (await api.getTeamGroups(t.id)).groups],
        ),
      );
      setLinkedGroupsByTeam(Object.fromEntries(linkedEntries));
    } catch {
      setSnack({ msg: "Failed to load teams.", sev: "error" });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(lastSync > 0);
  }, [load, lastSync]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: tick triggers silent auto-refresh
  useEffect(() => {
    if (tick > 0) {
      void load(true);
    }
  }, [tick]);

  // ── Derived: hosts not assigned to any team ──────────────────────────
  const assignedHostnames = new Set(teams.flatMap((t) => t.hosts));
  const unassignedHosts = allHosts.filter((h) => !assignedHostnames.has(h.host));

  // ── Derived: hosts not yet on the team currently being edited ───────────
  const assignDialogTeamHostnames = new Set(
    teams.find((t) => t.id === assignDialogTeamId)?.hosts ?? [],
  );
  const assignableHosts = allHosts.filter((h) => !assignDialogTeamHostnames.has(h.host));

  // ── Derived: host groups available for bulk-assign ────────────────────
  const groupHostMap = buildGroupHostMap(allHosts, assignDialogTeamHostnames);
  const assignableGroups: [string, GroupEntry][] = Object.entries(groupHostMap)
    .filter(([, g]) => g.hosts.length > 0)
    .sort((a, b) => a[1].name.localeCompare(b[1].name));

  // ── Derived: host groups not yet linked to the team being edited ───────
  const linkGroupDialogTeam = teams.find((t) => t.id === linkGroupDialogTeamId);
  const alreadyLinkedGroupNames = new Set([
    linkGroupDialogTeam?.name,
    ...(linkGroupDialogTeamId !== null ? (linkedGroupsByTeam[linkGroupDialogTeamId] ?? []) : []),
  ]);
  const assignableLinkGroups = allHostGroups.filter((g) => !alreadyLinkedGroupNames.has(g.name));

  // ── Derived: users not yet in the team being edited ──────────────────
  const addMemberTeam = teams.find((t) => t.id === addMemberDialogTeamId);
  const existingMemberIds = new Set(addMemberTeam?.users.map((u) => u.id) ?? []);
  const addableUsers = allUsers.filter((u) => !existingMemberIds.has(u.id));

  // ── Team actions ─────────────────────────────────────────────────────
  const handleCreateTeam = async () => {
    if (!teamName.trim()) {
      return;
    }
    setCreatingTeam(true);
    try {
      await api.createTeam({ name: teamName.trim(), description: teamDesc.trim() });
      setSnack({ msg: "Team created.", sev: "success" });
      setTeamDialogOpen(false);
      setTeamName("");
      setTeamDesc("");
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    } finally {
      setCreatingTeam(false);
    }
  };

  const handleDeleteTeam = async (teamId: number) => {
    try {
      const res = await api.deleteTeam(teamId);
      // Zabbix can refuse part of the clean-up (e.g. a host group that still holds a host that
      // would be left with no group); the portal side is already gone, so say what is left over.
      setSnack(
        res.warnings?.length
          ? { msg: `Team deleted, but: ${res.warnings.join(" ")}`, sev: "error" }
          : { msg: "Team deleted.", sev: "success" },
      );
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  // ── User actions ─────────────────────────────────────────────────────
  const handleCreateUser = async () => {
    if (!username.trim()) {
      return;
    }
    try {
      await api.createUser({
        username: username.trim(),
        password: userPassword,
        email: userEmail.trim(),
        roles: userRoles.length > 0 ? userRoles : ["member"],
        team_id: userTeamId !== "" ? userTeamId : undefined,
      });
      setSnack({ msg: "User created.", sev: "success" });
      setUserDialogOpen(false);
      setUsername("");
      setUserPassword("");
      setUserEmail("");
      setUserRoles(["member"]);
      setUserTeamId("");
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const handleRemoveFromTeam = async (userId: number, teamId: number) => {
    try {
      await api.removeTeamMember(teamId, userId);
      setSnack({ msg: "User removed from team.", sev: "success" });
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const handleAddMembers = async () => {
    if (selectedMembers.length === 0 || addMemberDialogTeamId === null) {
      return;
    }
    try {
      await Promise.all(
        selectedMembers.map((uid) => api.addTeamMember(addMemberDialogTeamId, uid)),
      );
      setSnack({
        msg: `${selectedMembers.length} member${selectedMembers.length > 1 ? "s" : ""} added.`,
        sev: "success",
      });
      setAddMemberDialogTeamId(null);
      setSelectedMembers([]);
      setMemberSearch("");
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  // ── Host assignment actions ───────────────────────────────────────────
  const closeAssignDialog = () => {
    setAssignDialogTeamId(null);
    setSelectedHosts([]);
    setSelectedGroups([]);
    setHostSearch("");
    setGroupSearch("");
    setAssignMode("hosts");
  };

  const closeLinkGroupDialog = () => {
    setLinkGroupDialogTeamId(null);
    setSelectedLinkGroups([]);
    setLinkGroupSearch("");
  };

  const handleAssignGroups = async () => {
    if (linkGroupDialogTeamId === null || selectedLinkGroups.length === 0) {
      return;
    }
    try {
      await Promise.all(
        selectedLinkGroups.map((name) => api.linkTeamGroup(linkGroupDialogTeamId, name)),
      );
      setSnack({
        msg: `${selectedLinkGroups.length} group${selectedLinkGroups.length > 1 ? "s" : ""} linked.`,
        sev: "success",
      });
      closeLinkGroupDialog();
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const handleAssignHost = async () => {
    if (assignDialogTeamId === null) {
      return;
    }
    const hostsFromGroups = selectedGroups.flatMap((gid: string) => groupHostMap[gid]?.hosts ?? []);
    const toAssign = [...new Set([...selectedHosts, ...hostsFromGroups])];
    if (toAssign.length === 0) {
      return;
    }
    try {
      await Promise.all(toAssign.map((h) => api.assignHost(assignDialogTeamId, h)));
      setSnack({
        msg: `${toAssign.length} server${toAssign.length > 1 ? "s" : ""} assigned.`,
        sev: "success",
      });
      closeAssignDialog();
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const handleChangePassword = async () => {
    if (!(changePwUser && newPw.trim())) {
      return;
    }
    try {
      await api.changePassword(changePwUser.id, newPw);
      setSnack({ msg: "Password updated.", sev: "success" });
      setChangePwUser(null);
      setNewPw("");
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const handleUnassignHost = async (teamId: number, hostname: string) => {
    try {
      await api.unassignHost(teamId, hostname);
      setSnack({ msg: "Host removed from team.", sev: "success" });
      void load();
    } catch (e) {
      setSnack({ msg: (e as Error).message, sev: "error" });
    }
  };

  const hostStatusColor = (hostname: string): "success" | "default" => {
    const h = allHosts.find((x) => x.host === hostname);
    return h?.status === "0" ? "success" : "default";
  };

  const toastState: ToastState = snack
    ? { open: true, message: snack.msg, severity: snack.sev }
    : { open: false, message: "", severity: "success" };

  // ── Render ───────────────────────────────────────────────────────────
  return (
    <div>
      <TeamsHeader
        isAdmin={isAdmin}
        isSuperadmin={isSuperadmin}
        onNewUser={() => {
          setUserTeamId(isSuperadmin ? "" : (currentUser?.team_id ?? ""));
          setUserDialogOpen(true);
        }}
        onNewTeam={() => setTeamDialogOpen(true)}
        onGroupOrder={() => setGroupOrderOpen(true)}
        onShowIntro={intro.hidden ? intro.show : undefined}
      />

      {!intro.hidden && <TeamsIntro onDismiss={intro.hide} />}

      <StatTicker
        className="mb-6"
        stats={[
          { label: "Teams", value: teams.length },
          { label: "Users", value: allUsers.length },
          { label: "Assigned servers", value: assignedHostnames.size },
          { label: "Unassigned servers", value: unassignedHosts.length },
        ]}
      />

      {loading && (
        <div className="flex justify-center py-16">
          <Loader2 className="size-6 animate-spin text-text-faint" />
        </div>
      )}

      {!loading && (
        <TeamCardsGrid
          teams={teams}
          isSuperadmin={isSuperadmin}
          isAdmin={isAdmin}
          roleLabel={nameOf}
          customRoles={customRoles}
          currentUserTeamId={currentUser?.team_id}
          linkedGroupsByTeam={linkedGroupsByTeam}
          onDeleteTeam={(id) => setConfirmDeleteTeamId(id)}
          onRemoveFromTeam={(userId, teamId) => setConfirmRemoveMember({ userId, teamId })}
          onChangePassword={(u) => {
            setChangePwUser(u);
            setNewPw("");
          }}
          onUnassignHost={handleUnassignHost}
          onAssignHostRequest={(teamId) => {
            setAssignDialogTeamId(teamId);
            setSelectedHosts([]);
            setHostSearch("");
          }}
          onAddMemberRequest={(teamId) => {
            setAddMemberDialogTeamId(teamId);
            setMemberSearch("");
          }}
          onAssignGroupRequest={(teamId) => {
            setLinkGroupDialogTeamId(teamId);
            setSelectedLinkGroups([]);
            setLinkGroupSearch("");
          }}
          hostStatusColor={hostStatusColor}
          onRolesUpdated={() => void load(true)}
          showToast={(msg, sev) => setSnack({ msg, sev })}
        />
      )}

      {!loading && unassignedHosts.length > 0 && (
        <UnassignedServersSection unassignedHosts={unassignedHosts} />
      )}

      <CreateTeamWizard
        open={teamDialogOpen}
        onClose={() => setTeamDialogOpen(false)}
        teamName={teamName}
        setTeamName={setTeamName}
        teamDesc={teamDesc}
        setTeamDesc={setTeamDesc}
        existingNames={teams.map((t) => t.name)}
        submitting={creatingTeam}
        onCreate={() => void handleCreateTeam()}
      />

      <GroupOrderDialog
        open={groupOrderOpen}
        onClose={() => setGroupOrderOpen(false)}
        showToast={(msg, sev) => setSnack({ msg, sev })}
      />

      <CreateUserDialog
        open={userDialogOpen}
        onClose={() => setUserDialogOpen(false)}
        username={username}
        setUsername={setUsername}
        userPassword={userPassword}
        setUserPassword={setUserPassword}
        userEmail={userEmail}
        setUserEmail={setUserEmail}
        userRoles={userRoles}
        setUserRoles={setUserRoles}
        currentUserRoles={currentUser?.roles ?? []}
        teams={teams}
        userTeamId={userTeamId}
        setUserTeamId={setUserTeamId}
        onCreate={() => void handleCreateUser()}
      />

      <AddMemberDialog
        addMemberDialogTeamId={addMemberDialogTeamId}
        addMemberTeam={addMemberTeam}
        addableUsers={addableUsers}
        selectedMembers={selectedMembers}
        setSelectedMembers={setSelectedMembers}
        memberSearch={memberSearch}
        setMemberSearch={setMemberSearch}
        onClose={() => {
          setAddMemberDialogTeamId(null);
          setSelectedMembers([]);
          setMemberSearch("");
        }}
        onAdd={() => void handleAddMembers()}
      />

      <AssignHostsDialog
        assignDialogTeamId={assignDialogTeamId}
        onClose={closeAssignDialog}
        selectedHosts={selectedHosts}
        setSelectedHosts={setSelectedHosts}
        selectedGroups={selectedGroups}
        setSelectedGroups={setSelectedGroups}
        groupHostMap={groupHostMap}
        assignMode={assignMode}
        setAssignMode={setAssignMode}
        assignableHosts={assignableHosts}
        hostSearch={hostSearch}
        setHostSearch={setHostSearch}
        assignableGroups={assignableGroups}
        groupSearch={groupSearch}
        setGroupSearch={setGroupSearch}
        teams={teams}
        onAssign={() => void handleAssignHost()}
      />

      <AssignGroupsToTeamDialog
        teamId={linkGroupDialogTeamId}
        teamName={linkGroupDialogTeam?.name}
        onClose={closeLinkGroupDialog}
        assignableGroups={assignableLinkGroups}
        selectedGroups={selectedLinkGroups}
        setSelectedGroups={setSelectedLinkGroups}
        search={linkGroupSearch}
        setSearch={setLinkGroupSearch}
        onAssign={() => void handleAssignGroups()}
      />

      <ChangePasswordDialog
        changePwUser={changePwUser}
        newPw={newPw}
        setNewPw={setNewPw}
        onClose={() => setChangePwUser(null)}
        onSave={() => void handleChangePassword()}
      />

      <ConfirmDelete
        open={confirmDeleteTeamId !== null}
        name={teams.find((t) => t.id === confirmDeleteTeamId)?.name ?? ""}
        description="This permanently deletes the team and removes its server assignments. It also deletes the Zabbix user group and host group with the same name, so the members lose the Zabbix permissions that came from the team (the people themselves are not deleted). If Zabbix refuses part of that, for example because a host would be left with no group, you will be told what remains. This cannot be undone."
        onConfirm={async () => {
          if (confirmDeleteTeamId === null) {
            return;
          }
          await handleDeleteTeam(confirmDeleteTeamId);
          setConfirmDeleteTeamId(null);
        }}
        onClose={() => setConfirmDeleteTeamId(null)}
      />

      <ConfirmDelete
        open={confirmRemoveMember !== null}
        name=""
        description="This will remove the user from this team. The user account will not be deleted — they can be added back at any time."
        onConfirm={async () => {
          if (confirmRemoveMember === null) {
            return;
          }
          await handleRemoveFromTeam(confirmRemoveMember.userId, confirmRemoveMember.teamId);
          setConfirmRemoveMember(null);
        }}
        onClose={() => setConfirmRemoveMember(null)}
      />

      <Toast state={toastState} onClose={() => setSnack(null)} />
    </div>
  );
};
