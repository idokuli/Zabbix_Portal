"""Portal roles and permissions: list the catalog, and create/edit/delete custom roles.

A custom role is a name plus a set of permission keys (see permissions.py). You can only give a
role permissions you hold yourself, so creating a role is never a way to gain more access."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

import permissions as perms
import Portal_Roles
from api.user_roles import add_role_to_users, remove_role_from_user
from Auth import get_current_user, require_roles, require_users
from permissions import PERMISSION_KEYS, permissions_for_roles

router = APIRouter(tags=["Roles"])


class RoleBody(BaseModel):
    name: str = Field(min_length=2, max_length=60)
    description: str = Field(default="", max_length=300)
    permissions: list[str] = Field(default_factory=list)


class MembersBody(BaseModel):
    user_ids: list[int] = Field(min_length=1, max_length=200)


def _is_root(user: dict) -> bool:
    return "root" in user.get("roles", [])


def _actor_id(user: dict) -> int | None:
    try:
        return int(user.get("sub") or user.get("id") or 0) or None
    except (TypeError, ValueError):
        return None


def _can_manage(user: dict, role: dict) -> bool:
    """Root manages any role; anyone else only the roles they created."""
    return _is_root(user) or (
        role.get("created_by") is not None and role["created_by"] == _actor_id(user)
    )


def _clean_permissions(requested: list[str], user: dict) -> list[str]:
    unknown = sorted(set(requested) - PERMISSION_KEYS)
    if unknown:
        raise HTTPException(status_code=400, detail=f"Unknown permission(s): {', '.join(unknown)}.")
    too_much = sorted(set(requested) - permissions_for_roles(user.get("roles", [])))
    if too_much:
        names = ", ".join(perms.permission_label(k) for k in too_much)
        raise HTTPException(
            status_code=403,
            detail=f"You can only give a role permissions you hold yourself. Not allowed: {names}.",
        )
    # keep the catalog's order so the stored list is stable
    return [p.key for p in perms.PERMISSIONS if p.key in set(requested)]


def _public(role: dict, user: dict, counts: dict[str, dict[str, int]]) -> dict:
    key = role["key"]
    used = counts.get(key, {"users": 0, "teams": 0})
    mine = permissions_for_roles(user.get("roles", []))
    role_perms = set(role["permissions"])
    return {
        "key": key,
        "name": role["name"],
        "description": role.get("description", ""),
        "builtin": role.get("builtin", False),
        "permissions": [p.key for p in perms.PERMISSIONS if p.key in role_perms],
        "users": used["users"],
        "teams": used["teams"],
        "created_by_name": role.get("created_by_name"),
        "can_edit": not role.get("builtin", False) and _can_manage(user, role),
        # Whether the caller may give this role to someone (every permission it has is theirs).
        "can_assign": role_perms <= mine,
    }


@router.get("/portal-roles", tags=["Roles"], summary="Permission catalog and all roles")
def list_portal_roles(current_user: dict = Depends(get_current_user)):
    mine = permissions_for_roles(current_user.get("roles", []))
    if not mine & {"roles.manage", "users.manage", "teams.manage"}:
        raise HTTPException(status_code=403, detail="You don't have permission to view roles.")
    counts = Portal_Roles.assignment_counts()
    builtin = [
        {
            "key": k,
            "name": perms.BUILTIN_ROLES[k]["name"],
            "description": perms.BUILTIN_ROLES[k]["description"],
            "permissions": perms.BUILTIN_ROLES[k]["permissions"],
            "builtin": True,
        }
        for k in perms.BUILTIN_ORDER
    ]
    custom = Portal_Roles.list_roles()
    return {
        "permissions": [
            {"key": p.key, "label": p.label, "group": p.group, "description": p.description}
            for p in perms.PERMISSIONS
        ],
        "my_permissions": [p.key for p in perms.PERMISSIONS if p.key in mine],
        "roles": [_public(r, current_user, counts) for r in builtin + custom],
    }


@router.post("/portal-roles", tags=["Roles"], summary="Create a custom role", status_code=201)
def create_portal_role(body: RoleBody, current_user: dict = Depends(require_roles)):
    name = body.name.strip()
    key = perms.slugify_role_name(name)
    if len(key) < 2:
        raise HTTPException(status_code=400, detail="Use letters or numbers in the role name.")
    if perms.is_builtin_role(key) or key in perms.custom_roles_map():
        raise HTTPException(status_code=400, detail="A role with that name already exists.")
    permissions = _clean_permissions(body.permissions, current_user)
    if not Portal_Roles.create_role(
        key, name, body.description.strip(), permissions, _actor_id(current_user)
    ):
        raise HTTPException(status_code=400, detail="A role with that name already exists.")
    perms.invalidate_cache()
    return {"key": key, "message": f"Role '{name}' created."}


def _editable_role(key: str, user: dict) -> dict:
    if perms.is_builtin_role(key):
        raise HTTPException(status_code=400, detail="Built-in roles can't be changed.")
    role = Portal_Roles.get_role(key)
    if not role:
        raise HTTPException(status_code=404, detail="Role not found.")
    if not _can_manage(user, role):
        raise HTTPException(
            status_code=403, detail="You can only change roles you created. Root can change any."
        )
    return role


@router.put("/portal-roles/{key}", tags=["Roles"], summary="Edit a custom role")
def update_portal_role(key: str, body: RoleBody, current_user: dict = Depends(require_roles)):
    _editable_role(key, current_user)
    permissions = _clean_permissions(body.permissions, current_user)
    if not Portal_Roles.update_role(key, body.name.strip(), body.description.strip(), permissions):
        raise HTTPException(status_code=404, detail="Role not found.")
    perms.invalidate_cache()
    return {"message": "Role updated."}


@router.delete("/portal-roles/{key}", tags=["Roles"], summary="Delete a custom role")
def delete_portal_role(key: str, current_user: dict = Depends(require_roles)):
    _editable_role(key, current_user)
    used = Portal_Roles.assignment_counts().get(key, {"users": 0, "teams": 0})
    if used["users"] or used["teams"]:
        parts = []
        if used["users"]:
            parts.append(f"{used['users']} user{'s' if used['users'] != 1 else ''}")
        if used["teams"]:
            parts.append(f"{used['teams']} team{'s' if used['teams'] != 1 else ''}")
        raise HTTPException(
            status_code=409,
            detail=f"Still assigned to {' and '.join(parts)}. Give them another role first.",
        )
    if not Portal_Roles.delete_role(key):
        raise HTTPException(status_code=404, detail="Role not found.")
    perms.invalidate_cache()
    return {"message": "Role deleted."}


@router.post(
    "/portal-roles/{key}/members",
    tags=["Roles"],
    summary="Give a role to users",
)
def add_role_members(key: str, body: MembersBody, current_user: dict = Depends(require_users)):
    changed = add_role_to_users(current_user, key, body.user_ids)
    return {
        "changed": changed,
        "message": f"Role given to {changed} user{'s' if changed != 1 else ''}.",
    }


@router.delete(
    "/portal-roles/{key}/members/{user_id}",
    tags=["Roles"],
    summary="Take a role away from a user",
)
def remove_role_member(key: str, user_id: int, current_user: dict = Depends(require_users)):
    remove_role_from_user(current_user, key, user_id)
    return {"message": "Role removed."}
