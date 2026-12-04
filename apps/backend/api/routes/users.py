import logging
from fastapi import APIRouter, Depends, HTTPException
import User_Management as um
from Auth import (
    RESTRICTION_TOKENS,
    can_grant_roles,
    get_current_user,
    hash_password,
    require_users,
)
from api.deps import forbid_higher_privileged, live_team_id, reject_unknown_roles
from api.managers import sync_bot
from api.schemas import PasswordChangeRequest, UserRequest, UserUpdateRequest

logger = logging.getLogger(__name__)
router = APIRouter(tags=["Users"])

_USER_NOT_FOUND = "User not found."


@router.get(
    "/users/me/notification-groups",
    tags=["Users"],
    summary="Caller's own notification host-group scope",
)
def get_my_notification_groups(current_user: dict = Depends(get_current_user)):
    """Any authenticated user can read their own scope (used by the notification-polling
    hook) — unlike editing it, which needs users.manage via PUT /users/{id}."""
    user_id = int(current_user.get("sub", 0) or 0)
    return {"groups": um.list_user_notification_groups(user_id) if user_id else []}


def _clean_restrictions(restrictions: list[str]) -> list[str]:
    return [r for r in restrictions if r in RESTRICTION_TOKENS]


def _actor_id(current_user: dict) -> int:
    return int(current_user.get("sub") or current_user.get("id") or 0)


def forbid_removing_last_root(target: dict, new_roles: list[str] | None = None) -> None:
    """Deleting or demoting the only root would lock everyone out of user management."""
    if "root" not in (target.get("roles") or []):
        return
    if new_roles is not None and "root" in new_roles:
        return
    if um.count_users_with_role("root") <= 1:
        raise HTTPException(
            status_code=400,
            detail="This is the only root account, so it can't be removed or demoted.",
        )


@router.get("/users", tags=["Users"], summary="List users")
def list_users(current_user: dict = Depends(require_users)):
    """root sees all users; team_lead sees only users in their own team."""
    if "root" in current_user.get("roles", []):
        return {"users": um.list_users()}
    team_id = live_team_id(current_user)
    if not team_id:
        return {"users": []}
    return {"users": um.list_users(team_id=team_id)}


@router.put("/users/{user_id}", tags=["Users"], summary="Update user roles and team")
def update_user(user_id: int, data: UserUpdateRequest, current_user: dict = Depends(require_users)):
    target = um.get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail=_USER_NOT_FOUND)
    if "root" not in current_user.get("roles", []) and target.get("team_id") != live_team_id(
        current_user
    ):
        raise HTTPException(status_code=403, detail="You can only edit users in your own team.")
    forbid_higher_privileged(current_user, target)
    if "root" not in current_user.get("roles", []) and data.team_id != target.get("team_id"):
        raise HTTPException(status_code=403, detail="Only root can move a user to another team.")
    reject_unknown_roles(data.roles)
    if not can_grant_roles(current_user.get("roles", []), data.roles):
        raise HTTPException(status_code=403, detail="You cannot assign roles higher than your own.")
    forbid_removing_last_root(target, data.roles)
    restrictions = _clean_restrictions(data.restrictions)
    if not um.update_user_profile(user_id, data.roles, data.team_id, restrictions):
        raise HTTPException(status_code=400, detail="Failed to update user.")
    # None = the caller didn't send the field, so leave the saved scope alone.
    if data.notification_groups is not None and not um.set_user_notification_groups(
        user_id, data.notification_groups
    ):
        raise HTTPException(status_code=400, detail="Failed to save notification groups.")
    team_name = um.get_team_name(data.team_id) if data.team_id else None
    sync_bot.push_user(target["username"], "", data.roles, team_name)
    return {"message": "User updated."}


@router.post("/users", tags=["Teams"], summary="Create user", status_code=201)
def create_user(data: UserRequest, current_user: dict = Depends(require_users)):
    if len(data.password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    if "root" not in current_user.get("roles", []) and data.team_id != live_team_id(current_user):
        raise HTTPException(status_code=403, detail="You can only create users in your own team.")
    reject_unknown_roles(data.roles or ["member"])
    if not can_grant_roles(current_user.get("roles", []), data.roles or ["member"]):
        raise HTTPException(status_code=403, detail="You cannot assign roles higher than your own.")
    roles = data.roles or ["member"]
    # Accounts the portal creates are stored lowercase, so every new row has one canonical
    # form and lookups can never match two rows. Legacy rows written with other casing
    # (seeded `Admin`, Zabbix-synced logins) are left alone — the case-insensitive lookup
    # in um.get_user_by_username still resolves those.
    username = data.username.strip().lower()
    result = um.create_user(
        username,
        hash_password(data.password),
        data.email or "",
        roles,
        data.team_id,
        restrictions=_clean_restrictions(data.restrictions),
    )
    if not result:
        raise HTTPException(
            status_code=400, detail="Failed to create user. Username may already exist."
        )
    if data.notification_groups and not um.set_user_notification_groups(
        result["id"], data.notification_groups
    ):
        # The account exists by now, so don't fail the request: the scope stays unrestricted.
        logger.warning("User %s created without their notification groups.", result["id"])
    team_name = um.get_team_name(data.team_id) if data.team_id else None
    sync_bot.push_user(username, data.password, roles, team_name)
    return result


@router.put("/users/{user_id}/password", tags=["Teams"], summary="Change user password")
def change_password(
    user_id: int,
    data: PasswordChangeRequest,
    current_user: dict = Depends(require_users),
):
    if len(data.new_password) < 8:
        raise HTTPException(status_code=400, detail="Password must be at least 8 characters long.")
    target = um.get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail=_USER_NOT_FOUND)
    if "root" not in current_user.get("roles", []) and target.get("team_id") != live_team_id(
        current_user
    ):
        raise HTTPException(
            status_code=403,
            detail="You can only change passwords for users in your own team.",
        )
    forbid_higher_privileged(current_user, target)
    if not um.update_password(user_id, hash_password(data.new_password)):
        raise HTTPException(status_code=400, detail="Failed to update password.")
    sync_bot.update_password(target["username"], data.new_password)
    return {"message": "Password updated."}


@router.delete("/users/{user_id}", tags=["Teams"], summary="Delete user")
def delete_user(user_id: int, current_user: dict = Depends(require_users)):
    target = um.get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail=_USER_NOT_FOUND)
    if "root" not in current_user.get("roles", []) and target.get("team_id") != live_team_id(
        current_user
    ):
        raise HTTPException(status_code=403, detail="You can only delete users in your own team.")
    forbid_higher_privileged(current_user, target)
    if target["id"] == _actor_id(current_user):
        raise HTTPException(status_code=400, detail="You can't delete your own account.")
    forbid_removing_last_root(target)
    if not um.delete_user(user_id):
        raise HTTPException(status_code=404, detail=_USER_NOT_FOUND)
    sync_bot.delete_user(target["username"])
    return {"message": "User deleted."}
