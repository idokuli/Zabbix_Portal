"""Route tests for api/routes/users.py."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")

from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from Auth import get_current_user, require_admin, require_operator, require_root
from api.limiter import limiter

FAKE_ROOT = {
    "id": 1,
    "username": "admin",
    "roles": ["root"],
    "team_id": 1,
    "display_name": "Admin",
}

FAKE_USER_ROW = {"id": 5, "username": "bob", "roles": ["member"], "team_id": 1}


def make_app(router):
    app = FastAPI()
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
    app.add_middleware(SlowAPIMiddleware)
    app.include_router(router)
    app.dependency_overrides[get_current_user] = lambda: FAKE_ROOT
    app.dependency_overrides[require_admin] = lambda: FAKE_ROOT
    app.dependency_overrides[require_operator] = lambda: FAKE_ROOT
    app.dependency_overrides[require_root] = lambda: FAKE_ROOT
    return app


def _client():
    from api.routes.users import router

    return TestClient(make_app(router), raise_server_exceptions=True)


def _client_as(user: dict):
    from api.routes.users import router

    app = make_app(router)
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app, raise_server_exceptions=True)


# ── GET /users/me/notification-groups ────────────────────────────────────────


def test_get_my_notification_groups_returns_own_scope():
    user = {"sub": "5", "roles": ["operator"]}
    with patch("api.routes.users.um") as um:
        um.list_user_notification_groups.return_value = ["Applications", "Linux servers"]
        r = _client_as(user).get("/users/me/notification-groups")
    assert r.status_code == 200
    assert r.json() == {"groups": ["Applications", "Linux servers"]}
    um.list_user_notification_groups.assert_called_once_with(5)


def test_get_my_notification_groups_no_sub_returns_empty():
    user = {"roles": ["operator"]}
    with patch("api.routes.users.um") as um:
        r = _client_as(user).get("/users/me/notification-groups")
    assert r.status_code == 200
    assert r.json() == {"groups": []}
    um.list_user_notification_groups.assert_not_called()


# ── GET /users ────────────────────────────────────────────────────────────────


def test_list_users_root_sees_all():
    with patch("api.routes.users.um") as um:
        um.list_users.return_value = [FAKE_USER_ROW]
        r = _client().get("/users")
    assert r.status_code == 200
    assert "users" in r.json()


def test_list_users_returns_list():
    with patch("api.routes.users.um") as um:
        um.list_users.return_value = []
        r = _client().get("/users")
    assert isinstance(r.json()["users"], list)


# ── POST /users ───────────────────────────────────────────────────────────────


def test_create_user_success():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.create_user.return_value = {"id": 10, "username": "alice"}
        um.get_team_name.return_value = "ops"
        r = _client().post(
            "/users",
            json={
                "username": "alice",
                "password": "secret123",
                "email": "alice@example.com",
                "roles": ["member"],
                "team_id": 1,
            },
        )
    assert r.status_code == 201


def test_create_user_sets_notification_groups():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.create_user.return_value = {"id": 10, "username": "alice"}
        um.get_team_name.return_value = "ops"
        r = _client().post(
            "/users",
            json={
                "username": "alice",
                "password": "secret123",
                "roles": ["member"],
                "team_id": 1,
                "notification_groups": ["Applications"],
            },
        )
    assert r.status_code == 201
    um.set_user_notification_groups.assert_called_once_with(10, ["Applications"])


def test_create_user_no_notification_groups_skips_call():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.create_user.return_value = {"id": 10, "username": "alice"}
        um.get_team_name.return_value = "ops"
        r = _client().post(
            "/users",
            json={"username": "alice", "password": "secret123", "roles": ["member"]},
        )
    assert r.status_code == 201
    um.set_user_notification_groups.assert_not_called()


def test_create_user_short_password_400():
    r = _client().post(
        "/users",
        json={"username": "alice", "password": "short", "roles": ["member"]},
    )
    assert r.status_code == 400


def test_create_user_duplicate_400():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.create_user.return_value = None
        r = _client().post(
            "/users",
            json={"username": "dup", "password": "password1", "roles": ["member"]},
        )
    assert r.status_code == 400


# ── PUT /users/{user_id} ──────────────────────────────────────────────────────


def test_update_user_success():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        r = _client().put("/users/5", json={"roles": ["member"], "team_id": 1})
    assert r.status_code == 200


def test_update_user_sets_notification_groups():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        r = _client().put(
            "/users/5",
            json={
                "roles": ["member"],
                "team_id": 1,
                "notification_groups": ["Applications", "Linux servers"],
            },
        )
    assert r.status_code == 200
    um.set_user_notification_groups.assert_called_once_with(5, ["Applications", "Linux servers"])


def test_update_user_not_found_404():
    with patch("api.routes.users.um") as um:
        um.get_user_by_id.return_value = None
        r = _client().put("/users/999", json={"roles": ["member"], "team_id": 1})
    assert r.status_code == 404


def test_update_user_db_failure_400():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.update_user_profile.return_value = False
        r = _client().put("/users/5", json={"roles": ["member"], "team_id": 1})
    assert r.status_code == 400


# ── PUT /users/{user_id}/password ─────────────────────────────────────────────


def test_change_password_success():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.update_password.return_value = True
        r = _client().put("/users/5/password", json={"new_password": "newpass123"})
    assert r.status_code == 200


def test_change_password_too_short_400():
    r = _client().put("/users/5/password", json={"new_password": "short"})
    assert r.status_code == 400


def test_change_password_user_not_found_404():
    with patch("api.routes.users.um") as um:
        um.get_user_by_id.return_value = None
        r = _client().put("/users/999/password", json={"new_password": "newpass123"})
    assert r.status_code == 404


# ── DELETE /users/{user_id} ───────────────────────────────────────────────────


def test_delete_user_success():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.delete_user.return_value = True
        r = _client().delete("/users/5")
    assert r.status_code == 200


def test_delete_user_not_found_404():
    with patch("api.routes.users.um") as um:
        um.get_user_by_id.return_value = None
        r = _client().delete("/users/999")
    assert r.status_code == 404


def test_delete_user_db_failure_404():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = FAKE_USER_ROW
        um.delete_user.return_value = False
        r = _client().delete("/users/5")
    assert r.status_code == 404


# ── access-control rules ──────────────────────────────────────────────────────

FAKE_LEAD = {
    "id": 2,
    "sub": "2",
    "username": "lead",
    "roles": ["team_lead"],
    "team_id": 1,
    "display_name": "Lead",
}


def _lead_client():
    from api.routes.users import router

    app = make_app(router)
    app.dependency_overrides[get_current_user] = lambda: FAKE_LEAD
    app.dependency_overrides[require_admin] = lambda: FAKE_LEAD
    return TestClient(app, raise_server_exceptions=True)


def _row(uid, roles, team_id=1):
    return {"id": uid, "username": f"u{uid}", "roles": roles, "team_id": team_id}


def test_team_lead_cannot_delete_root_in_their_team():
    with patch("api.routes.users.um") as um, patch("api.routes.users.live_team_id", return_value=1):
        um.get_user_by_id.return_value = _row(1, ["root"])
        r = _lead_client().delete("/users/1")
    assert r.status_code == 403
    um.delete_user.assert_not_called()


def test_team_lead_cannot_reset_root_or_auditor_password():
    for roles in (["root"], ["auditor"]):
        with (
            patch("api.routes.users.um") as um,
            patch("api.routes.users.live_team_id", return_value=1),
            patch("api.routes.users.sync_bot"),
        ):
            um.get_user_by_id.return_value = _row(9, roles)
            r = _lead_client().put("/users/9/password", json={"new_password": "longenough1"})
        assert r.status_code == 403, roles
        um.update_password.assert_not_called()


def test_team_lead_cannot_demote_root():
    with patch("api.routes.users.um") as um, patch("api.routes.users.live_team_id", return_value=1):
        um.get_user_by_id.return_value = _row(1, ["root"])
        r = _lead_client().put("/users/1", json={"roles": ["member"], "team_id": 1})
    assert r.status_code == 403
    um.update_user_profile.assert_not_called()


def test_team_lead_can_still_manage_lower_roles():
    with (
        patch("api.routes.users.um") as um,
        patch("api.routes.users.live_team_id", return_value=1),
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = _row(5, ["operator"])
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        r = _lead_client().put("/users/5", json={"roles": ["member"], "team_id": 1})
        assert r.status_code == 200
        um.delete_user.return_value = True
        assert _lead_client().delete("/users/5").status_code == 200


def test_team_lead_cannot_move_user_to_another_team():
    with patch("api.routes.users.um") as um, patch("api.routes.users.live_team_id", return_value=1):
        um.get_user_by_id.return_value = _row(5, ["member"], team_id=1)
        r = _lead_client().put("/users/5", json={"roles": ["member"], "team_id": 2})
    assert r.status_code == 403
    um.update_user_profile.assert_not_called()


def test_root_can_move_user_to_another_team():
    with patch("api.routes.users.um") as um, patch("api.routes.users.sync_bot"):
        um.get_user_by_id.return_value = _row(5, ["member"], team_id=1)
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "other"
        r = _client().put("/users/5", json={"roles": ["member"], "team_id": 2})
    assert r.status_code == 200


def test_cannot_delete_own_account():
    with patch("api.routes.users.um") as um:
        um.get_user_by_id.return_value = _row(1, ["root"])
        um.count_users_with_role.return_value = 3
        r = _client().delete("/users/1")  # FAKE_ROOT is user 1
    assert r.status_code == 400
    assert "own account" in r.json()["detail"]
    um.delete_user.assert_not_called()


def test_cannot_delete_or_demote_the_last_root():
    with patch("api.routes.users.um") as um, patch("api.routes.users.sync_bot"):
        um.get_user_by_id.return_value = _row(7, ["root"])
        um.count_users_with_role.return_value = 1
        assert _client().delete("/users/7").status_code == 400
        r = _client().put("/users/7", json={"roles": ["team_lead"], "team_id": 1})
    assert r.status_code == 400
    um.delete_user.assert_not_called()
    um.update_user_profile.assert_not_called()


def test_root_can_be_removed_when_another_root_exists_and_kept_when_still_root():
    with patch("api.routes.users.um") as um, patch("api.routes.users.sync_bot"):
        um.get_user_by_id.return_value = _row(7, ["root"])
        um.count_users_with_role.return_value = 2
        um.delete_user.return_value = True
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        assert _client().delete("/users/7").status_code == 200
        # still root (e.g. only restrictions changed): allowed even as the last root
        um.count_users_with_role.return_value = 1
        r = _client().put("/users/7", json={"roles": ["root"], "team_id": 1})
    assert r.status_code == 200


# ── roles in requests: unknown names rejected, custom roles judged by permissions ──


def _custom_roles(**roles):
    import permissions as perms

    perms.invalidate_cache()
    return patch(
        "permissions._load_custom", return_value={k: frozenset(v) for k, v in roles.items()}
    )


def test_unknown_role_name_is_rejected_on_create_and_update():
    with _custom_roles(), patch("api.routes.users.um") as um, patch("api.routes.users.sync_bot"):
        um.get_user_by_id.return_value = _row(5, ["member"])
        c = _client()
        r1 = c.post("/users", json={"username": "x", "password": "longenough1", "roles": ["typo"]})
        r2 = c.put("/users/5", json={"roles": ["typo"], "team_id": 1})
    assert r1.status_code == 400 and r2.status_code == 400
    assert "typo" in r1.json()["detail"]


def test_team_lead_can_only_assign_custom_roles_within_their_own_permissions():
    with (
        _custom_roles(small=["hosts.create"], big=["platform.settings"]),
        patch("api.routes.users.um") as um,
        patch("api.routes.users.live_team_id", return_value=1),
        patch("api.routes.users.sync_bot"),
    ):
        um.get_user_by_id.return_value = _row(5, ["member"])
        um.update_user_profile.return_value = True
        um.get_team_name.return_value = "ops"
        ok = _lead_client().put("/users/5", json={"roles": ["small"], "team_id": 1})
        denied = _lead_client().put("/users/5", json={"roles": ["big"], "team_id": 1})
    assert ok.status_code == 200
    assert denied.status_code == 403


def test_user_routes_follow_the_permission_not_the_role_name():
    operator = {"id": 3, "sub": "3", "username": "op", "roles": ["operator"], "team_id": 1}
    helper = {"id": 4, "sub": "4", "username": "hp", "roles": ["helpdesk"], "team_id": 1}
    from api.routes.users import router

    def as_user(u):
        app = make_app(router)
        app.dependency_overrides.pop(require_admin, None)
        app.dependency_overrides[get_current_user] = lambda: u
        return TestClient(app)

    with (
        _custom_roles(helpdesk=["users.manage"]),
        patch("api.routes.users.um") as um,
        patch("api.routes.users.live_team_id", return_value=1),
    ):
        um.list_users.return_value = []
        assert as_user(operator).get("/users").status_code == 403
        assert as_user(helper).get("/users").status_code == 200
