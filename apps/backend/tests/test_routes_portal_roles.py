"""Routes for /portal-roles: listing, creating, editing and deleting custom roles."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")

from unittest.mock import MagicMock, patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

import permissions as perms
from Auth import get_current_user

ROOT = {"sub": "1", "username": "admin", "roles": ["root"], "restrictions": []}
LEAD = {"sub": "2", "username": "lead", "roles": ["team_lead"], "restrictions": []}
OPERATOR = {"sub": "3", "username": "op", "roles": ["operator"], "restrictions": []}
MEMBER = {"sub": "4", "username": "mem", "roles": ["member"], "restrictions": []}


@pytest.fixture(autouse=True)
def _fresh_cache():
    perms.invalidate_cache()
    yield
    perms.invalidate_cache()


def client(user):
    from api.routes.portal_roles import router

    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def role_row(key="junior", created_by=2, permissions=("hosts.create",)):
    return {
        "key": key,
        "name": key.title(),
        "description": "",
        "permissions": list(permissions),
        "created_by": created_by,
        "created_by_name": "lead",
    }


def store(rows=(), counts=None, **extra):
    """Patch Portal_Roles with `rows` and per-role assignment counts."""
    m = MagicMock()
    m.list_roles.return_value = list(rows)
    m.get_role.side_effect = lambda k: next((r for r in rows if r["key"] == k), None)
    m.assignment_counts.return_value = counts or {}
    m.create_role.return_value = True
    m.update_role.return_value = True
    m.delete_role.return_value = True
    for k, v in extra.items():
        setattr(m, k, v)
    return m


# ── list ──────────────────────────────────────────────────────────────────────


def test_list_returns_catalog_builtins_first_and_what_the_caller_can_do():
    rows = [role_row("junior", created_by=2), role_row("other", created_by=9)]
    with (
        patch(
            "api.routes.portal_roles.Portal_Roles",
            store(rows, {"junior": {"users": 3, "teams": 0}}),
        ),
        patch("permissions._load_custom", return_value={}),
    ):
        data = client(LEAD).get("/portal-roles").json()
    keys = [r["key"] for r in data["roles"]]
    assert keys[:5] == ["root", "team_lead", "operator", "member", "auditor"]
    assert len(data["permissions"]) == len(perms.PERMISSIONS)
    by = {r["key"]: r for r in data["roles"]}
    assert by["junior"]["users"] == 3
    assert by["junior"]["can_edit"] is True  # created by the caller (id 2)
    assert by["other"]["can_edit"] is False
    assert by["operator"]["can_edit"] is False and by["operator"]["builtin"] is True
    assert by["root"]["can_assign"] is False  # a team lead can't hand out root
    assert by["operator"]["can_assign"] is True


def test_root_can_edit_every_custom_role():
    with (
        patch("api.routes.portal_roles.Portal_Roles", store([role_row("x", created_by=9)])),
        patch("permissions._load_custom", return_value={}),
    ):
        data = client(ROOT).get("/portal-roles").json()
    assert {r["key"]: r["can_edit"] for r in data["roles"]}["x"] is True


def test_members_cannot_list_roles():
    with patch("api.routes.portal_roles.Portal_Roles", store()):
        assert client(MEMBER).get("/portal-roles").status_code == 403


# ── create ────────────────────────────────────────────────────────────────────


def test_create_stores_slug_key_and_only_valid_permissions_in_catalog_order():
    s = store()
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        r = client(LEAD).post(
            "/portal-roles",
            json={"name": "Junior Operator", "permissions": ["items.write", "hosts.create"]},
        )
    assert r.status_code == 201 and r.json()["key"] == "junior_operator"
    args = s.create_role.call_args.args
    assert args[0] == "junior_operator" and args[3] == ["hosts.create", "items.write"]
    assert args[4] == 2  # created by the caller


def test_cannot_give_a_role_permissions_you_do_not_hold():
    s = store()
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        r = client(LEAD).post(
            "/portal-roles",
            json={"name": "Boss", "permissions": ["platform.settings", "hosts.create"]},
        )
    assert r.status_code == 403
    assert "change platform settings" in r.json()["detail"].lower()
    s.create_role.assert_not_called()


def test_root_may_give_any_permission():
    s = store()
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        r = client(ROOT).post(
            "/portal-roles", json={"name": "Platform admin", "permissions": ["platform.settings"]}
        )
    assert r.status_code == 201


def test_operators_without_roles_manage_cannot_create_roles():
    with patch("api.routes.portal_roles.Portal_Roles", store()):
        assert (
            client(OPERATOR)
            .post("/portal-roles", json={"name": "Nope", "permissions": []})
            .status_code
            == 403
        )


@pytest.mark.parametrize(
    ("body", "status"),
    [
        ({"name": "Operator", "permissions": []}, 400),  # built-in name
        ({"name": "!!", "permissions": []}, 400),  # nothing usable for a key
        ({"name": "Okay", "permissions": ["made.up"]}, 400),
        ({"name": "x", "permissions": []}, 422),  # too short
    ],
)
def test_create_validation(body, status):
    with (
        patch("api.routes.portal_roles.Portal_Roles", store()),
        patch("permissions._load_custom", return_value={}),
    ):
        assert client(LEAD).post("/portal-roles", json=body).status_code == status


def test_create_rejects_a_duplicate_name():
    with (
        patch("api.routes.portal_roles.Portal_Roles", store([role_row("junior")])),
        patch("permissions._load_custom", return_value={"junior": frozenset()}),
    ):
        r = client(LEAD).post("/portal-roles", json={"name": "Junior", "permissions": []})
    assert r.status_code == 400


# ── edit ──────────────────────────────────────────────────────────────────────


def test_creator_can_edit_their_role_within_their_permissions():
    s = store([role_row("junior", created_by=2)])
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        ok = client(LEAD).put(
            "/portal-roles/junior", json={"name": "Junior", "permissions": ["items.write"]}
        )
        too_much = client(LEAD).put(
            "/portal-roles/junior", json={"name": "Junior", "permissions": ["teams.create"]}
        )
    assert ok.status_code == 200 and too_much.status_code == 403
    assert s.update_role.call_args.args[3] == ["items.write"]


def test_cannot_edit_someone_elses_role_or_a_builtin():
    s = store([role_row("junior", created_by=9)])
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        assert (
            client(LEAD)
            .put("/portal-roles/junior", json={"name": "Junior", "permissions": []})
            .status_code
            == 403
        )
        assert (
            client(ROOT)
            .put("/portal-roles/junior", json={"name": "Junior", "permissions": []})
            .status_code
            == 200
        )
        assert (
            client(ROOT)
            .put("/portal-roles/operator", json={"name": "Operator", "permissions": []})
            .status_code
            == 400
        )
        assert (
            client(ROOT)
            .put("/portal-roles/ghost", json={"name": "Ghost", "permissions": []})
            .status_code
            == 404
        )


# ── delete ────────────────────────────────────────────────────────────────────


def test_delete_blocked_while_assigned_with_a_clear_message():
    s = store([role_row("junior", created_by=2)], {"junior": {"users": 2, "teams": 1}})
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        r = client(LEAD).delete("/portal-roles/junior")
    assert r.status_code == 409
    assert "2 users and 1 team" in r.json()["detail"]
    s.delete_role.assert_not_called()


def test_delete_unused_role_and_forbid_others_roles():
    s = store([role_row("junior", created_by=2), role_row("theirs", created_by=9)])
    with (
        patch("api.routes.portal_roles.Portal_Roles", s),
        patch("permissions._load_custom", return_value={}),
    ):
        assert client(LEAD).delete("/portal-roles/junior").status_code == 200
        assert client(LEAD).delete("/portal-roles/theirs").status_code == 403
        assert client(ROOT).delete("/portal-roles/theirs").status_code == 200
        assert client(ROOT).delete("/portal-roles/root").status_code == 400


# ── /auth/me exposes what the caller's roles allow ────────────────────────────


def test_me_returns_the_token_claims_plus_permissions():
    from api.routes.auth import router

    app = FastAPI()
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: OPERATOR
    with patch("permissions._load_custom", return_value={}):
        body = TestClient(app).get("/auth/me").json()
    assert body["username"] == "op"
    assert "hosts.create" in body["permissions"] and "users.manage" not in body["permissions"]
    assert body["permissions"] == sorted(body["permissions"])


# ── giving and taking roles from the Roles page ──────────────────────────────


def urow(uid, roles, team_id=1, restrictions=()):
    return {
        "id": uid,
        "username": f"u{uid}",
        "roles": list(roles),
        "team_id": team_id,
        "restrictions": list(restrictions),
    }


class Users:
    """Patches the user store behind api.user_roles with a dict of rows."""

    def __init__(self, *rows, roots=2):
        self.rows = {r["id"]: r for r in rows}
        self.roots = roots

    def __enter__(self):
        um = MagicMock()
        um.get_user_by_id.side_effect = lambda i: self.rows.get(i)
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        um.count_users_with_role.return_value = self.roots
        self.um = um
        self.sync = MagicMock()
        self._patches = [
            patch("api.user_roles.um", um),
            patch("api.routes.users.um", um),
            patch("api.user_roles.sync_bot", self.sync),
            patch("api.user_roles.live_team_id", return_value=1),
            patch(
                "permissions._load_custom",
                return_value={
                    "helper": frozenset({"hosts.create"}),
                    "big": frozenset({"platform.settings"}),
                },
            ),
        ]
        for p in self._patches:
            p.start()
        return self

    def __exit__(self, *exc):
        for p in self._patches:
            p.stop()


def test_team_lead_gives_a_role_to_users_in_their_team_and_it_is_pushed_to_zabbix():
    with Users(urow(5, ["member"]), urow(6, ["operator"])) as u:
        r = client(LEAD).post("/portal-roles/operator/members", json={"user_ids": [5, 6]})
    assert r.status_code == 200 and r.json()["changed"] == 1  # 6 already had it
    u.um.update_user_profile.assert_called_once_with(5, ["member", "operator"], 1, [])
    u.sync.push_user.assert_called_once_with("u5", "", ["member", "operator"], "ops")


def test_assigning_keeps_the_users_restrictions_and_team():
    with Users(urow(5, ["member"], restrictions=["triggers"])) as u:
        client(LEAD).post("/portal-roles/operator/members", json={"user_ids": [5]})
    assert u.um.update_user_profile.call_args.args == (5, ["member", "operator"], 1, ["triggers"])


@pytest.mark.parametrize("role", ["root", "auditor", "big"])
def test_you_cannot_give_a_role_above_your_own_permissions(role):
    with Users(urow(5, ["member"])) as u:
        r = client(LEAD).post(f"/portal-roles/{role}/members", json={"user_ids": [5]})
    assert r.status_code == 403
    u.um.update_user_profile.assert_not_called()


def test_a_custom_role_inside_your_permissions_can_be_given():
    with Users(urow(5, ["member"])) as u:
        r = client(LEAD).post("/portal-roles/helper/members", json={"user_ids": [5]})
    assert r.status_code == 200
    assert u.um.update_user_profile.call_args.args[1] == ["member", "helper"]


def test_root_can_give_any_role_including_ones_above_a_team_lead():
    with Users(urow(5, ["member"])) as u:
        for role in ("root", "auditor", "big"):
            assert (
                client(ROOT)
                .post(f"/portal-roles/{role}/members", json={"user_ids": [5]})
                .status_code
                == 200
            )
    assert u.um.update_user_profile.call_count == 3


def test_one_refused_user_stops_the_whole_request_before_anything_is_saved():
    with Users(urow(5, ["member"]), urow(6, ["member"], team_id=9)) as u:
        r = client(LEAD).post("/portal-roles/operator/members", json={"user_ids": [5, 6]})
    assert r.status_code == 403 and "own team" in r.json()["detail"]
    u.um.update_user_profile.assert_not_called()


def test_team_lead_cannot_change_roles_of_root_or_auditor_users():
    for roles in (["root"], ["auditor"]):
        with Users(urow(5, roles)) as u:
            assert (
                client(LEAD)
                .post("/portal-roles/operator/members", json={"user_ids": [5]})
                .status_code
                == 403
            )
            assert client(LEAD).delete("/portal-roles/operator/members/5").status_code == 403
        u.um.update_user_profile.assert_not_called()


def test_unknown_role_unknown_user_and_missing_permission():
    with Users(urow(5, ["member"])):
        assert (
            client(LEAD).post("/portal-roles/nope/members", json={"user_ids": [5]}).status_code
            == 400
        )
        assert (
            client(LEAD).post("/portal-roles/operator/members", json={"user_ids": [99]}).status_code
            == 404
        )
        assert (
            client(OPERATOR)
            .post("/portal-roles/operator/members", json={"user_ids": [5]})
            .status_code
            == 403
        )
        assert (
            client(LEAD).post("/portal-roles/operator/members", json={"user_ids": []}).status_code
            == 422
        )


def test_removing_a_role_keeps_the_others_and_falls_back_to_member():
    with Users(urow(5, ["member", "operator"]), urow(6, ["operator"])) as u:
        assert client(LEAD).delete("/portal-roles/operator/members/5").status_code == 200
        assert u.um.update_user_profile.call_args.args[1] == ["member"]
        assert client(LEAD).delete("/portal-roles/operator/members/6").status_code == 200
        assert u.um.update_user_profile.call_args.args[1] == ["member"]  # baseline, not empty


def test_removing_the_only_member_role_is_refused_and_so_is_a_role_they_lack():
    with Users(urow(5, ["member"]), urow(6, ["operator"])) as u:
        assert client(LEAD).delete("/portal-roles/member/members/5").status_code == 400
        assert client(LEAD).delete("/portal-roles/helper/members/6").status_code == 404
    u.um.update_user_profile.assert_not_called()


def test_you_cannot_take_away_a_role_above_your_own_permissions():
    with Users(urow(5, ["member", "big"])) as u:
        r = client(LEAD).delete("/portal-roles/big/members/5")
    assert r.status_code == 403
    u.um.update_user_profile.assert_not_called()


def test_the_last_root_cannot_lose_the_root_role_but_another_root_can():
    with Users(urow(7, ["root", "operator"]), roots=1) as u:
        assert client(ROOT).delete("/portal-roles/root/members/7").status_code == 400
    u.um.update_user_profile.assert_not_called()
    with Users(urow(7, ["root", "operator"]), roots=2) as u:
        assert client(ROOT).delete("/portal-roles/root/members/7").status_code == 200
        assert u.um.update_user_profile.call_args.args[1] == ["operator"]
