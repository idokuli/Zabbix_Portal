"""Permission catalog and role -> permission resolution.

Every protected action in the portal maps to one permission key. Built-in roles are fixed
sets defined here (so the original root / team_lead / operator / member / auditor behaviour
cannot drift); custom roles are rows in `portal_roles` that pick any subset of the catalog.
Reading data needs no permission — any signed-in user can read what the team scoping lets
them see — so `member` is simply the empty set.
"""

import logging
import re
import threading
import time
from dataclasses import dataclass

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Permission:
    key: str
    label: str
    group: str
    description: str


def _p(key: str, label: str, group: str, description: str) -> Permission:
    return Permission(key, label, group, description)


# Order here is the order the Roles page shows them in.
PERMISSIONS: tuple[Permission, ...] = (
    _p(
        "hosts.create",
        "Create hosts",
        "Hosts",
        "Add hosts, import them, and link templates to a host.",
    ),
    _p(
        "hosts.edit",
        "Edit host settings",
        "Hosts",
        "Change a host's name, interfaces, groups and status.",
    ),
    _p("hosts.tags", "Edit host tags", "Hosts", "Add, change or remove tags on a host."),
    _p("hosts.delete", "Delete hosts", "Hosts", "Remove a host from Zabbix."),
    _p(
        "items.write",
        "Create and edit items",
        "Monitoring",
        "Add, change and delete items. A per-user 'Items' restriction still removes this.",
    ),
    _p(
        "triggers.write",
        "Create and edit triggers",
        "Monitoring",
        "Add, change and delete triggers. A per-user 'Triggers' restriction still removes this.",
    ),
    _p(
        "problems.unacknowledge",
        "Reopen acknowledged problems",
        "Monitoring",
        "Undo an acknowledgement. Acknowledging itself needs no permission.",
    ),
    _p(
        "healthmonitors.manage",
        "Manage health monitors",
        "Monitoring",
        "Create and delete simple URL or host checks.",
    ),
    _p(
        "hostgroups.write",
        "Manage host groups",
        "Data collection",
        "Create, rename, delete and fill host groups. A per-user 'Host groups' restriction still removes this.",
    ),
    _p(
        "templates.manage",
        "Manage templates",
        "Data collection",
        "Create, edit and delete templates and template groups.",
    ),
    _p(
        "maintenance.manage",
        "Manage maintenance windows",
        "Data collection",
        "Schedule and delete maintenance windows.",
    ),
    _p(
        "discovery.manage",
        "Manage discovery and correlation",
        "Data collection",
        "Create and delete discovery rules and event correlation rules.",
    ),
    _p(
        "actions.manage",
        "Manage Zabbix actions",
        "Alerts",
        "Create, edit, enable and delete trigger, service and discovery actions.",
    ),
    _p(
        "media.manage",
        "Manage media types and scripts",
        "Alerts",
        "Create and edit email, chat and webhook media types and scripts.",
    ),
    _p(
        "services.manage",
        "Manage services and SLAs",
        "Alerts",
        "Create and delete business services and SLAs.",
    ),
    _p(
        "reports.audit",
        "See audit logs",
        "Reports",
        "Zabbix audit log, portal actions log, and the text of sent messages.",
    ),
    _p(
        "zabbix.access",
        "Manage Zabbix access",
        "Zabbix",
        "Zabbix user groups, roles, users and notification media.",
    ),
    _p(
        "zabbix.infrastructure",
        "Manage Zabbix infrastructure",
        "Zabbix",
        "Proxies, proxy groups, global macros, and the item queue.",
    ),
    _p(
        "users.manage",
        "Manage portal users",
        "Users and teams",
        "Create, edit, reset passwords for and delete users in your own team.",
    ),
    _p(
        "teams.manage",
        "Manage own team",
        "Users and teams",
        "Members, servers, linked host groups and extra roles of your own team.",
    ),
    _p(
        "teams.create",
        "Create and delete teams",
        "Users and teams",
        "Create new teams and delete existing ones.",
    ),
    _p(
        "roles.manage",
        "Create and edit roles",
        "Users and teams",
        "Create roles up to your own permissions, and edit or delete the ones you made.",
    ),
    _p(
        "scope.all_teams",
        "See every team's data",
        "Scope",
        "Read-only view of all teams' hosts and problems, not only your own.",
    ),
    _p(
        "platform.settings",
        "Change platform settings",
        "Platform",
        "Portal and Zabbix authentication, LDAP, housekeeping, and manual sync.",
    ),
    _p(
        "platform.api_tokens",
        "Manage API tokens",
        "Platform",
        "Create and delete Zabbix API tokens.",
    ),
)

PERMISSION_KEYS: frozenset[str] = frozenset(p.key for p in PERMISSIONS)
_LABELS: dict[str, str] = {p.key: p.label for p in PERMISSIONS}

_OPERATOR = frozenset(
    {
        "hosts.create",
        "hosts.tags",
        "hosts.delete",
        "items.write",
        "triggers.write",
        "healthmonitors.manage",
    }
)
_TEAM_LEAD = _OPERATOR | {
    "hosts.edit",
    "problems.unacknowledge",
    "hostgroups.write",
    "templates.manage",
    "maintenance.manage",
    "discovery.manage",
    "actions.manage",
    "media.manage",
    "services.manage",
    "reports.audit",
    "zabbix.access",
    "zabbix.infrastructure",
    "users.manage",
    "teams.manage",
    "roles.manage",
}

# Built-in roles are code, not data: their permissions can't be edited from the portal.
BUILTIN_ROLES: dict[str, dict] = {
    "root": {
        "name": "Root",
        "description": "Full platform access across all teams.",
        "permissions": PERMISSION_KEYS,
    },
    "team_lead": {
        "name": "Team Lead",
        "description": "Manages their own team: users, servers, data collection and alerting.",
        "permissions": frozenset(_TEAM_LEAD),
    },
    "operator": {
        "name": "Operator",
        "description": "Creates and deletes hosts, items and triggers within the team.",
        "permissions": _OPERATOR,
    },
    "member": {
        "name": "Member",
        "description": "Read-only access to the team's own hosts and problems.",
        "permissions": frozenset(),
    },
    "auditor": {
        "name": "Auditor",
        "description": "Read-only across all teams, for compliance and security reviews.",
        "permissions": frozenset({"scope.all_teams"}),
    },
}

BUILTIN_ORDER = ("root", "team_lead", "operator", "member", "auditor")


def permission_label(key: str) -> str:
    return _LABELS.get(key, key)


# ── custom roles (from the database, cached briefly) ──────────────────────────────

_CACHE_TTL_SECONDS = 15.0
_cache_lock = threading.Lock()
_cache: tuple[float, dict[str, frozenset[str]]] | None = None


def invalidate_cache() -> None:
    """Called after a role is created, changed or deleted in this process. Other workers pick
    the change up when their own cache expires (at most _CACHE_TTL_SECONDS later)."""
    global _cache
    with _cache_lock:
        _cache = None


def _load_custom() -> dict[str, frozenset[str]]:
    import Portal_Roles  # imported late: it needs the database pool

    try:
        rows = Portal_Roles.list_roles()
    except Exception as exc:
        logger.debug("Could not load custom roles: %s", exc)
        return {}
    return {r["key"]: frozenset(r["permissions"]) & PERMISSION_KEYS for r in rows}


def custom_roles_map() -> dict[str, frozenset[str]]:
    global _cache
    now = time.monotonic()
    with _cache_lock:
        if _cache and now - _cache[0] < _CACHE_TTL_SECONDS:
            return _cache[1]
    loaded = _load_custom()
    with _cache_lock:
        _cache = (now, loaded)
    return loaded


def is_builtin_role(role: str) -> bool:
    return role in BUILTIN_ROLES


def known_role(role: str) -> bool:
    return role in BUILTIN_ROLES or role in custom_roles_map()


def permissions_for_roles(roles: list[str] | None) -> frozenset[str]:
    """Union of everything the given role names allow. Root is always everything."""
    roles = roles or []
    if "root" in roles:
        return PERMISSION_KEYS
    out: set[str] = set()
    custom: dict[str, frozenset[str]] | None = None
    for r in roles:
        if r in BUILTIN_ROLES:
            out |= BUILTIN_ROLES[r]["permissions"]
            continue
        if custom is None:
            custom = custom_roles_map()
        out |= custom.get(r, frozenset())
    return frozenset(out)


def has_permission(user: dict, key: str) -> bool:
    return key in permissions_for_roles(user.get("roles", []))


_SLUG_RE = re.compile(r"[^a-z0-9]+")


def slugify_role_name(name: str) -> str:
    return _SLUG_RE.sub("_", name.strip().lower()).strip("_")[:50]
