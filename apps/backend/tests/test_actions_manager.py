"""Tests for Actions_Manager.py."""

import os

os.environ.setdefault("SECRET_KEY", "test-secret")
os.environ.setdefault("DATABASE_URL", "postgresql://test:test@localhost/test")
os.environ.setdefault("ZABBIX_URL", "http://fake-zabbix")
os.environ.setdefault("ZABBIX_USER", "Admin")
os.environ.setdefault("ZABBIX_PASS", "zabbix")

from unittest.mock import MagicMock, patch

import pytest


@pytest.fixture()
def mgr():
    with patch("zabbix_utils.ZabbixAPI"):
        from Actions_Manager import ActionsManager

        m = ActionsManager()
        m.zapi = MagicMock()
        return m


def test_list_actions_returns_list(mgr):
    mgr.zapi.action.get.return_value = [
        {
            "actionid": "1",
            "name": "Notify ops",
            "eventsource": "0",
            "status": "0",
            "esc_period": "1h",
        }
    ]
    result = mgr.list_actions()
    assert isinstance(result, list)
    assert result[0]["actionid"] == "1"


def test_list_actions_with_eventsource(mgr):
    mgr.zapi.action.get.return_value = []
    result = mgr.list_actions(eventsource=0)
    assert result == []


def test_list_actions_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_actions()
    assert result == []


def test_create_action_returns_id(mgr):
    mgr.zapi.action.create.return_value = {"actionids": ["42"]}
    result = mgr.create_action(name="Test Action", eventsource=0)
    assert result == "42"


def test_create_action_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.create_action(name="X", eventsource=0)


def test_delete_action_true(mgr):
    mgr.zapi.action.delete.return_value = {"actionids": ["1"]}
    result = mgr.delete_action("1")
    assert result is True


def test_delete_action_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.delete_action("1")


def test_toggle_action_true(mgr):
    mgr.zapi.action.update.return_value = {"actionids": ["1"]}
    result = mgr.toggle_action("1", status=1)
    assert result is True


def test_list_media_types_returns_list(mgr):
    mgr.zapi.mediatype.get.return_value = [
        {"mediatypeid": "1", "name": "Email", "type": "0", "status": "0"}
    ]
    result = mgr.list_media_types()
    assert isinstance(result, list)
    assert result[0]["mediatypeid"] == "1"


def test_list_media_types_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_media_types()
    assert result == []


def test_delete_media_type_true(mgr):
    mgr.zapi.mediatype.delete.return_value = {"mediatypeids": ["1"]}
    result = mgr.delete_media_type("1")
    assert result is True


def test_list_scripts_returns_list(mgr):
    mgr.zapi.script.get.return_value = [
        {
            "scriptid": "1",
            "name": "Ping",
            "command": "ping -c 3 {HOST.CONN}",
            "execute_on": "2",
            "type": "0",
            "scope": "2",
            "status": "0",
            "description": "",
        }
    ]
    result = mgr.list_scripts()
    assert isinstance(result, list)
    assert result[0]["scriptid"] == "1"


def test_list_scripts_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_scripts()
    assert result == []


def test_delete_script_true(mgr):
    mgr.zapi.script.delete.return_value = {"scriptids": ["1"]}
    result = mgr.delete_script("1")
    assert result is True


# ── create_media_type ────────────────────────────────────────────────────────


def test_create_media_type_email(mgr):
    mgr.zapi.mediatype.create.return_value = {"mediatypeids": ["5"]}
    result = mgr.create_media_type(name="Email", mtype=0)
    assert result == "5"
    call_kwargs = mgr.zapi.mediatype.create.call_args[1]
    assert call_kwargs["smtp_server"] == "localhost"


def test_create_media_type_script(mgr):
    mgr.zapi.mediatype.create.return_value = {"mediatypeids": ["6"]}
    result = mgr.create_media_type(name="MyScript", mtype=1, script="/bin/notify.sh")
    assert result == "6"
    call_kwargs = mgr.zapi.mediatype.create.call_args[1]
    assert call_kwargs["exec_path"] == "/bin/notify.sh"


def test_create_media_type_webhook(mgr):
    mgr.zapi.mediatype.create.return_value = {"mediatypeids": ["7"]}
    result = mgr.create_media_type(name="Webhook", mtype=4, webhook_script="return 1;")
    assert result == "7"
    call_kwargs = mgr.zapi.mediatype.create.call_args[1]
    assert call_kwargs["script"] == "return 1;"


def test_create_media_type_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.create_media_type(name="X", mtype=0)


def test_create_media_type_error(mgr):
    mgr.zapi.mediatype.create.side_effect = Exception("fail")
    with pytest.raises(RuntimeError):
        mgr.create_media_type(name="X", mtype=0)


# ── update_media_type ────────────────────────────────────────────────────────


def test_update_media_type_email(mgr):
    result = mgr.update_media_type("1", name="Email", mtype=0)
    assert result is True


def test_update_media_type_script(mgr):
    result = mgr.update_media_type("1", name="S", mtype=1, script="/bin/s.sh")
    assert result is True
    call_kwargs = mgr.zapi.mediatype.update.call_args[1]
    assert call_kwargs["exec_path"] == "/bin/s.sh"


def test_update_media_type_webhook(mgr):
    result = mgr.update_media_type("1", name="W", mtype=4, webhook_script="code")
    assert result is True
    call_kwargs = mgr.zapi.mediatype.update.call_args[1]
    assert call_kwargs["script"] == "code"


def test_update_media_type_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.update_media_type("1", name="X", mtype=0)


def test_update_media_type_error(mgr):
    mgr.zapi.mediatype.update.side_effect = Exception("fail")
    with pytest.raises(RuntimeError):
        mgr.update_media_type("1", name="X", mtype=0)


# ── toggle_media_type ────────────────────────────────────────────────────────


def test_toggle_media_type_ok(mgr):
    result = mgr.toggle_media_type("1", status=1)
    assert result is True


def test_toggle_media_type_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.toggle_media_type("1", status=0)


def test_toggle_media_type_error(mgr):
    mgr.zapi.mediatype.update.side_effect = Exception("fail")
    with pytest.raises(RuntimeError):
        mgr.toggle_media_type("1", status=0)


# ── create_script ────────────────────────────────────────────────────────────


def test_create_script_ok(mgr):
    mgr.zapi.script.create.return_value = {"scriptids": ["9"]}
    result = mgr.create_script(name="Ping", command="ping -c 3 {HOST.CONN}")
    assert result == "9"


def test_create_script_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.create_script(name="X", command="cmd")


def test_create_script_error(mgr):
    mgr.zapi.script.create.side_effect = Exception("fail")
    with pytest.raises(RuntimeError):
        mgr.create_script(name="X", command="cmd")


def test_delete_script_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.delete_script("1")


def test_delete_media_type_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.delete_media_type("1")


def test_media_type_labels_match_zabbix(mgr):
    from Actions_Manager import MEDIATYPE_TYPES

    assert MEDIATYPE_TYPES == {0: "Email", 1: "Script", 2: "SMS", 4: "Webhook"}


# ── builder: create / update ──────────────────────────────────────────────────

_SPEC = {
    "conditions": [{"type": "severity", "operator": 5, "value": "4"}],
    "steps": [{"user_ids": ["5"], "group_ids": [], "mediatypeid": "1"}],
    "recovery_message": True,
}


def test_create_action_with_spec_sends_full_configuration(mgr):
    mgr.zapi.action.create.return_value = {"actionids": ["9"]}
    assert mgr.create_action("Notify ops", 0, "15m", _SPEC) == "9"
    kwargs = mgr.zapi.action.create.call_args.kwargs
    assert kwargs["eventsource"] == 0 and kwargs["status"] == 0
    assert kwargs["filter"]["conditions"][0]["conditiontype"] == 4
    assert kwargs["operations"][0]["opmessage_usr"] == [{"userid": "5"}]
    assert kwargs["recovery_operations"][0]["operationtype"] == 11


def test_create_action_without_spec_is_the_old_bare_action(mgr):
    mgr.zapi.action.create.return_value = {"actionids": ["9"]}
    mgr.create_action("Bare", 0)
    assert mgr.zapi.action.create.call_args.kwargs["operations"] == []


def test_create_action_invalid_form_raises_runtime_error(mgr):
    with pytest.raises(RuntimeError, match="at least one"):
        mgr.create_action("X", 0, "1h", {**_SPEC, "steps": []})
    mgr.zapi.action.create.assert_not_called()


def _stored(**over):
    base = {
        "actionid": "9",
        "eventsource": "0",
        "filter": {"evaltype": "0", "conditions": []},
        "operations": [],
        "recovery_operations": [],
    }
    base.update(over)
    return base


def test_update_action_replaces_configuration_when_simple(mgr):
    mgr.zapi.action.get.return_value = [_stored()]
    assert mgr.update_action("9", "Renamed", "30m", _SPEC) is True
    kwargs = mgr.zapi.action.update.call_args.kwargs
    assert kwargs["actionid"] == "9" and kwargs["name"] == "Renamed"
    assert kwargs["esc_period"] == "30m"


def test_update_action_refuses_actions_the_builder_would_damage(mgr):
    mgr.zapi.action.get.return_value = [_stored(operations=[{"operationtype": "1"}])]
    with pytest.raises(RuntimeError, match="can't be edited here"):
        mgr.update_action("9", "X", "1h", _SPEC)
    mgr.zapi.action.update.assert_not_called()


def test_update_action_refuses_non_trigger_actions(mgr):
    mgr.zapi.action.get.return_value = [_stored(eventsource="2")]
    with pytest.raises(RuntimeError, match="isn't a trigger action"):
        mgr.update_action("9", "X", "1h", _SPEC)


def test_list_actions_includes_structured_detail(mgr):
    mgr.zapi.action.get.return_value = [
        {
            "actionid": "9",
            "name": "A",
            "eventsource": "0",
            "status": "0",
            "esc_period": "1h",
            "filter": {
                "evaltype": "0",
                "conditions": [{"conditiontype": "4", "operator": "5", "value": "3"}],
            },
            "operations": [],
            "recovery_operations": [],
        }
    ]
    row = mgr.list_actions(0)[0]
    assert row["condition_count"] == 1 and row["operation_count"] == 0
    assert row["detail"]["conditions"] == [{"type": "severity", "operator": 5, "value": "3"}]
