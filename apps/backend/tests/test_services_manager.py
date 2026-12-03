"""Tests for Services_Manager.py."""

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
        from Services_Manager import ServicesManager

        m = ServicesManager()
        m.zapi = MagicMock()
        return m


def _svc():
    return {
        "serviceid": "1",
        "name": "Web Portal",
        "algorithm": "1",
        "sortorder": "0",
        "weight": "0",
        "status": "0",
        "description": "",
        "tags": [],
        "problem_tags": [{"tag": "service", "operator": "0", "value": "shop"}],
        "children": [],
        "parents": [],
    }


def test_list_services_returns_list(mgr):
    mgr.zapi.service.get.return_value = [_svc()]
    result = mgr.list_services()
    assert isinstance(result, list)
    assert result[0]["serviceid"] == "1"
    assert result[0]["algorithm_label"] == "Most critical if all children have problems"


def test_list_services_returns_problem_tags(mgr):
    mgr.zapi.service.get.return_value = [_svc()]
    result = mgr.list_services()
    assert result[0]["problem_tags"] == [{"tag": "service", "operator": "0", "value": "shop"}]
    assert "selectProblemTags" in mgr.zapi.service.get.call_args.kwargs


def test_algorithm_labels_match_zabbix(mgr):
    from Services_Manager import SERVICE_ALGORITHM

    assert SERVICE_ALGORITHM[0] == "Set status to OK"
    assert SERVICE_ALGORITHM[1] == "Most critical if all children have problems"
    assert SERVICE_ALGORITHM[2] == "Most critical of child services"


def test_list_services_with_parentid(mgr):
    mgr.zapi.service.get.return_value = []
    result = mgr.list_services(parentid="5")
    assert result == []


def test_list_services_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_services()
    assert result == []


def test_create_service_returns_id(mgr):
    mgr.zapi.service.create.return_value = {"serviceids": ["42"]}
    result = mgr.create_service(name="New Service")
    assert result == "42"


def test_create_service_sends_parents_and_problem_tags(mgr):
    mgr.zapi.service.create.return_value = {"serviceids": ["9"]}
    mgr.create_service(
        name="Web tier",
        parent_ids=["1", "2"],
        problem_tags=[{"tag": "tier", "operator": 2, "value": "web"}, {"tag": ""}],
    )
    kwargs = mgr.zapi.service.create.call_args.kwargs
    assert kwargs["parents"] == [{"serviceid": "1"}, {"serviceid": "2"}]
    # the blank tag is dropped; operator 2 (contains) is preserved
    assert kwargs["problem_tags"] == [{"tag": "tier", "operator": 2, "value": "web"}]


def test_create_service_without_parents_omits_them(mgr):
    mgr.zapi.service.create.return_value = {"serviceids": ["9"]}
    mgr.create_service(name="Top level")
    kwargs = mgr.zapi.service.create.call_args.kwargs
    assert "parents" not in kwargs
    assert "problem_tags" not in kwargs


def test_create_service_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.create_service(name="X")


def test_delete_service_true(mgr):
    mgr.zapi.service.delete.return_value = {"serviceids": ["1"]}
    result = mgr.delete_service("1")
    assert result is True


def test_delete_service_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.delete_service("1")


def test_list_slas_returns_list(mgr):
    mgr.zapi.sla.get.return_value = [
        {
            "slaid": "1",
            "name": "SLA 99.9",
            "period": "PERIOD_MONTHLY",
            "slo": "99.9",
            "effective_date": "0",
            "timezone": "UTC",
            "status": "0",
            "description": "",
            "service_tags": [],
        }
    ]
    result = mgr.list_slas()
    assert isinstance(result, list)
    assert result[0]["slaid"] == "1"


def test_list_slas_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_slas()
    assert result == []


def test_delete_sla_true(mgr):
    mgr.zapi.sla.delete.return_value = {"slaids": ["1"]}
    result = mgr.delete_sla("1")
    assert result is True


def test_update_service_true(mgr):
    mgr.zapi.service.update.return_value = {"serviceids": ["1"]}
    result = mgr.update_service("1", name="Updated")
    assert result is True


def test_update_service_none_leaves_parents_alone(mgr):
    mgr.update_service("1", name="X")
    kwargs = mgr.zapi.service.update.call_args.kwargs
    assert "parents" not in kwargs
    assert "problem_tags" not in kwargs


def test_update_service_empty_list_clears_parents_and_tags(mgr):
    mgr.update_service("1", parent_ids=[], problem_tags=[])
    kwargs = mgr.zapi.service.update.call_args.kwargs
    assert kwargs["parents"] == []
    assert kwargs["problem_tags"] == []


def test_update_service_sets_parents(mgr):
    mgr.update_service("1", parent_ids=["7"])
    assert mgr.zapi.service.update.call_args.kwargs["parents"] == [{"serviceid": "7"}]


# ── get_sla_report ────────────────────────────────────────────────────────────


def test_get_sla_report_returns_list(mgr):
    mgr.zapi.sla.getsli.return_value = [
        {
            "slaid": "1",
            "sli": [{"period": {"dateFrom": 1700000000, "dateTo": 1700086400}, "sli": 99.9}],
        }
    ]
    result = mgr.get_sla_report("1")
    assert isinstance(result, list)


def test_get_sla_report_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.get_sla_report("1")
    assert result == []


def test_get_sla_report_error_returns_empty(mgr):
    mgr.zapi.sla.getsli.side_effect = Exception("sla not supported")
    result = mgr.get_sla_report("1")
    assert result == []


# ── create_sla ────────────────────────────────────────────────────────────────


def test_create_sla_returns_id(mgr):
    mgr.zapi.sla.create.return_value = {"slaids": ["42"]}
    result = mgr.create_sla(name="99.9 SLA", slo=99.9, period="PERIOD_MONTHLY")
    assert result == "42"


def test_create_sla_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.create_sla(name="X", slo=99.0, period="PERIOD_MONTHLY")


# ── add_health_monitor ────────────────────────────────────────────────────────


def test_add_health_monitor_success(mgr):
    mgr.zapi.item.get.return_value = []
    mgr.zapi.item.create.return_value = {"itemids": ["55"]}
    result = mgr.add_health_monitor("10", "Web check", "http://example.com")
    assert result["itemid"] == "55"


def test_add_health_monitor_duplicate_raises(mgr):
    mgr.zapi.item.get.return_value = [{"itemid": "1"}]
    with pytest.raises(RuntimeError, match="already exists"):
        mgr.add_health_monitor("10", "Web check", "http://example.com")


def test_add_health_monitor_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.add_health_monitor("10", "x", "http://x")


# ── list_health_monitors ──────────────────────────────────────────────────────


def test_list_health_monitors_returns_list(mgr):
    mgr.zapi.item.get.return_value = [
        {
            "itemid": "1",
            "name": "[HealthMon] Web check",
            "key_": "health.http[web_check]",
            "lastvalue": "ok",
            "lastclock": "1700000000",
            "state": "0",
            "description": '{"health_monitor": true, "expected": "ok", "url": "http://x"}',
            "hostid": "10",
            "hosts": [{"hostid": "10", "host": "srv01"}],
        }
    ]
    result = mgr.list_health_monitors()
    assert isinstance(result, list)
    assert result[0]["name"] == "Web check"


def test_list_health_monitors_zapi_none(mgr):
    mgr.zapi = None
    result = mgr.list_health_monitors()
    assert result == []


# ── delete_health_monitor ─────────────────────────────────────────────────────


def test_delete_health_monitor_success(mgr):
    mgr.zapi.item.get.return_value = [
        {
            "itemid": "1",
            "description": '{"health_monitor": true, "proc_itemid": null, "proc_created": false}',
        }
    ]
    result = mgr.delete_health_monitor("1")
    assert result is True


def test_delete_health_monitor_not_found_raises(mgr):
    mgr.zapi.item.get.return_value = []
    with pytest.raises(RuntimeError, match="not found"):
        mgr.delete_health_monitor("999")


def test_delete_health_monitor_zapi_none(mgr):
    mgr.zapi = None
    with pytest.raises(RuntimeError):
        mgr.delete_health_monitor("1")


# ── get_service_sla_status ────────────────────────────────────────────────────


def _sla(slaid="1", status=1):
    return {
        "slaid": slaid,
        "name": f"SLA {slaid}",
        "slo": 99.9,
        "period": "PERIOD_WEEKLY",
        "period_label": "Weekly",
        "status": status,
    }


def test_service_sla_status_returns_covering_slas(mgr):
    mgr.list_slas = MagicMock(return_value=[_sla("1")])
    mgr.zapi.sla.getsli.return_value = {
        "periods": [{"period_from": 100, "period_to": 200}],
        "serviceids": ["7"],
        "sli": [[{"uptime": 90, "downtime": 10, "sli": "99.62", "error_budget": -5}]],
    }
    out = mgr.get_service_sla_status("7")
    assert out == [
        {
            "slaid": "1",
            "name": "SLA 1",
            "slo": 99.9,
            "period_label": "Weekly",
            "sli": 99.62,
            "uptime": 90,
            "downtime": 10,
            "error_budget": -5,
            "period_from": 100,
            "period_to": 200,
        }
    ]
    assert mgr.zapi.sla.getsli.call_args.kwargs["serviceids"] == ["7"]


def test_service_sla_status_skips_disabled_uncovered_and_failing(mgr):
    mgr.list_slas = MagicMock(return_value=[_sla("1", status=0), _sla("2"), _sla("3")])
    # SLA 2 doesn't cover the service (empty result); SLA 3 raises
    mgr.zapi.sla.getsli.side_effect = [{"periods": [], "sli": [[]]}, Exception("not covered")]
    assert mgr.get_service_sla_status("7") == []
    assert mgr.zapi.sla.getsli.call_count == 2  # the disabled SLA is never queried
