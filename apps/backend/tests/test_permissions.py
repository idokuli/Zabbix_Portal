"""Permission catalog, built-in role sets, custom roles, guards and grant rules."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")

from unittest.mock import patch

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

import permissions as perms
from Auth import (
    can_grant_roles,
    get_current_user,
    require_hosts_create,
    require_item_write,
    require_users,
)

ROOT_ONLY = {"teams.create", "platform.settings", "platform.api_tokens"}


@pytest.fixture(autouse=True)
def _no_database_roles():
    """Custom roles come from the database; keep every test off it unless it opts in."""
    perms.invalidate_cache()
    with patch("permissions._load_custom", return_value={}):
        yield
    perms.invalidate_cache()


def custom(**roles):
    """Patch the custom-role registry with {key: [permission keys]}."""
    perms.invalidate_cache()
    return patch(
        "permissions._load_custom",
        return_value={k: frozenset(v) for k, v in roles.items()},
    )


# ── built-in roles keep the behaviour of the old three-tier checks ────────────


def test_root_has_every_permission():
    assert perms.permissions_for_roles(["root"]) == perms.PERMISSION_KEYS
    assert perms.permissions_for_roles(["member", "root"]) == perms.PERMISSION_KEYS


def test_team_lead_is_everything_except_root_only_and_all_teams_scope():
    expected = perms.PERMISSION_KEYS - ROOT_ONLY - {"scope.all_teams"}
    assert perms.permissions_for_roles(["team_lead"]) == expected


def test_operator_is_a_strict_subset_of_team_lead_without_admin_actions():
    op = perms.permissions_for_roles(["operator"])
    assert op < perms.permissions_for_roles(["team_lead"])
    assert op == {
        "hosts.create",
        "hosts.tags",
        "hosts.delete",
        "items.write",
        "triggers.write",
        "healthmonitors.manage",
    }
    # update_host and everything else that needed team_lead before is not an operator thing
    assert "hosts.edit" not in op and "users.manage" not in op


def test_member_has_nothing_and_auditor_only_sees_all_teams():
    assert perms.permissions_for_roles(["member"]) == frozenset()
    assert perms.permissions_for_roles(["auditor"]) == {"scope.all_teams"}


def test_unknown_or_missing_roles_grant_nothing():
    assert perms.permissions_for_roles(["nope"]) == frozenset()
    assert perms.permissions_for_roles(None) == frozenset()


def test_every_catalog_key_is_unique_and_documented():
    keys = [p.key for p in perms.PERMISSIONS]
    assert len(keys) == len(set(keys))
    assert all(p.label and p.group and p.description for p in perms.PERMISSIONS)
    for role in perms.BUILTIN_ROLES.values():
        assert role["permissions"] <= perms.PERMISSION_KEYS


# ── custom roles ──────────────────────────────────────────────────────────────


def test_custom_role_permissions_are_added_and_unknown_keys_dropped():
    with custom(junior=["hosts.create", "items.write"]):
        assert perms.permissions_for_roles(["junior"]) == {"hosts.create", "items.write"}
        assert perms.permissions_for_roles(["junior", "auditor"]) == {
            "hosts.create",
            "items.write",
            "scope.all_teams",
        }
        assert perms.known_role("junior") and not perms.known_role("ghost")


def test_slugify_role_name():
    assert perms.slugify_role_name("  Junior Operator! ") == "junior_operator"
    assert perms.slugify_role_name("A/B  test") == "a_b_test"


# ── guards enforce the permission, not the role name ──────────────────────────


def _app(user):
    app = FastAPI()

    @app.post("/users-thing")
    def users_thing(_u: dict = Depends(require_users)):
        return {"ok": True}

    @app.post("/hosts-thing")
    def hosts_thing(_u: dict = Depends(require_hosts_create)):
        return {"ok": True}

    @app.post("/items-thing")
    def items_thing(_u: dict = Depends(require_item_write)):
        return {"ok": True}

    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def _user(roles, restrictions=()):
    return {"sub": "7", "username": "u", "roles": list(roles), "restrictions": list(restrictions)}


@pytest.mark.parametrize(
    ("roles", "users_ok", "hosts_ok"),
    [
        (["root"], True, True),
        (["team_lead"], True, True),
        (["operator"], False, True),
        (["member"], False, False),
        (["auditor"], False, False),
    ],
)
def test_builtin_roles_pass_the_same_guards_as_before(roles, users_ok, hosts_ok):
    c = _app(_user(roles))
    assert (c.post("/users-thing").status_code == 200) is users_ok
    assert (c.post("/hosts-thing").status_code == 200) is hosts_ok


def test_custom_role_unlocks_exactly_its_permissions():
    with custom(hostcreator=["hosts.create"]):
        c = _app(_user(["hostcreator"]))
        assert c.post("/hosts-thing").status_code == 200
        denied = c.post("/users-thing")
    assert denied.status_code == 403
    assert "manage portal users" in denied.json()["detail"].lower()


def test_per_user_restriction_still_removes_item_write_from_a_role_that_has_it():
    c = _app(_user(["operator"], restrictions=["items"]))
    assert c.post("/items-thing").status_code == 403
    assert _app(_user(["operator"])).post("/items-thing").status_code == 200
    assert _app(_user(["root"], restrictions=["items"])).post("/items-thing").status_code == 200


# ── granting roles: custom roles only up to your own permissions ──────────────


def test_can_grant_custom_role_only_if_you_hold_all_its_permissions():
    with custom(small=["hosts.create"], big=["hosts.create", "users.manage"], empty=[]):
        assert can_grant_roles(["operator"], ["small"]) is True
        assert can_grant_roles(["operator"], ["big"]) is False  # users.manage is not operator's
        assert can_grant_roles(["team_lead"], ["big"]) is True
        assert can_grant_roles(["member"], ["small"]) is False
        assert can_grant_roles(["member"], ["empty"]) is True
        assert can_grant_roles(["root"], ["big"]) is True


def test_custom_role_holder_can_grant_roles_inside_their_own_set():
    with custom(a=["hosts.create", "items.write"], b=["hosts.create"], c=["triggers.write"]):
        assert can_grant_roles(["a"], ["b"]) is True
        assert can_grant_roles(["a"], ["c"]) is False
