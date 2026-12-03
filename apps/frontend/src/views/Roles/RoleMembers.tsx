"use client";
import { Loader2, Plus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MultiSelect } from "@/components/ui/multi-select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type UserRow } from "../../app/api";
import type { PortalRole } from "../../app/api/portalRoles";
import { canManageUser } from "../Users/shared";

const shownName = (u: UserRow) => u.display_name?.trim() || u.username;

// Who has this role, with add and remove. What you may do mirrors the server: only roles whose
// permissions you hold, never someone who outranks you, and only your own team unless you're
// root. The server re-checks every one of these; this just avoids offering what it would refuse.
export const RoleMembers = ({
  role,
  users,
  isRoot,
  onChanged,
  say,
}: {
  role: PortalRole;
  users: UserRow[];
  isRoot: boolean;
  onChanged: () => Promise<void>;
  say: (message: string, severity: "success" | "error") => void;
}) => {
  const [addOpen, setAddOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState<number | "add" | null>(null);

  const holders = useMemo(
    () => users.filter((u) => (u.roles ?? []).includes(role.key)),
    [users, role.key],
  );
  const candidates = useMemo(
    () =>
      users.filter((u) => !(u.roles ?? []).includes(role.key) && canManageUser(isRoot, u.roles)),
    [users, role.key, isRoot],
  );

  const run = async (token: number | "add", action: () => Promise<{ message: string }>) => {
    setBusy(token);
    try {
      say((await action()).message, "success");
      await onChanged();
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : String(e), "error");
      return false;
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    const ok = await run("add", () => api.addPortalRoleMembers(role.key, picked.map(Number)));
    if (ok) {
      setAddOpen(false);
      setPicked([]);
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-text">
          People with this role{" "}
          <span className="font-normal text-text-muted">({holders.length})</span>
        </p>
        {role.can_assign && (
          <Button
            size="sm"
            variant="outline"
            className="normal-case"
            disabled={candidates.length === 0}
            onClick={() => setAddOpen(true)}
          >
            <Plus className="size-3.5" />
            Add people
          </Button>
        )}
      </div>
      {!role.can_assign && (
        <p className="mb-2 text-xs text-text-muted">
          You can't give or take away this role: it includes permissions you don't hold yourself.
        </p>
      )}
      {holders.length === 0 ? (
        <p className="text-sm text-text-faint">
          Nobody{isRoot ? "" : " in your team"} has this role.
        </p>
      ) : (
        <ul className="ov-scrollbar max-h-56 divide-y divide-border/50 overflow-y-auto rounded-[var(--radius-sm)] border border-border">
          {holders.map((u) => {
            const removable = role.can_assign && canManageUser(isRoot, u.roles);
            return (
              <li key={u.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
                <span className="min-w-0 flex-1 truncate font-medium text-text">
                  {shownName(u)}
                </span>
                {u.team_name ? (
                  <Badge variant="neutral">{u.team_name}</Badge>
                ) : (
                  <span className="text-xs text-text-faint">No team</span>
                )}
                {removable && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        type="button"
                        aria-label={`Remove ${role.name} from ${shownName(u)}`}
                        disabled={busy !== null}
                        onClick={() =>
                          void run(u.id, () => api.removePortalRoleMember(role.key, u.id))
                        }
                        className="cursor-pointer rounded p-1 text-text-faint hover:text-danger disabled:opacity-50"
                      >
                        {busy === u.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <X className="size-3.5" />
                        )}
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>Remove this role from them</TooltipContent>
                  </Tooltip>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={addOpen} onOpenChange={(v) => !v && setAddOpen(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Give “{role.name}” to people</DialogTitle>
          </DialogHeader>
          <MultiSelect
            options={candidates.map((u) => ({
              value: String(u.id),
              label: u.team_name ? `${shownName(u)} · ${u.team_name}` : shownName(u),
            }))}
            value={picked}
            onChange={setPicked}
            placeholder="Choose people…"
          />
          <p className="text-xs text-text-muted">
            They keep their other roles. The role applies the next time they sign in.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddOpen(false)} className="normal-case">
              Cancel
            </Button>
            <Button
              onClick={() => void add()}
              disabled={picked.length === 0 || busy === "add"}
              className="normal-case"
            >
              {busy === "add" ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                `Give role${picked.length > 1 ? ` to ${picked.length} people` : ""}`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};
