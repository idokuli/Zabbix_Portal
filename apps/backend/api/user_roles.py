"""Give or take away one role on users — the logic behind the Roles page's "People with this
role" section. It applies the same rules as editing a user in the Users page: own team only for
non-root, never someone who outranks you, and only roles whose permissions you hold yourself."""

from fastapi import HTTPException

import User_Management as um
from Auth import can_grant_roles
from api.deps import forbid_higher_privileged, live_team_id, reject_unknown_roles
from api.managers import sync_bot
from api.routes.users import forbid_removing_last_root


def _check_role_allowed(current_user: dict, key: str) -> None:
    reject_unknown_roles([key])
    if not can_grant_roles(current_user.get("roles", []), [key]):
        raise HTTPException(
            status_code=403,
            detail="You can only give or take away roles whose permissions you hold yourself.",
        )


def _manageable_user(current_user: dict, user_id: int) -> dict:
    target = um.get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if "root" not in current_user.get("roles", []) and target.get("team_id") != live_team_id(
        current_user
    ):
        raise HTTPException(status_code=403, detail="You can only change users in your own team.")
    forbid_higher_privileged(current_user, target)
    return target


def _save_roles(target: dict, roles: list[str]) -> None:
    team_id = target.get("team_id")
    if not um.update_user_profile(
        target["id"], roles, team_id, list(target.get("restrictions") or [])
    ):
        raise HTTPException(status_code=400, detail="Failed to update the user's roles.")
    sync_bot.push_user(
        target["username"], "", roles, um.get_team_name(team_id) if team_id else None
    )


def add_role_to_users(current_user: dict, key: str, user_ids: list[int]) -> int:
    """Add `key` to every listed user; returns how many actually changed. All users are checked
    first, so a refused one stops the whole request instead of leaving it half done."""
    _check_role_allowed(current_user, key)
    targets = [_manageable_user(current_user, uid) for uid in dict.fromkeys(user_ids)]
    changed = 0
    for target in targets:
        roles = list(target.get("roles") or [])
        if key in roles:
            continue
        _save_roles(target, [*roles, key])
        changed += 1
    return changed


def remove_role_from_user(current_user: dict, key: str, user_id: int) -> None:
    _check_role_allowed(current_user, key)
    target = _manageable_user(current_user, user_id)
    roles = list(target.get("roles") or [])
    if key not in roles:
        raise HTTPException(status_code=404, detail="That user doesn't have this role.")
    remaining = [r for r in roles if r != key]
    if not remaining:
        if key == "member":
            raise HTTPException(status_code=400, detail="A user needs at least one role.")
        remaining = ["member"]  # read-only baseline instead of leaving them with no role at all
    forbid_removing_last_root(target, remaining)
    _save_roles(target, remaining)
