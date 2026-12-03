import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")

from unittest.mock import MagicMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from api.limiter import limiter
from Auth import get_current_user, require_admin, require_operator, require_root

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


def _bot():
    from api.routes.admin import router

    mock = MagicMock()
    app = make_app(router)
    return mock, app


# ── user groups ───────────────────────────────────────────────────────────────


def test_list_user_groups():
    mock, app = _bot()
    mock.list_user_groups.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/user-groups")
    assert r.status_code == 200
    assert "groups" in r.json()


def test_create_user_group_success():
    mock, app = _bot()
    mock.create_user_group.return_value = "10"
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/user-groups", json={"name": "Ops"})
    assert r.status_code == 200
    assert r.json()["usrgrpid"] == "10"


def test_create_user_group_zabbix_error():
    mock, app = _bot()
    mock.create_user_group.side_effect = RuntimeError("err")
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/user-groups", json={"name": "Ops"})
    assert r.status_code == 422


def test_delete_user_group_success():
    mock, app = _bot()
    mock.get_user_group.return_value = _detail("10", "Contractors")
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.um") as um,
        TestClient(app) as c,
    ):
        um.list_teams.return_value = []
        r = c.delete("/user-groups/10")
    assert r.status_code == 200


# ── roles ─────────────────────────────────────────────────────────────────────


def test_list_roles():
    mock, app = _bot()
    mock.list_roles.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/roles")
    assert r.status_code == 200
    assert "roles" in r.json()


def test_create_role_success():
    mock, app = _bot()
    mock.create_role.return_value = "5"
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/roles", json={"name": "Viewer", "type": 1})
    assert r.status_code == 200
    assert r.json()["roleid"] == "5"


def test_update_role_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/roles/5", json={"name": "Reader"})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_delete_role_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/roles/5")
    assert r.status_code == 200
    assert r.json()["ok"] is True


# ── api tokens ────────────────────────────────────────────────────────────────


def test_list_api_tokens():
    mock, app = _bot()
    mock.list_api_tokens.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/api-tokens")
    assert r.status_code == 200
    assert "tokens" in r.json()


def test_create_api_token_success():
    mock, app = _bot()
    mock.create_api_token.return_value = ("9", "abc123")
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/api-tokens", json={"name": "CI", "userid": "2", "expires_at": 0})
    assert r.status_code == 200
    assert r.json()["tokenid"] == "9"


def test_delete_api_token_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/api-tokens/9")
    assert r.status_code == 200
    assert r.json()["ok"] is True


# ── proxies ───────────────────────────────────────────────────────────────────


def test_list_proxies():
    mock, app = _bot()
    mock.list_proxies.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/proxies")
    assert r.status_code == 200
    assert "proxies" in r.json()


def test_create_proxy_success():
    mock, app = _bot()
    mock.create_proxy.return_value = "15"
    payload = {"name": "Proxy1", "operating_mode": 0}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/proxies", json=payload)
    assert r.status_code == 200
    assert r.json()["proxyid"] == "15"


def test_delete_proxy_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/proxies/15")
    assert r.status_code == 200
    assert r.json()["ok"] is True


# ── proxy groups ──────────────────────────────────────────────────────────────


def test_list_proxy_groups():
    mock, app = _bot()
    mock.list_proxy_groups.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/proxy_groups")
    assert r.status_code == 200
    assert "proxy_groups" in r.json()


def test_create_proxy_group_success():
    mock, app = _bot()
    mock.create_proxy_group.return_value = "20"
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/proxy_groups", json={"name": "Group1"})
    assert r.status_code == 200
    assert r.json()["proxygroupid"] == "20"


def test_delete_proxy_group_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/proxy_groups/20")
    assert r.status_code == 200


# ── macros ────────────────────────────────────────────────────────────────────


def test_list_macros():
    mock, app = _bot()
    mock.list_global_macros.return_value = []
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/macros")
    assert r.status_code == 200
    assert "macros" in r.json()


def test_create_macro_success():
    mock, app = _bot()
    mock.create_global_macro.return_value = "30"
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/macros", json={"macro": "{$TIMEOUT}", "value": "30s"})
    assert r.status_code == 200
    assert r.json()["globalmacroid"] == "30"


def test_update_macro_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/macros/30", json={"value": "60s"})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_delete_macro_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/macros/30")
    assert r.status_code == 200
    assert r.json()["ok"] is True


# ── admin settings/queue/housekeeping/auth ────────────────────────────────────


def test_get_queue():
    mock, app = _bot()
    mock.get_queue_overview.return_value = {"queue": []}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/queue")
    assert r.status_code == 200


def test_get_settings_success():
    mock, app = _bot()
    mock.get_settings.return_value = {"refresh_unsupported": "10"}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/settings")
    assert r.status_code == 200


def test_get_settings_zabbix_error():
    mock, app = _bot()
    mock.get_settings.side_effect = RuntimeError("err")
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/settings")
    assert r.status_code == 502


def test_update_housekeeping_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/admin/housekeeping", json={"hk_events_mode": 1})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_get_auth_settings_success():
    mock, app = _bot()
    mock.get_auth_settings.return_value = {"authentication_type": 0}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/auth")
    assert r.status_code == 200


def test_get_auth_settings_zabbix_error():
    mock, app = _bot()
    mock.get_auth_settings.side_effect = RuntimeError("err")
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/auth")
    assert r.status_code == 502


# ── portal LDAP ───────────────────────────────────────────────────────────────


def test_get_portal_ldap():
    mock, app = _bot()
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch(
            "api.routes.admin.get_portal_ldap_config",
            return_value={"host": "ldap.example.com", "bind_password": "secret"},
        ),
        TestClient(app) as c,
    ):
        r = c.get("/admin/auth/portal-ldap")
    assert r.status_code == 200
    # bind_password must be scrubbed
    assert r.json().get("bind_password") == ""


def test_save_portal_ldap_disabled_skips_test():
    mock, app = _bot()
    payload = {"enabled": False, "host": "ldap.example.com", "port": 389}
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.save_portal_ldap_config") as mock_save,
        patch("api.routes.admin.test_portal_ldap_connection") as mock_test,
        TestClient(app) as c,
    ):
        r = c.put("/admin/auth/portal-ldap", json=payload)
    assert r.status_code == 200
    mock_save.assert_called_once()
    mock_test.assert_not_called()


def test_save_portal_ldap_enabled_connection_fails():
    mock, app = _bot()
    payload = {"enabled": True, "host": "ldap.example.com", "port": 389}
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.save_portal_ldap_config"),
        patch(
            "api.routes.admin.test_portal_ldap_connection",
            return_value=(False, "timeout"),
        ),
        TestClient(app) as c,
    ):
        r = c.put("/admin/auth/portal-ldap", json=payload)
    assert r.status_code == 422


# ── missing endpoints ─────────────────────────────────────────────────────────


def test_list_zabbix_users():
    mock, app = _bot()
    mock.list_zabbix_users.return_value = [{"userid": "1", "username": "Admin"}]
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/zabbix-users")
    assert r.status_code == 200
    assert len(r.json()["users"]) == 1


def test_update_proxy_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/proxies/1", json={"name": "proxy1", "proxyMode": 0})
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_update_auth_settings_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/admin/auth", json={"authentication_type": 0})
    assert r.status_code == 200


def test_test_ldap_connection_success():
    mock, app = _bot()
    mock.test_ldap_connection.return_value = {"result": True}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post(
            "/admin/auth/ldap/test",
            json={
                "host": "ldap.example.com",
                "port": 389,
                "base_dn": "dc=example,dc=com",
                "search_attribute": "sAMAccountName",
                "test_username": "joe",
                "test_password": "secret",
            },
        )
    assert r.status_code == 200


def test_list_ldap_servers_success():
    mock, app = _bot()
    mock.list_ldap_userdirectories.return_value = [{"userdirectoryid": "1"}]
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/auth/ldap/servers")
    assert r.status_code == 200
    assert len(r.json()["servers"]) == 1


def test_get_ldap_server_success():
    mock, app = _bot()
    mock.get_ldap_userdirectory.return_value = {"userdirectoryid": "1", "name": "AD"}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/admin/auth/ldap/servers/1")
    assert r.status_code == 200


def test_create_ldap_server_success():
    mock, app = _bot()
    mock.create_ldap_userdirectory.return_value = "5"
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post(
            "/admin/auth/ldap/servers",
            json={
                "name": "AD",
                "host": "ldap.example.com",
                "port": 389,
                "base_dn": "dc=example,dc=com",
                "search_attribute": "sAMAccountName",
            },
        )
    assert r.status_code == 200
    assert r.json()["userdirectoryid"] == "5"


def test_update_ldap_server_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put(
            "/admin/auth/ldap/servers/1",
            json={
                "name": "AD",
                "host": "ldap.example.com",
                "port": 389,
                "base_dn": "dc=example,dc=com",
                "search_attribute": "sAMAccountName",
            },
        )
    assert r.status_code == 200


def test_delete_ldap_server_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.delete("/admin/auth/ldap/servers/1")
    assert r.status_code == 200


def test_set_default_ldap_server_success():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.post("/admin/auth/ldap/servers/1/default")
    assert r.status_code == 200


def test_test_portal_ldap_connection_ok():
    mock, app = _bot()
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.test_portal_ldap_connection", return_value=(True, "ok")),
    ):
        with TestClient(app) as c:
            r = c.post(
                "/admin/auth/portal-ldap/test",
                json={"host": "ldap.example.com", "port": 389},
            )
    assert r.status_code == 200
    assert r.json()["ok"] is True


def test_test_portal_ldap_connection_fails():
    mock, app = _bot()
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch(
            "api.routes.admin.test_portal_ldap_connection",
            return_value=(False, "timeout"),
        ),
        TestClient(app) as c,
    ):
        r = c.post(
            "/admin/auth/portal-ldap/test",
            json={"host": "ldap.example.com", "port": 389},
        )
    assert r.status_code == 422


def test_test_portal_ldap_with_user_ok():
    mock, app = _bot()

    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.test_portal_ldap_connection", return_value=(True, "ok")),
        patch("ldap_auth._do_ldap_auth", return_value={"uid": "joe"}),
        TestClient(app) as c,
    ):
        r = c.post(
            "/admin/auth/portal-ldap/test",
            json={
                "host": "ldap.example.com",
                "port": 389,
                "test_username": "joe",
                "test_password": "secret",
            },
        )
    assert r.status_code == 200
    assert "succeeded" in r.json()["message"]


def test_test_portal_ldap_user_not_found():
    mock, app = _bot()
    from ldap_auth import LdapUserNotFoundError

    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.test_portal_ldap_connection", return_value=(True, "ok")),
        patch("ldap_auth._do_ldap_auth", side_effect=LdapUserNotFoundError("joe")),
        TestClient(app) as c,
    ):
        r = c.post(
            "/admin/auth/portal-ldap/test",
            json={
                "host": "ldap.example.com",
                "port": 389,
                "test_username": "joe",
                "test_password": "wrong",
            },
        )
    assert r.status_code == 422


def test_test_portal_ldap_auth_returns_none():
    mock, app = _bot()
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.get_portal_ldap_config", return_value={}),
        patch("api.routes.admin.test_portal_ldap_connection", return_value=(True, "ok")),
        patch("ldap_auth._do_ldap_auth", return_value=None),
        TestClient(app) as c,
    ):
        r = c.post(
            "/admin/auth/portal-ldap/test",
            json={
                "host": "ldap.example.com",
                "port": 389,
                "test_username": "joe",
                "test_password": "wrong",
            },
        )
    assert r.status_code == 422


# ── user media ────────────────────────────────────────────────────────────────


def test_list_zabbix_user_media():
    mock, app = _bot()
    mock.list_user_media.return_value = [{"userid": "5", "medias": []}]
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.get("/zabbix-users/media")
    assert r.status_code == 200
    assert r.json() == {"users": [{"userid": "5", "medias": []}]}


def test_set_zabbix_user_media_passes_items():
    mock, app = _bot()
    body = {"medias": [{"mediatypeid": "1", "sendto": ["a@x.com"], "severity": 48}]}
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/zabbix-users/5/media", json=body)
    assert r.status_code == 200
    userid, medias = mock.set_user_media.call_args.args
    assert userid == "5"
    assert medias == [
        {
            "mediatypeid": "1",
            "sendto": ["a@x.com"],
            "active": 0,
            "severity": 48,
            "period": "1-7,00:00-24:00",
        }
    ]


def test_set_zabbix_user_media_zabbix_error_is_422():
    mock, app = _bot()
    mock.set_user_media.side_effect = RuntimeError("no permission")
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/zabbix-users/5/media", json={"medias": []})
    assert r.status_code == 422


# ── user groups: managed groups, and host-group scope for non-root ────────────

LEAD = {"id": 2, "sub": "2", "username": "lead", "roles": ["team_lead"], "team_id": 1}


def _as(app, user):
    app.dependency_overrides[get_current_user] = lambda: user
    return TestClient(app)


def _detail(gid, name, host_rights=(), tag_filters=(), userids=()):
    return {
        "usrgrpid": gid,
        "name": name,
        "gui_access": 0,
        "users_status": 0,
        "debug_mode": 0,
        "users": [{"userid": u, "username": f"u{u}"} for u in userids],
        "userids": list(userids),
        "hostgroup_rights": [{"id": i, "permission": 3} for i in host_rights],
        "templategroup_rights": [],
        "tag_filters": [{"groupid": i, "tag": "", "value": ""} for i in tag_filters],
    }


def _group(gid, name):
    return {"usrgrpid": gid, "name": name, "user_count": 0, "users": []}


def test_list_user_groups_marks_team_and_sync_managed_groups():
    mock, app = _bot()
    mock.list_user_groups.return_value = [
        _group("1", "Platform"),
        _group("2", "Zabbix administrators"),
        _group("3", "Zabbix Portal Users"),
        _group("4", "Contractors"),
    ]
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.um") as um,
        TestClient(app) as c,
    ):
        um.list_teams.return_value = [{"id": 1, "name": "Platform"}]
        by = {g["name"]: g["managed_by"] for g in c.get("/user-groups").json()["groups"]}
    assert by["Platform"] == {"kind": "team", "name": "Platform"}
    assert by["Zabbix administrators"]["kind"] == "sync"
    assert by["Zabbix Portal Users"]["kind"] == "sync"
    assert by["Contractors"] is None


def test_deleting_a_team_or_sync_group_is_refused_but_others_are_deleted():
    mock, app = _bot()
    groups = {"1": "Platform", "2": "Guests", "4": "Contractors"}
    mock.get_user_group.side_effect = lambda gid: _detail(gid, groups[gid])
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.um") as um,
        TestClient(app) as c,
    ):
        um.list_teams.return_value = [{"id": 1, "name": "Platform"}]
        team = c.delete("/user-groups/1")
        sync = c.delete("/user-groups/2")
        free = c.delete("/user-groups/4")
    assert team.status_code == 409 and "Teams page" in team.json()["detail"]
    assert sync.status_code == 409 and "user sync" in sync.json()["detail"]
    assert free.status_code == 200
    mock.delete_user_group.assert_called_once_with("4")


def test_team_lead_can_only_grant_rights_on_their_teams_host_groups():
    mock, app = _bot()
    mock.create_user_group.return_value = "9"
    host_groups = [{"groupid": "10", "name": "Platform"}, {"groupid": "11", "name": "Finance"}]
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.dc_bot") as dc,
        patch("api.routes.admin.team_group_names", return_value=["Platform"]),
    ):
        dc.list_host_groups.return_value = host_groups
        c = _as(app, LEAD)
        ok = c.post(
            "/user-groups", json={"name": "A", "hostgroup_rights": [{"id": "10", "permission": 3}]}
        )
        bad = c.post(
            "/user-groups", json={"name": "B", "hostgroup_rights": [{"id": "11", "permission": 3}]}
        )
        bad_tag = c.post(
            "/user-groups", json={"name": "C", "tag_filters": [{"groupid": "11", "tag": "x"}]}
        )
        no_rights = c.post("/user-groups", json={"name": "D"})
    assert ok.status_code == 200 and no_rights.status_code == 200
    assert bad.status_code == 403 and "Finance" in bad.json()["detail"]
    assert bad_tag.status_code == 403
    assert mock.create_user_group.call_count == 2


def test_root_is_not_limited_to_a_teams_host_groups():
    mock, app = _bot()
    mock.create_user_group.return_value = "9"
    with (
        patch("api.routes.admin.zadmin_bot", mock),
        patch("api.routes.admin.dc_bot") as dc,
        patch("api.routes.admin.team_group_names", return_value=None),
        TestClient(app) as c,
    ):
        r = c.post(
            "/user-groups",
            json={"name": "All", "hostgroup_rights": [{"id": "11", "permission": 3}]},
        )
    assert r.status_code == 200
    dc.list_host_groups.assert_not_called()


# ── editing a user group ──────────────────────────────────────────────────────


def _edit_env(mock, user, detail, allowed, teams=()):
    """Everything an edit/delete request touches, patched; returns the client."""
    from contextlib import ExitStack

    stack = ExitStack()
    stack.enter_context(patch("api.routes.admin.zadmin_bot", mock))
    um = stack.enter_context(patch("api.routes.admin.um"))
    um.list_teams.return_value = [{"id": 1, "name": t} for t in teams]
    dc = stack.enter_context(patch("api.routes.admin.dc_bot"))
    dc.list_host_groups.return_value = [
        {"groupid": "10", "name": "Platform"},
        {"groupid": "11", "name": "Finance"},
    ]
    stack.enter_context(patch("api.routes.admin.team_group_names", return_value=allowed))
    mock.get_user_group.return_value = detail
    _, app = _bot()
    return stack, _as(app, user) if user else TestClient(app)


def test_get_user_group_returns_everything_the_edit_form_needs():
    mock = MagicMock()
    detail = _detail("7", "Ops", host_rights=["10"], userids=["5"])
    stack, c = _edit_env(mock, None, detail, None)
    with stack:
        body = c.get("/user-groups/7").json()
    assert body["hostgroup_rights"] == [{"id": "10", "permission": 3}]
    assert body["userids"] == ["5"] and body["managed_by"] is None


def test_unknown_user_group_is_404():
    mock = MagicMock()
    stack, c = _edit_env(mock, None, None, None)
    with stack:
        assert c.get("/user-groups/99").status_code == 404
        assert c.put("/user-groups/99", json={"name": "X"}).status_code == 404


def test_update_replaces_name_members_and_rights():
    mock = MagicMock()
    stack, c = _edit_env(mock, None, _detail("7", "Ops", host_rights=["10"]), None)
    with stack:
        r = c.put(
            "/user-groups/7",
            json={
                "name": "Ops 2",
                "gui_access": 2,
                "userids": ["5", "6"],
                "hostgroup_rights": [{"id": "11", "permission": 2}],
            },
        )
    assert r.status_code == 200
    args, kwargs = mock.update_user_group.call_args
    assert args[:2] == ("7", "Ops 2") and args[2] == 2
    assert kwargs["userids"] == ["5", "6"]
    assert kwargs["hostgroup_rights"] == [{"id": "11", "permission": 2}]


def test_team_and_sync_groups_cannot_be_edited():
    for name in ("Platform", "Zabbix administrators"):
        mock = MagicMock()
        stack, c = _edit_env(mock, None, _detail("1", name), None, teams=("Platform",))
        with stack:
            r = c.put("/user-groups/1", json={"name": name})
        assert r.status_code == 409, name
        mock.update_user_group.assert_not_called()


def test_team_lead_can_edit_a_group_inside_their_teams_scope_but_not_grant_outside_it():
    mock = MagicMock()
    stack, c = _edit_env(mock, LEAD, _detail("7", "Ops", host_rights=["10"]), ["Platform"])
    with stack:
        ok = c.put(
            "/user-groups/7",
            json={"name": "Ops", "hostgroup_rights": [{"id": "10", "permission": 2}]},
        )
        bad = c.put(
            "/user-groups/7",
            json={"name": "Ops", "hostgroup_rights": [{"id": "11", "permission": 3}]},
        )
    assert ok.status_code == 200 and bad.status_code == 403
    assert mock.update_user_group.call_count == 1


def test_team_lead_cannot_change_or_delete_a_group_that_reaches_other_teams():
    mock = MagicMock()
    detail = _detail("7", "Everyone", host_rights=["10", "11"])
    stack, c = _edit_env(mock, LEAD, detail, ["Platform"])
    with stack:
        put = c.put("/user-groups/7", json={"name": "Everyone"})
        delete = c.delete("/user-groups/7")
    assert put.status_code == 403 and delete.status_code == 403
    assert "Finance" in put.json()["detail"] and "only root" in put.json()["detail"]
    mock.update_user_group.assert_not_called()
    mock.delete_user_group.assert_not_called()


def test_root_can_change_a_group_that_reaches_every_team():
    mock = MagicMock()
    stack, c = _edit_env(mock, None, _detail("7", "Everyone", host_rights=["10", "11"]), None)
    with stack:
        assert c.put("/user-groups/7", json={"name": "Everyone"}).status_code == 200
        assert c.delete("/user-groups/7").status_code == 200


# ── macros, proxy groups, housekeeping, and who may read the lists ────────────

MEMBER = {"id": 9, "sub": "9", "username": "m", "roles": ["member"], "team_id": 1}


def test_updating_a_macro_with_the_masked_placeholder_keeps_the_secret():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        assert c.put("/macros/5", json={"value": "••••••", "description": "d"}).status_code == 200
        assert c.put("/macros/5", json={"description": "d2"}).status_code == 200
        assert c.put("/macros/5", json={"value": "new", "description": "d3"}).status_code == 200
    values = [call.args[1] for call in mock.update_global_macro.call_args_list]
    assert values == [None, None, "new"]


def test_update_proxy_group_route():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        r = c.put("/proxy_groups/3", json={"name": "g", "failover_delay": "5m", "min_online": 2})
    assert r.status_code == 200
    mock.update_proxy_group.assert_called_once_with("3", "g", "5m", 2, "")


def test_members_cannot_read_macros_proxies_or_proxy_groups():
    for path in ("/macros", "/proxies", "/proxy_groups"):
        mock, app = _bot()
        app.dependency_overrides[get_current_user] = lambda: MEMBER
        with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
            assert c.get(path).status_code == 403, path


def test_housekeeping_rejects_malformed_periods_but_accepts_zabbix_units():
    mock, app = _bot()
    with patch("api.routes.admin.zadmin_bot", mock), TestClient(app) as c:
        for good in ("365d", "24h", "2y", "90"):
            assert c.put("/admin/housekeeping", json={"hk_history": good}).status_code == 200, good
        for bad in ("a year", "-5d", "1.5d", "", "d"):
            assert c.put("/admin/housekeeping", json={"hk_history": bad}).status_code == 422, bad
