from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import User_Management as um
from Auth import get_current_user, require_teams, require_teams_create
from api.deps import (
    forbid_higher_privileged,
    is_global_viewer,
    live_team_id,
    reject_unknown_roles,
    require_own_team,
)
from api.managers import host_bot, sync_bot
from api.schemas import HostAssignRequest, MemberRequest, TeamRequest


class TeamRolesRequest(BaseModel):
    roles: list[str]


class TeamDisplayOrderRequest(BaseModel):
    display_order: int


class TeamGroupLinkRequest(BaseModel):
    group_name: str


router = APIRouter(tags=["Teams"])


@router.get("/teams/overview", tags=["Teams"], summary="Teams with members and hosts")
def teams_overview(current_user: dict = Depends(get_current_user)):
    # root and auditor see all teams; everyone else sees only their own
    team_filter = None if is_global_viewer(current_user) else live_team_id(current_user)
    return {"teams": um.get_overview(team_id=team_filter)}


@router.get(
    "/teams/mine",
    tags=["Teams"],
    summary="Caller's own teams, ordered for the group-order reorder list",
)
def list_my_teams(current_user: dict = Depends(get_current_user)):
    """root/auditor manage the order for every team (they have no personal team
    membership of their own); everyone else only their own team(s)."""
    if is_global_viewer(current_user):
        teams = sorted(um.list_teams(), key=lambda t: (t["display_order"], t["name"]))
        return {"teams": teams}
    user_id = int(current_user.get("sub", 0) or 0)
    return {"teams": um.get_user_teams_ordered(user_id) if user_id else []}


@router.get("/teams", tags=["Teams"], summary="List teams")
def list_teams(current_user: dict = Depends(get_current_user)):
    """root/auditor see every team; everyone else only the teams they belong to."""
    teams = um.list_teams()
    if is_global_viewer(current_user):
        return {"teams": teams}
    user_id = int(current_user.get("sub", 0) or 0)
    mine = {t["id"] for t in um.get_user_teams_ordered(user_id)} if user_id else set()
    return {"teams": [t for t in teams if t["id"] in mine]}


@router.post("/teams", tags=["Teams"], summary="Create team", status_code=201)
def create_team(data: TeamRequest, current_user: dict = Depends(require_teams_create)):
    result = um.create_team(data.name, data.description or "")
    if not result:
        raise HTTPException(
            status_code=400, detail="Failed to create team. Name may already exist."
        )
    sync_bot.push_team(data.name)
    return result


@router.delete("/teams/{team_id}", tags=["Teams"], summary="Delete team")
def delete_team(team_id: int, current_user: dict = Depends(require_teams_create)):
    team_name = um.get_team_name(team_id)
    if not um.delete_team(team_id):
        raise HTTPException(status_code=404, detail="Team not found.")
    warnings = sync_bot.delete_team(team_name) if team_name else []
    return {"message": "Team deleted.", "warnings": warnings}


@router.post(
    "/teams/{team_id}/hosts",
    tags=["Teams"],
    summary="Assign host to team",
    status_code=201,
)
def assign_host(team_id: int, data: HostAssignRequest, current_user: dict = Depends(require_teams)):
    if "root" not in current_user.get("roles", []) and live_team_id(current_user) != team_id:
        raise HTTPException(status_code=403, detail="You can only assign hosts to your own team.")
    if not um.assign_host(team_id, data.hostname):
        raise HTTPException(status_code=400, detail="Failed to assign host.")
    team_name = um.get_team_name(team_id)
    if team_name:
        host_bot.tag_host(data.hostname, team_name)
        sync_bot.push_host_to_team(data.hostname, team_name)
    return {"message": "Host assigned."}


@router.delete("/teams/{team_id}/hosts/{hostname}", tags=["Teams"], summary="Remove host from team")
def unassign_host(team_id: int, hostname: str, current_user: dict = Depends(require_teams)):
    if "root" not in current_user.get("roles", []) and live_team_id(current_user) != team_id:
        raise HTTPException(status_code=403, detail="You can only remove hosts from your own team.")
    team_name = um.get_team_name(team_id)
    if not um.unassign_host(team_id, hostname):
        raise HTTPException(status_code=404, detail="Host assignment not found.")
    # Remove only this team's tag — the host may still belong to other teams
    # which each have their own 'team' tag value.
    if team_name:
        host_bot.untag_host(hostname, team_name)
    if team_name:
        sync_bot.remove_host_from_team(hostname, team_name)
    return {"message": "Host removed from team."}


@router.post(
    "/teams/{team_id}/members",
    tags=["Teams"],
    summary="Add existing user to a team",
    status_code=201,
)
def add_team_member(team_id: int, data: MemberRequest, current_user: dict = Depends(require_teams)):
    require_own_team(current_user, team_id, "You can only manage your own team's members.")
    user = um.get_user_by_id(data.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")
    forbid_higher_privileged(current_user, user)
    if not um.add_team_membership(data.user_id, team_id):
        raise HTTPException(status_code=400, detail="Failed to add member.")
    team_name = um.get_team_name(team_id)
    if user and team_name:
        sync_bot.push_user(user["username"], "", user["roles"], team_name)
    return {"message": "Member added."}


@router.delete(
    "/teams/{team_id}/members/{user_id}",
    tags=["Teams"],
    summary="Remove a user from a team (membership only)",
)
def remove_team_member(team_id: int, user_id: int, current_user: dict = Depends(require_teams)):
    require_own_team(current_user, team_id, "You can only manage your own team's members.")
    target = um.get_user_by_id(user_id)
    if target:
        forbid_higher_privileged(current_user, target)
    if not um.remove_team_membership(user_id, team_id):
        raise HTTPException(status_code=404, detail="Membership not found.")
    return {"message": "Member removed from team."}


@router.get("/teams/{team_id}/roles", tags=["Teams"], summary="Get team roles")
def get_team_roles(team_id: int, current_user: dict = Depends(require_teams)):
    require_own_team(current_user, team_id, "You can only view your own team's roles.")
    return {"roles": um.get_team_roles(team_id)}


@router.put("/teams/{team_id}/roles", tags=["Teams"], summary="Set team roles")
def set_team_roles(
    team_id: int, body: TeamRolesRequest, current_user: dict = Depends(require_teams)
):
    from Auth import can_grant_roles

    require_own_team(current_user, team_id, "You can only change your own team's roles.")
    reject_unknown_roles(body.roles)
    # Judge only what actually changes: a team lead can't add or remove a role above their own,
    # but may still adjust other roles on a team where root has set (say) Auditor.
    changed = set(body.roles) ^ set(um.get_team_roles(team_id))
    if not can_grant_roles(current_user.get("roles", []), list(changed)):
        raise HTTPException(status_code=403, detail="Cannot grant roles higher than your own.")
    if not um.set_team_roles(team_id, body.roles):
        raise HTTPException(status_code=404, detail="Team not found.")


@router.put(
    "/teams/{team_id}/display-order",
    tags=["Teams"],
    summary="Set a team's display order in team-scoped group pickers",
)
def set_team_display_order(
    team_id: int, body: TeamDisplayOrderRequest, current_user: dict = Depends(require_teams)
):
    # The reorder list covers every team the caller belongs to, so membership (not just the
    # home team) is what allows it.
    user_id = int(current_user.get("sub", 0) or 0)
    if not is_global_viewer(current_user) and team_id not in {
        t["id"] for t in um.get_user_teams_ordered(user_id)
    }:
        raise HTTPException(status_code=403, detail="You can only reorder your own teams.")
    if not um.set_team_display_order(team_id, body.display_order):
        raise HTTPException(status_code=404, detail="Team not found.")
    return {"ok": True}


@router.get(
    "/teams/{team_id}/groups",
    tags=["Teams"],
    summary="Zabbix host groups explicitly linked to a team",
)
def list_team_groups(team_id: int, current_user: dict = Depends(require_teams)):
    require_own_team(current_user, team_id, "You can only view your own team's host groups.")
    return {"groups": um.list_team_linked_groups(team_id)}


@router.post(
    "/teams/{team_id}/groups",
    tags=["Teams"],
    summary="Link a Zabbix host group to a team",
    status_code=201,
)
def link_team_group(
    team_id: int, body: TeamGroupLinkRequest, current_user: dict = Depends(require_teams)
):
    require_own_team(current_user, team_id, "You can only link host groups to your own team.")
    name = body.group_name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Group name is required.")
    if not um.link_team_group(team_id, name):
        raise HTTPException(status_code=400, detail="Failed to link host group.")
    return {"ok": True}


@router.delete(
    "/teams/{team_id}/groups/{group_name}",
    tags=["Teams"],
    summary="Unlink a Zabbix host group from a team",
)
def unlink_team_group(team_id: int, group_name: str, current_user: dict = Depends(require_teams)):
    require_own_team(current_user, team_id, "You can only unlink host groups from your own team.")
    if not um.unlink_team_group(team_id, group_name):
        raise HTTPException(status_code=404, detail="Link not found.")
    return {"ok": True}
