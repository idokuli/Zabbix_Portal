"""Tests for Report_Manager.py."""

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
        from Report_Manager import ReportManager

        m = ReportManager()
        m.zapi = MagicMock()
        return m


def _trigger(tid, priority="4", value="0"):
    return {
        "triggerid": tid,
        "description": f"Trigger {tid}",
        "priority": priority,
        "lastchange": "1700000000",
        "status": "0",
        "value": value,
        "hosts": [{"hostid": "5", "host": "srv01", "name": "srv01"}],
    }


def test_get_top_triggers_ranks_by_problem_count(mgr):
    mgr.zapi.event.get.return_value = [
        {"eventid": "1", "objectid": "10", "clock": "100"},
        {"eventid": "2", "objectid": "20", "clock": "300"},
        {"eventid": "3", "objectid": "20", "clock": "200"},
        {"eventid": "4", "objectid": "20", "clock": "250"},
    ]
    mgr.zapi.trigger.get.return_value = [_trigger("10"), _trigger("20")]
    result = mgr.get_top_triggers()
    assert [r["triggerid"] for r in result] == ["20", "10"]
    assert result[0]["problem_count"] == 3 and result[0]["last_fired"] == 300
    assert result[1]["problem_count"] == 1
    # only PROBLEM events of triggers are counted
    kwargs = mgr.zapi.event.get.call_args.kwargs
    assert kwargs["value"] == 1 and kwargs["source"] == 0 and kwargs["object"] == 0


def test_get_top_triggers_includes_resolved_triggers_and_applies_limit(mgr):
    mgr.zapi.event.get.return_value = [
        {"eventid": "1", "objectid": "10", "clock": "100"},
        {"eventid": "2", "objectid": "20", "clock": "200"},
    ]
    mgr.zapi.trigger.get.return_value = [_trigger("10", value="0"), _trigger("20", value="0")]
    assert len(mgr.get_top_triggers(limit=1)) == 1


def test_get_top_triggers_no_events_skips_trigger_lookup(mgr):
    mgr.zapi.event.get.return_value = []
    assert mgr.get_top_triggers() == []
    mgr.zapi.trigger.get.assert_not_called()


def test_get_top_triggers_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_top_triggers()
    assert result == []


def test_get_audit_log_returns_list(mgr):
    mgr.zapi.auditlog.get.return_value = [
        {
            "auditid": "1",
            "userid": "2",
            "username": "admin",
            "clock": "1700000000",
            "action": "1",
            "resourcetype": "0",
            "resourcename": "testuser",
            "ip": "127.0.0.1",
            "details": "",
        }
    ]
    result = mgr.get_audit_log()
    assert isinstance(result, list)
    assert result[0]["auditid"] == "1"


def test_get_audit_log_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_audit_log()
    assert result == []


def test_get_action_log_returns_list(mgr):
    mgr.zapi.alert.get.return_value = [
        {
            "alertid": "1",
            "actionid": "2",
            "clock": "1700000000",
            "message": "Sent OK",
            "retries": "0",
            "status": "1",
            "error": "",
            "mediatypeid": "1",
            "userid": "1",
            "sendto": "ops@example.com",
            "subject": "Problem",
        }
    ]
    mgr.zapi.action.get.return_value = [{"actionid": "2", "name": "Notify"}]
    result = mgr.get_action_log()
    assert isinstance(result, list)


def test_get_action_log_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_action_log()
    assert result == []


def test_get_notification_history_returns_list(mgr):
    mgr.zapi.alert.get.return_value = [
        {
            "alertid": "1",
            "clock": "1700000000",
            "status": "1",
            "retries": "0",
            "error": "",
            "sendto": "ops@example.com",
            "subject": "Problem: CPU",
            "message": "Server srv01 CPU > 90%",
            "mediatypeid": "1",
            "userid": "1",
        }
    ]
    mgr.zapi.mediatype.get.return_value = [{"mediatypeid": "1", "name": "Email"}]
    result = mgr.get_notification_history()
    assert isinstance(result, list)


def test_get_notification_history_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_notification_history()
    assert result == []


def test_get_availability_returns_list(mgr):
    mgr.zapi.hostgroup.get.return_value = [{"groupid": "1", "name": "Linux"}]
    mgr.zapi.host.get.return_value = [
        {"hostid": "1", "host": "srv01", "available": "1", "error": ""}
    ]
    result = mgr.get_availability()
    assert isinstance(result, list)


def test_get_availability_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_availability()
    assert result == []


def test_get_availability_explicit_range_passes_time_till(mgr):
    mgr.zapi.problem.get.return_value = []
    result = mgr.get_availability(time_from=1000, time_to=2000)
    assert result == []
    call_kwargs = mgr.zapi.problem.get.call_args.kwargs
    assert call_kwargs["time_from"] == 1000
    assert call_kwargs["time_till"] == 2000


def test_get_availability_explicit_range_clamps_ongoing_problem_to_time_to(mgr):
    # A still-open problem (no r_clock) that started mid-range must be clamped to the
    # range's end, not "now" — otherwise a past month's report would overstate downtime
    # for anything still unresolved today.
    mgr.zapi.problem.get.return_value = [
        {"eventid": "1", "objectid": "10", "clock": "1500", "r_clock": "0", "severity": "3"}
    ]
    mgr.zapi.trigger.get.return_value = [
        {"triggerid": "10", "hosts": [{"hostid": "1", "host": "srv01"}]}
    ]
    result = mgr.get_availability(time_from=1000, time_to=2000)
    assert result[0]["downtime_seconds"] == 500  # clamped to time_to (2000), not now


def test_get_availability_invalid_range_returns_empty(mgr):
    result = mgr.get_availability(time_from=2000, time_to=1000)
    assert result == []
