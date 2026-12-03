"use client";
import { Loader2, Lock, Trash2 } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { PermissionDef, PortalRole } from "../../app/api/portalRoles";
import { PermissionList } from "./PermissionList";

export type Draft = { name: string; description: string; permissions: Set<string> };

export const draftFromRole = (role: PortalRole | null): Draft => ({
  name: role?.name ?? "",
  description: role?.description ?? "",
  permissions: new Set(role?.permissions ?? []),
});

const sameSet = (a: Set<string>, b: Set<string>) =>
  a.size === b.size && [...a].every((x) => b.has(x));

export const isDirty = (draft: Draft, role: PortalRole | null) =>
  !role ||
  draft.name.trim() !== role.name ||
  draft.description.trim() !== role.description ||
  !sameSet(draft.permissions, new Set(role.permissions));

const Usage = ({ role }: { role: PortalRole }) => {
  const parts = [
    role.users > 0 && `${role.users} user${role.users === 1 ? "" : "s"}`,
    role.teams > 0 && `${role.teams} team${role.teams === 1 ? "" : "s"}`,
  ].filter(Boolean);
  return (
    <span className="text-xs text-text-muted">
      {parts.length > 0 ? `Used by ${parts.join(" and ")}` : "Not assigned to anyone"}
    </span>
  );
};

export const RoleEditor = ({
  role,
  draft,
  setDraft,
  catalog,
  mine,
  members,
  saving,
  onSave,
  onDiscard,
  onDelete,
}: {
  role: PortalRole;
  draft: Draft;
  setDraft: (next: Draft) => void;
  catalog: PermissionDef[];
  mine: Set<string>;
  /** "People with this role", shown between the details and the permission switches. */
  members?: ReactNode;
  saving: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onDelete: () => void;
}) => {
  const [showDeleteHelp, setShowDeleteHelp] = useState(false);
  const editable = role.can_edit;
  const dirty = isDirty(draft, role);
  const inUse = role.users > 0 || role.teams > 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5 rounded-[var(--radius-lg)] border border-border bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="m-0 text-lg font-semibold text-text">{role.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {role.builtin ? (
              <Badge variant="neutral" className="gap-1">
                <Lock className="size-3" />
                Built-in — can't be changed
              </Badge>
            ) : (
              <Badge variant="info">Custom</Badge>
            )}
            <Usage role={role} />
            {role.created_by_name && (
              <span className="text-xs text-text-muted">Created by {role.created_by_name}</span>
            )}
          </div>
        </div>
        {role.can_edit && (
          <div className="flex flex-col items-end gap-1">
            <Button
              variant="outline"
              size="sm"
              className="normal-case text-danger"
              onClick={() => (inUse ? setShowDeleteHelp((v) => !v) : onDelete())}
            >
              <Trash2 className="size-3.5" />
              Delete role
            </Button>
            {showDeleteHelp && inUse && (
              <p className="max-w-[260px] text-right text-xs text-text-muted">
                This role is still given to people or teams. Change their roles first, then delete
                it.
              </p>
            )}
          </div>
        )}
      </div>

      {editable ? (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="role-name">Name</Label>
            <Input
              id="role-name"
              value={draft.name}
              maxLength={60}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="Junior operator"
            />
          </div>
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <Label htmlFor="role-desc">Description</Label>
            <Textarea
              id="role-desc"
              rows={2}
              maxLength={300}
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              placeholder="What this role is for"
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-text-muted">{role.description || "No description."}</p>
      )}

      {members}

      <div>
        <div className="mb-2 flex items-baseline justify-between">
          <p className="text-sm font-semibold text-text">Permissions</p>
          <p className="text-xs text-text-muted">
            {draft.permissions.size} of {catalog.length} on
          </p>
        </div>
        {!editable && !role.builtin && (
          <p className="mb-2 text-xs text-text-muted">
            You can only change roles you created. Root can change any role.
          </p>
        )}
        <PermissionList
          catalog={catalog}
          selected={draft.permissions}
          editable={editable}
          mine={mine}
          onChange={(permissions) => setDraft({ ...draft, permissions })}
        />
      </div>

      {editable && (
        <div className="sticky bottom-0 flex items-center gap-2 border-t border-border bg-surface pt-3">
          <Button
            onClick={onSave}
            disabled={saving || !draft.name.trim() || !dirty}
            className="normal-case"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : "Save changes"}
          </Button>
          {dirty && (
            <Button variant="outline" onClick={onDiscard} disabled={saving} className="normal-case">
              Discard changes
            </Button>
          )}
        </div>
      )}
    </div>
  );
};
