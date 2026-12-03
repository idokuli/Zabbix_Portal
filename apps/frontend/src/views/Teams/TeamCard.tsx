"use client";

import type { VariantProps } from "class-variance-authority";
import {
  ChevronDown,
  ChevronRight,
  KeyRound,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Badge, type badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import type { Team, TeamUser } from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";
import { teamsApi } from "../../app/api/teams";
import { canManageUser } from "../Users/shared";

type BadgeVariant = VariantProps<typeof badgeVariants>["variant"];

const roleVariant = (r: string): BadgeVariant =>
  r === "root"
    ? "danger"
    : r === "team_lead"
      ? "accent"
      : r === "operator"
        ? "info"
        : r === "auditor"
          ? "warning"
          : "neutral";

type TeamCardProps = {
  team: Team;
  canManage: boolean;
  /** Root may do everything; anyone else can't manage root/auditor accounts or grant Auditor. */
  actorIsRoot: boolean;
  /** Turns a role key into the name people see (custom roles are stored by slug). */
  roleLabel: (key: string) => string;
  /** Roles made on the Roles page; offered as extra roles alongside the built-in ones. */
  customRoles: PortalRole[];
  canDeleteTeam: boolean;
  onDeleteTeam: (id: number) => void;
  onRemoveFromTeam: (userId: number, teamId: number) => void;
  onChangePassword: (user: TeamUser) => void;
  onUnassignHost: (teamId: number, hostname: string) => void;
  onAssignHost: () => void;
  onAddMember: () => void;
  onAssignGroup: () => void;
  hostStatusColor: (hostname: string) => "success" | "default";
  hostOtherTeams: (hostname: string) => string[];
  onRolesUpdated: () => void;
  showToast: (msg: string, sev: "success" | "error") => void;
  linkedGroups: string[];
};

const sourceLabel = (src?: string) =>
  src === "ldap" ? "LDAP" : src === "zabbix" ? "Zabbix" : "Local";

const sourceVariant = (src?: string): BadgeVariant =>
  src === "ldap" ? "info" : src === "zabbix" ? "warning" : "neutral";

const ASSIGNABLE_ROLES = ["team_lead", "operator", "auditor", "member"] as const;

export const TeamCard = ({
  team,
  canManage,
  actorIsRoot,
  roleLabel,
  customRoles,
  canDeleteTeam,
  onDeleteTeam,
  onRemoveFromTeam,
  onChangePassword,
  onUnassignHost,
  onAssignHost,
  onAddMember,
  onAssignGroup,
  hostStatusColor,
  hostOtherTeams,
  onRolesUpdated,
  showToast,
  linkedGroups,
}: TeamCardProps) => {
  const [expandedUserId, setExpandedUserId] = useState<number | null>(null);
  const [serversOpen, setServersOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const [pendingRoles, setPendingRoles] = useState<string[]>(team.roles ?? []);
  const [savingRoles, setSavingRoles] = useState(false);
  const rolesChanged =
    JSON.stringify([...pendingRoles].sort()) !== JSON.stringify([...(team.roles ?? [])].sort());

  const toggleRole = (r: string) =>
    setPendingRoles((prev) => (prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]));

  const handleSaveRoles = async () => {
    setSavingRoles(true);
    try {
      await teamsApi.setTeamRoles(team.id, pendingRoles);
      showToast(
        "Team permissions updated. Members get them the next time they sign in.",
        "success",
      );
      onRolesUpdated();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setSavingRoles(false);
    }
  };

  const handleUnlinkGroup = async (groupName: string) => {
    try {
      await teamsApi.unlinkTeamGroup(team.id, groupName);
      showToast(`"${groupName}" unlinked from ${team.name}.`, "success");
      onRolesUpdated();
    } catch (e) {
      showToast(e instanceof Error ? e.message : String(e), "error");
    }
  };

  return (
    <div className="flex h-full flex-col gap-4 rounded-[var(--radius-lg)] border border-border bg-surface p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xl font-semibold tracking-tight text-text">{team.name}</p>
          {team.description && <p className="text-sm text-text-muted">{team.description}</p>}
        </div>
        {canDeleteTeam && (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={`Delete team ${team.name}`}
                onClick={() => onDeleteTeam(team.id)}
                className="cursor-pointer rounded p-1 text-text-faint hover:text-danger"
              >
                <Trash2 className="size-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Delete team</TooltipContent>
          </Tooltip>
        )}
      </div>

      <div className="h-px bg-border" />

      {/* Members */}
      <div>
        <p className="text-xs font-semibold text-text-muted">Members ({team.users.length})</p>
        <div className="mt-1.5 flex flex-col gap-1.5">
          {team.users.length === 0 ? (
            <p className="text-sm text-text-faint">No members</p>
          ) : (
            team.users.map((u: TeamUser) => {
              const isExpanded = expandedUserId === u.id;
              const displayName = u.display_name?.trim() || u.username;
              return (
                <div
                  key={u.id}
                  className="overflow-hidden rounded-[var(--radius-sm)] border border-border"
                >
                  {/* biome-ignore lint/a11y/useSemanticElements: row wraps real interactive controls (reset/remove buttons), so it can't itself be a <button> */}
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setExpandedUserId(isExpanded ? null : u.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        setExpandedUserId(isExpanded ? null : u.id);
                      }
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 bg-surface-raised px-2 py-1.5 text-left hover:bg-surface-raised/70"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {isExpanded ? (
                        <ChevronDown className="size-[15px] shrink-0 text-text-faint" />
                      ) : (
                        <ChevronRight className="size-[15px] shrink-0 text-text-faint" />
                      )}
                      <span className="truncate text-[0.82rem] font-semibold text-text">
                        {displayName}
                      </span>
                      {(u.roles ?? []).map((r) => (
                        <Badge key={r} variant={roleVariant(r)}>
                          {roleLabel(r)}
                        </Badge>
                      ))}
                    </div>
                    {canManage && canManageUser(actorIsRoot, u.roles) && (
                      <div className="flex shrink-0 items-center gap-0.5">
                        {u.source !== "ldap" && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <button
                                type="button"
                                aria-label={`Reset password for ${displayName}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onChangePassword(u);
                                }}
                                className="cursor-pointer rounded p-1 text-text-faint hover:text-warning"
                              >
                                <KeyRound className="size-3.5" />
                              </button>
                            </TooltipTrigger>
                            <TooltipContent>Reset password</TooltipContent>
                          </Tooltip>
                        )}
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <button
                              type="button"
                              aria-label={`Remove ${displayName} from team`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveFromTeam(u.id, team.id);
                              }}
                              className="cursor-pointer rounded p-1 text-text-faint hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </TooltipTrigger>
                          <TooltipContent>Remove from team</TooltipContent>
                        </Tooltip>
                      </div>
                    )}
                  </div>

                  {isExpanded && (
                    <div className="flex flex-wrap gap-4 border-t border-border bg-surface px-3 py-2">
                      <div>
                        <p className="text-xs text-text-faint">Login</p>
                        <p className="text-[0.78rem] font-medium text-text">{u.username}</p>
                      </div>
                      {u.display_name?.trim() && u.display_name !== u.username && (
                        <div>
                          <p className="text-xs text-text-faint">Display name</p>
                          <p className="text-[0.78rem] text-text">{u.display_name}</p>
                        </div>
                      )}
                      {u.email && (
                        <div>
                          <p className="text-xs text-text-faint">Email</p>
                          <p className="text-[0.78rem] text-text">{u.email}</p>
                        </div>
                      )}
                      <div>
                        <p className="text-xs text-text-faint">Source</p>
                        <Badge variant={sourceVariant(u.source)}>{sourceLabel(u.source)}</Badge>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="h-px bg-border" />

      {/* Servers */}
      <div className="flex-1">
        <button
          type="button"
          disabled={team.hosts.length === 0}
          onClick={() => setServersOpen((v) => !v)}
          className={cn(
            "flex w-full items-center gap-1",
            team.hosts.length > 0 ? "cursor-pointer" : "cursor-default",
          )}
        >
          <p className="flex-1 text-left text-xs font-semibold text-text-muted">
            Servers ({team.hosts.length})
          </p>
          {team.hosts.length > 0 &&
            (serversOpen ? (
              <ChevronDown className="size-4 text-text-faint" />
            ) : (
              <ChevronRight className="size-4 text-text-faint" />
            ))}
        </button>
        {serversOpen &&
          (team.hosts.length === 0 ? (
            <p className="mt-1 text-sm text-text-faint">No servers assigned</p>
          ) : (
            <div className="ov-scrollbar mt-1 max-h-[200px] overflow-y-auto rounded-[var(--radius-sm)] border border-border">
              {team.hosts.map((hostname: string) => {
                const otherTeams = hostOtherTeams(hostname);
                return (
                  <Tooltip key={hostname}>
                    <TooltipTrigger asChild>
                      <div className="flex items-center gap-2 border-b border-border px-2 py-1 last:border-0 hover:bg-surface-raised">
                        <span
                          className="size-[7px] shrink-0 rounded-full"
                          style={{
                            backgroundColor:
                              hostStatusColor(hostname) === "success"
                                ? "var(--color-success)"
                                : "var(--color-text-faint)",
                          }}
                        />
                        <span className="flex-1 truncate text-sm text-text">{hostname}</span>
                        {otherTeams.length > 0 && (
                          <span className="shrink-0 text-xs text-text-muted">
                            +{otherTeams.length}
                          </span>
                        )}
                        {canManage && (
                          <button
                            type="button"
                            aria-label={`Unassign ${hostname} from ${team.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnassignHost(team.id, hostname);
                            }}
                            className="cursor-pointer rounded p-0.5 text-text-faint hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    </TooltipTrigger>
                    {otherTeams.length > 0 && (
                      <TooltipContent>Also on: {otherTeams.join(", ")}</TooltipContent>
                    )}
                  </Tooltip>
                );
              })}
            </div>
          ))}
      </div>

      {canManage && (
        <>
          <div className="h-px bg-border" />
          <button
            type="button"
            aria-expanded={accessOpen}
            onClick={() => setAccessOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-1.5 text-left"
          >
            <SlidersHorizontal className="size-3.5 text-text-faint" />
            <span className="flex-1 text-xs font-semibold text-text-muted">
              Access settings
              <span className="ml-2 font-normal text-text-faint">
                {pendingRoles.length > 0
                  ? `Extra roles: ${pendingRoles.map(roleLabel).join(", ")}`
                  : "No extra roles"}
                {" · "}
                {linkedGroups.length} linked group{linkedGroups.length === 1 ? "" : "s"}
              </span>
            </span>
            {accessOpen ? (
              <ChevronDown className="size-4 text-text-faint" />
            ) : (
              <ChevronRight className="size-4 text-text-faint" />
            )}
          </button>
          {accessOpen && (
            <>
              <div>
                <p className="text-xs font-semibold text-text-muted">
                  Extra roles for every member
                </p>
                <p className="mb-2 mt-0.5 text-xs text-text-muted">
                  Everyone in this team gets these roles on top of their own — in every team they
                  belong to, not just this one — from their next sign-in. Leave empty unless the
                  whole team should have them.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ASSIGNABLE_ROLES.filter(
                    (r) => actorIsRoot || r !== "auditor" || pendingRoles.includes(r),
                  ).map((r) => {
                    const active = pendingRoles.includes(r);
                    const locked = r === "auditor" && !actorIsRoot;
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={locked}
                        title={locked ? "Only root can change Auditor" : undefined}
                        onClick={() => toggleRole(r)}
                        className={cn(
                          "cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                          active
                            ? "border-accent bg-accent-soft text-accent"
                            : "border-border-strong text-text-muted hover:bg-surface-raised",
                        )}
                      >
                        {roleLabel(r)}
                      </button>
                    );
                  })}
                  {customRoles
                    .filter((r) => r.can_assign || pendingRoles.includes(r.key))
                    .map((r) => {
                      const active = pendingRoles.includes(r.key);
                      return (
                        <button
                          key={r.key}
                          type="button"
                          disabled={!r.can_assign}
                          title={
                            r.can_assign ? undefined : "It has permissions you don't hold yourself"
                          }
                          onClick={() => toggleRole(r.key)}
                          className={cn(
                            "cursor-pointer rounded-[var(--radius-sm)] border px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
                            active
                              ? "border-accent bg-accent-soft text-accent"
                              : "border-border-strong text-text-muted hover:bg-surface-raised",
                          )}
                        >
                          {r.name}
                        </button>
                      );
                    })}
                </div>
                {rolesChanged && (
                  <div className="mt-2">
                    <Button
                      size="sm"
                      className="normal-case"
                      onClick={() => void handleSaveRoles()}
                      disabled={savingRoles}
                    >
                      <Save className="size-3.5" />
                      Save
                    </Button>
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-text-muted">Linked Host Groups</p>
                <p className="mb-2 mt-0.5 text-xs text-text-muted">
                  Beyond this team's own "{team.name}" group, link other Zabbix host groups this
                  team should also see in "Filter by group" pickers.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {linkedGroups.length === 0 ? (
                    <p className="text-xs text-text-faint">No additional groups linked.</p>
                  ) : (
                    linkedGroups.map((g) => (
                      <Badge key={g} variant="neutral" className="gap-1 pr-1">
                        {g}
                        <button
                          type="button"
                          aria-label={`Unlink ${g}`}
                          onClick={() => void handleUnlinkGroup(g)}
                          className="cursor-pointer rounded-full p-0.5 hover:bg-surface"
                        >
                          <X className="size-2.5" />
                        </button>
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </>
      )}

      {canManage && (
        <div className="mt-auto flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="normal-case" onClick={onAddMember}>
            <Plus className="size-3.5" />
            Add Member
          </Button>
          <Button variant="outline" size="sm" className="normal-case" onClick={onAssignHost}>
            <Plus className="size-3.5" />
            Assign Server
          </Button>
          <Button variant="outline" size="sm" className="normal-case" onClick={onAssignGroup}>
            <Plus className="size-3.5" />
            Assign Group
          </Button>
        </div>
      )}
    </div>
  );
};
