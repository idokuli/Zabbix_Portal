import os
from collections.abc import Callable
from datetime import datetime, timedelta, UTC
from pathlib import Path

import bcrypt
from dotenv import load_dotenv
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt

import permissions as perms

load_dotenv(Path(__file__).resolve().parent / ".env", override=False)

_SECRET = os.getenv("SECRET_KEY")
if not _SECRET:
    raise RuntimeError("SECRET_KEY environment variable must be set before starting the server.")
_ALG = "HS256"
_HOURS = 8

_bearer = HTTPBearer(auto_error=False)

# Role definitions (multiple roles per user are supported):
#   root       — full access across all teams
#   team_lead  — manage own team: hosts, users, host assignments
#   operator   — manage own team's hosts and monitoring, no user management
#   member     — read-only, own team hosts only
#   auditor    — read-only, cross-team visibility (no writes)

VALID_ROLES = {"root", "team_lead", "operator", "member", "auditor"}

# Per-user write restrictions — independent of roles, so they never leak into the many
# places that render `roles` as chips (Users list, Team cards, top-bar user menu, ...).
# Presence of a token removes write access to that resource even if the user's role
# would otherwise grant it. root always bypasses restrictions.
RESTRICTION_TOKENS = {"hostgroups", "items", "triggers"}

# Numeric levels for hierarchy comparison (higher = more privilege)
_ROLE_LEVELS: dict[str, int] = {
    "member": 1,
    "operator": 2,
    "team_lead": 3,
    "root": 4,
    # auditor is not in the chain — root-only to grant (cross-team access)
}


def can_grant_roles(granter_roles: list[str], requested_roles: list[str]) -> bool:
    """
    True if a user with granter_roles is allowed to assign requested_roles to someone.
    Rules:
      - root can grant anything.
      - Built-in roles: only ones whose level does not exceed the granter's own highest level.
      - Nobody except root can grant 'auditor' (cross-team visibility).
      - Custom roles: only ones whose permissions the granter holds every one of ("up to your
        own permissions"), so a role can never be a way to gain more than you have.
    """
    if "root" in granter_roles:
        return True
    granter_max = max((_ROLE_LEVELS.get(r, 0) for r in granter_roles), default=0)
    granter_perms = perms.permissions_for_roles(granter_roles)
    custom = perms.custom_roles_map()
    for role in requested_roles:
        if role == "auditor":
            return False
        if role in custom:
            if not custom[role] <= granter_perms:
                return False
            continue
        if _ROLE_LEVELS.get(role, 0) > granter_max:
            return False
    return True


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=14)).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_token(
    user_id: int,
    username: str,
    roles: list[str],
    team_id: int | None,
    display_name: str = "",
    restrictions: list[str] | None = None,
) -> str:
    expire = datetime.now(UTC) + timedelta(hours=_HOURS)
    return jwt.encode(
        {
            "sub": str(user_id),
            "username": username,
            "display_name": display_name or username,
            "roles": roles,
            "restrictions": restrictions or [],
            "team_id": team_id,
            "exp": expire,
        },
        _SECRET,
        algorithm=_ALG,
    )


def _decode(token: str) -> dict:
    try:
        return jwt.decode(token, _SECRET, algorithms=[_ALG])
    except JWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token."
        ) from exc


def try_decode_token(token: str) -> dict | None:
    """Like _decode, but returns None instead of raising. For contexts that run outside
    FastAPI's dependency injection (e.g. the audit-log request middleware) and want
    best-effort user attribution rather than a hard 401."""
    try:
        return jwt.decode(token, _SECRET, algorithms=[_ALG])
    except JWTError:
        return None


# ── FastAPI dependencies ──────────────────────────────────────────────────────


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    if not creds:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated.")
    return _decode(creds.credentials)


def require_root(user: dict = Depends(get_current_user)) -> dict:
    """Only root. Used for platform-wide actions: create/delete teams."""
    if "root" not in user.get("roles", []):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Root access required.")
    return user


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    """root or team_lead. Used for user management and host assignments."""
    roles = user.get("roles", [])
    if not any(r in roles for r in ("root", "team_lead")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Team lead access required."
        )
    return user


def require_operator(user: dict = Depends(get_current_user)) -> dict:
    """root, team_lead, or operator. Used for host/item/trigger CRUD."""
    roles = user.get("roles", [])
    if not any(r in roles for r in ("root", "team_lead", "operator")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Operator access required."
        )
    return user


def _restricted(
    base_check: Callable[..., dict], token: str, resource_label: str
) -> Callable[..., dict]:
    """Wraps a role dependency with a per-user write restriction. root always bypasses
    restrictions regardless of `token`, matching root's full-access guarantee elsewhere."""

    def checker(user: dict = Depends(base_check)) -> dict:
        if "root" not in user.get("roles", []) and token in user.get("restrictions", []):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"You do not have permission to manage {resource_label}.",
            )
        return user

    return checker


def require_permission(key: str) -> Callable[..., dict]:
    """Dependency that lets a request through only if the caller's roles grant `key`.
    Root always passes. Reads the roles in the token, so a role change reaches a signed-in
    user at their next sign-in; edits to a custom role's permissions apply within seconds."""

    def checker(user: dict = Depends(get_current_user)) -> dict:
        if key not in perms.permissions_for_roles(user.get("roles", [])):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"You don't have permission to {perms.permission_label(key).lower()}.",
            )
        return user

    return checker


# One named guard per permission, so route signatures stay readable and greppable.
require_hosts_create = require_permission("hosts.create")
require_hosts_edit = require_permission("hosts.edit")
require_hosts_tags = require_permission("hosts.tags")
require_hosts_delete = require_permission("hosts.delete")
require_problems_unack = require_permission("problems.unacknowledge")
require_healthmonitors = require_permission("healthmonitors.manage")
require_templates = require_permission("templates.manage")
require_maintenance = require_permission("maintenance.manage")
require_discovery = require_permission("discovery.manage")
require_actions = require_permission("actions.manage")
require_media = require_permission("media.manage")
require_services = require_permission("services.manage")
require_audit = require_permission("reports.audit")
require_zabbix_access = require_permission("zabbix.access")
require_zabbix_infra = require_permission("zabbix.infrastructure")
require_users = require_permission("users.manage")
require_teams = require_permission("teams.manage")
require_teams_create = require_permission("teams.create")
require_roles = require_permission("roles.manage")
require_platform = require_permission("platform.settings")
require_api_tokens = require_permission("platform.api_tokens")

require_item_write = _restricted(require_permission("items.write"), "items", "items")
require_trigger_write = _restricted(require_permission("triggers.write"), "triggers", "triggers")
require_hostgroup_write = _restricted(
    require_permission("hostgroups.write"), "hostgroups", "host groups"
)
