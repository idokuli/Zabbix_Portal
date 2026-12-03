"""Route tests for api/routes/teams.py."""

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
    from api.routes.teams import router

    return TestClient(make_app(router), raise_server_exceptions=True)


def _client_as(user: dict):
    from api.routes.teams import router

    app = make_app(router)
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app, raise_server_exceptions=True)


# ── GET /teams/mine ──────────────────────────────────────────────────────────


def test_list_my_teams_root_returns_all_sorted_by_order_then_name():
    with patch("api.routes.teams.um") as um:
        um.list_teams.return_value = [
            {"id": 1, "name": "Beta", "display_order": 0},
            {"id": 2, "name": "Alpha", "display_order": 1},
            {"id": 3, "name": "Zulu", "display_order": 0},
        ]
        r = _client().get("/teams/mine")
    assert r.status_code == 200
    names = [t["name"] for t in r.json()["teams"]]
    # display_order 0 group sorts by name first (Beta, Zulu), then order 1 (Alpha)
    assert names == ["Beta", "Zulu", "Alpha"]


def test_list_my_teams_non_root_returns_own_teams_only():
    non_root_user = {"id": 2, "sub": "2", "username": "op", "roles": ["operator"], "team_id": 1}
    with patch("api.routes.teams.um") as um:
        um.get_user_teams_ordered.return_value = [{"id": 1, "name": "Alpha", "display_order": 0}]
        r = _client_as(non_root_user).get("/teams/mine")
    assert r.status_code == 200
    assert r.json()["teams"] == [{"id": 1, "name": "Alpha", "display_order": 0}]
    um.get_user_teams_ordered.assert_called_once_with(2)


def test_list_my_teams_non_root_no_sub_returns_empty():
    non_root_user = {"id": 2, "username": "op", "roles": ["operator"], "team_id": 1}
    with patch("api.routes.teams.um") as um:
        r = _client_as(non_root_user).get("/teams/mine")
    assert r.status_code == 200
    assert r.json()["teams"] == []
    um.get_user_teams_ordered.assert_not_called()


# ── GET /teams ────────────────────────────────────────────────────────────────


def test_list_teams_200():
    with patch("api.routes.teams.um") as um:
        um.list_teams.return_value = [{"id": 1, "name": "ops"}]
        r = _client().get("/teams")
    assert r.status_code == 200
    assert "teams" in r.json()


def test_teams_overview_200():
    with patch("api.routes.teams.um") as um:
        um.get_overview.return_value = []
        r = _client().get("/teams/overview")
    assert r.status_code == 200


# ── POST /teams ───────────────────────────────────────────────────────────────


def test_create_team_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.sync_bot"),
    ):
        um.create_team.return_value = {"id": 2, "name": "dev"}
        r = _client().post("/teams", json={"name": "dev"})
    assert r.status_code == 201


def test_create_team_duplicate_returns_400():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.sync_bot"),
    ):
        um.create_team.return_value = None
        r = _client().post("/teams", json={"name": "existing"})
    assert r.status_code == 400


# ── DELETE /teams/{team_id} ───────────────────────────────────────────────────


def test_delete_team_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.sync_bot") as sync,
    ):
        um.get_team_name.return_value = "ops"
        um.delete_team.return_value = True
        sync.delete_team.return_value = []
        r = _client().delete("/teams/1")
    assert r.status_code == 200
    assert r.json()["warnings"] == []


def test_delete_team_reports_zabbix_parts_that_failed():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.sync_bot") as sync,
    ):
        um.get_team_name.return_value = "ops"
        um.delete_team.return_value = True
        sync.delete_team.return_value = ["The Zabbix host group 'ops' could not be deleted: x"]
        r = _client().delete("/teams/1")
    assert r.status_code == 200
    assert "host group" in r.json()["warnings"][0]


def test_delete_team_not_found_404():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.sync_bot"),
    ):
        um.get_team_name.return_value = None
        um.delete_team.return_value = False
        r = _client().delete("/teams/999")
    assert r.status_code == 404


# ── POST /teams/{team_id}/hosts ───────────────────────────────────────────────


def test_assign_host_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.host_bot"),
        patch("api.routes.teams.sync_bot"),
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.assign_host.return_value = True
        um.get_team_name.return_value = "ops"
        r = _client().post("/teams/1/hosts", json={"hostname": "server1"})
    assert r.status_code == 201


def test_assign_host_failure_400():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.host_bot"),
        patch("api.routes.teams.sync_bot"),
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.assign_host.return_value = False
        r = _client().post("/teams/1/hosts", json={"hostname": "ghost"})
    assert r.status_code == 400


# ── DELETE /teams/{team_id}/hosts/{hostname} ──────────────────────────────────


def test_unassign_host_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.host_bot"),
        patch("api.routes.teams.sync_bot"),
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.get_team_name.return_value = "ops"
        um.unassign_host.return_value = True
        r = _client().delete("/teams/1/hosts/server1")
    assert r.status_code == 200


def test_unassign_host_not_found_404():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.host_bot"),
        patch("api.routes.teams.sync_bot"),
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.get_team_name.return_value = "ops"
        um.unassign_host.return_value = False
        r = _client().delete("/teams/1/hosts/ghost")
    assert r.status_code == 404


# ── POST /teams/{team_id}/members ─────────────────────────────────────────────


def test_add_team_member_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.live_team_id", return_value=1),
        patch("api.routes.teams.sync_bot") as sync_bot,
    ):
        um.add_team_membership.return_value = True
        um.get_user_by_id.return_value = {"username": "alice", "roles": ["member"]}
        um.get_team_name.return_value = "ops"
        r = _client().post("/teams/1/members", json={"user_id": 5})
    assert r.status_code == 201
    sync_bot.push_user.assert_called_once_with("alice", "", ["member"], "ops")


def test_add_team_member_failure_400():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.add_team_membership.return_value = False
        r = _client().post("/teams/1/members", json={"user_id": 5})
    assert r.status_code == 400


# ── DELETE /teams/{team_id}/members/{user_id} ─────────────────────────────────


def test_remove_team_member_success():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.remove_team_membership.return_value = True
        r = _client().delete("/teams/1/members/5")
    assert r.status_code == 200


def test_remove_team_member_not_found_404():
    with (
        patch("api.routes.teams.um") as um,
        patch("api.routes.teams.live_team_id", return_value=1),
    ):
        um.remove_team_membership.return_value = False
        r = _client().delete("/teams/1/members/99")
    assert r.status_code == 404


# ── GET /teams/{team_id}/roles ────────────────────────────────────────────────


def test_get_team_roles_200():
    with patch("api.routes.teams.um") as um:
        um.get_team_roles.return_value = ["operator"]
        r = _client().get("/teams/1/roles")
    assert r.status_code == 200


# ── PUT /teams/{team_id}/roles ────────────────────────────────────────────────


def test_set_team_roles_success():
    with patch("api.routes.teams.um") as um:
        um.set_team_roles.return_value = True
        r = _client().put("/teams/1/roles", json={"roles": ["member"]})
    assert r.status_code == 200


def test_set_team_roles_not_found_404():
    with patch("api.routes.teams.um") as um:
        um.set_team_roles.return_value = False
        r = _client().put("/teams/1/roles", json={"roles": ["member"]})
    assert r.status_code == 404


# ── PUT /teams/{team_id}/display-order ────────────────────────────────────────


def test_set_team_display_order_success():
    with patch("api.routes.teams.um") as um:
        um.set_team_display_order.return_value = True
        r = _client().put("/teams/1/display-order", json={"display_order": 3})
    assert r.status_code == 200
    um.set_team_display_order.assert_called_once_with(1, 3)


def test_set_team_display_order_not_found_404():
    with patch("api.routes.teams.um") as um:
        um.set_team_display_order.return_value = False
        r = _client().put("/teams/1/display-order", json={"display_order": 3})
    assert r.status_code == 404


# ── /teams/{team_id}/groups ─────────────────────────────────────────────────


def test_list_team_groups_200():
    with patch("api.routes.teams.um") as um:
        um.list_team_linked_groups.return_value = ["Applications", "Linux servers"]
        r = _client().get("/teams/1/groups")
    assert r.status_code == 200
    assert r.json() == {"groups": ["Applications", "Linux servers"]}


def test_link_team_group_success():
    with patch("api.routes.teams.um") as um:
        um.link_team_group.return_value = True
        r = _client().post("/teams/1/groups", json={"group_name": "Applications"})
    assert r.status_code == 201
    um.link_team_group.assert_called_once_with(1, "Applications")


def test_link_team_group_blank_name_400():
    with patch("api.routes.teams.um"):
        r = _client().post("/teams/1/groups", json={"group_name": "   "})
    assert r.status_code == 400


def test_link_team_group_manager_failure_400():
    with patch("api.routes.teams.um") as um:
        um.link_team_group.return_value = False
        r = _client().post("/teams/1/groups", json={"group_name": "Applications"})
    assert r.status_code == 400


def test_unlink_team_group_success():
    with patch("api.routes.teams.um") as um:
        um.unlink_team_group.return_value = True
        r = _client().delete("/teams/1/groups/Applications")
    assert r.status_code == 200
    um.unlink_team_group.assert_called_once_with(1, "Applications")


def test_unlink_team_group_not_found_404():
    with patch("api.routes.teams.um") as um:
        um.unlink_team_group.return_value = False
        r = _client().delete("/teams/1/groups/Applications")
    assert r.status_code == 404


# ── own-team scoping and privilege rules for non-root callers ─────────────────

LEAD = {"id": 2, "sub": "2", "username": "lead", "roles": ["team_lead"], "team_id": 1}
OWN, OTHER = 1, 2


def _as_non_root(user: dict):
    """Like _client_as, but also swaps require_admin (make_app pins it to root)."""
    from api.routes.teams import router

    app = make_app(router)
    app.dependency_overrides[get_current_user] = lambda: user
    app.dependency_overrides[require_admin] = lambda: user
    return TestClient(app, raise_server_exceptions=True)


def _lead():
    return _as_non_root(LEAD)


def _own_team():
    return patch("api.deps.live_team_id", return_value=OWN)


def test_team_lead_cannot_read_or_change_another_teams_roles():
    with patch("api.routes.teams.um") as um, _own_team():
        assert _lead().get(f"/teams/{OTHER}/roles").status_code == 403
        r = _lead().put(f"/teams/{OTHER}/roles", json={"roles": ["team_lead"]})
    assert r.status_code == 403
    um.set_team_roles.assert_not_called()


def test_team_lead_can_change_their_own_teams_roles():
    with patch("api.routes.teams.um") as um, _own_team():
        um.get_team_roles.return_value = []
        um.set_team_roles.return_value = True
        r = _lead().put(f"/teams/{OWN}/roles", json={"roles": ["operator"]})
    assert r.status_code == 200
    um.set_team_roles.assert_called_once()


def test_team_lead_cannot_grant_auditor_through_team_roles():
    with patch("api.routes.teams.um") as um, _own_team():
        um.get_team_roles.return_value = []
        r = _lead().put(f"/teams/{OWN}/roles", json={"roles": ["auditor"]})
    assert r.status_code == 403
    um.set_team_roles.assert_not_called()


def test_team_lead_cannot_touch_another_teams_host_groups():
    with patch("api.routes.teams.um") as um, _own_team():
        assert _lead().get(f"/teams/{OTHER}/groups").status_code == 403
        assert (
            _lead().post(f"/teams/{OTHER}/groups", json={"group_name": "Linux"}).status_code == 403
        )
        assert _lead().delete(f"/teams/{OTHER}/groups/Linux").status_code == 403
    um.link_team_group.assert_not_called()
    um.unlink_team_group.assert_not_called()


def test_team_lead_can_link_a_group_to_their_own_team():
    with patch("api.routes.teams.um") as um, _own_team():
        um.link_team_group.return_value = True
        r = _lead().post(f"/teams/{OWN}/groups", json={"group_name": "Linux"})
    assert r.status_code == 201


def test_display_order_needs_membership_but_not_home_team():
    with patch("api.routes.teams.um") as um:
        um.get_user_teams_ordered.return_value = [{"id": 1}, {"id": 5}]
        um.set_team_display_order.return_value = True
        ok = _lead().put("/teams/5/display-order", json={"display_order": 0})
        denied = _lead().put("/teams/9/display-order", json={"display_order": 0})
    assert ok.status_code == 200
    assert denied.status_code == 403


def test_team_lead_cannot_add_or_remove_root_or_auditor_members():
    for roles in (["root"], ["auditor"]):
        with patch("api.routes.teams.um") as um, patch("api.routes.teams.sync_bot"), _own_team():
            um.get_user_by_id.return_value = {"id": 9, "username": "x", "roles": roles}
            add = _lead().post(f"/teams/{OWN}/members", json={"user_id": 9})
            remove = _lead().delete(f"/teams/{OWN}/members/9")
        assert add.status_code == 403 and remove.status_code == 403, roles
        um.add_team_membership.assert_not_called()
        um.remove_team_membership.assert_not_called()


def test_team_lead_can_add_and_remove_ordinary_members():
    with patch("api.routes.teams.um") as um, patch("api.routes.teams.sync_bot"), _own_team():
        um.get_user_by_id.return_value = {"id": 7, "username": "x", "roles": ["operator"]}
        um.add_team_membership.return_value = True
        um.remove_team_membership.return_value = True
        um.get_team_name.return_value = "ops"
        assert _lead().post(f"/teams/{OWN}/members", json={"user_id": 7}).status_code == 201
        assert _lead().delete(f"/teams/{OWN}/members/7").status_code == 200


def test_add_member_unknown_user_is_404():
    with patch("api.routes.teams.um") as um, _own_team():
        um.get_user_by_id.return_value = None
        r = _lead().post(f"/teams/{OWN}/members", json={"user_id": 99})
    assert r.status_code == 404


def test_list_teams_is_scoped_for_non_global_viewers():
    teams = [{"id": 1, "name": "A"}, {"id": 2, "name": "B"}]
    with patch("api.routes.teams.um") as um:
        um.list_teams.return_value = teams
        um.get_user_teams_ordered.return_value = [{"id": 2}]
        mine = _as_non_root({**LEAD, "roles": ["member"]}).get("/teams").json()["teams"]
        everyone = _client().get("/teams").json()["teams"]
    assert [t["id"] for t in mine] == [2]
    assert len(everyone) == 2


def test_team_lead_can_adjust_other_roles_where_root_set_auditor_but_not_remove_it():
    with patch("api.routes.teams.um") as um, _own_team():
        um.get_team_roles.return_value = ["auditor"]
        um.set_team_roles.return_value = True
        kept = _lead().put(f"/teams/{OWN}/roles", json={"roles": ["auditor", "operator"]})
        dropped = _lead().put(f"/teams/{OWN}/roles", json={"roles": ["operator"]})
    assert kept.status_code == 200
    assert dropped.status_code == 403
