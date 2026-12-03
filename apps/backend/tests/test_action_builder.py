"""Tests for action_builder.py — the translation between Zabbix actions and the builder form."""

import pytest

from action_builder import build_action_params, parse_action


def _spec(**over):
    base = {
        "name": "Notify ops",
        "esc_period": "15m",
        "conditions": [{"type": "severity", "operator": 5, "value": "4"}],
        "steps": [{"user_ids": ["5"], "group_ids": ["7"], "mediatypeid": "1"}],
        "recovery_message": True,
    }
    base.update(over)
    return base


def test_build_creates_one_message_step_and_recovery():
    p = build_action_params(_spec())
    assert p["name"] == "Notify ops" and p["esc_period"] == "15m"
    assert p["filter"] == {
        "evaltype": 0,
        "conditions": [{"conditiontype": 4, "operator": 5, "value": "4"}],
    }
    (op,) = p["operations"]
    assert (op["operationtype"], op["esc_step_from"], op["esc_step_to"]) == (0, 1, 1)
    assert op["opmessage"]["mediatypeid"] == "1" and op["opmessage"]["default_msg"] == 0
    assert op["opmessage_usr"] == [{"userid": "5"}]
    assert op["opmessage_grp"] == [{"usrgrpid": "7"}]
    (rec,) = p["recovery_operations"]
    assert rec["operationtype"] == 11


def test_build_numbers_escalation_steps_in_order():
    p = build_action_params(
        _spec(steps=[{"user_ids": ["5"]}, {"group_ids": ["7"], "mediatypeid": "2"}])
    )
    assert [(o["esc_step_from"], o["esc_step_to"]) for o in p["operations"]] == [(1, 1), (2, 2)]
    assert p["operations"][0]["opmessage"]["mediatypeid"] == "0"  # any media


def test_build_without_recovery_clears_it():
    assert build_action_params(_spec(recovery_message=False))["recovery_operations"] == []


@pytest.mark.parametrize(
    "bad,msg",
    [
        ({"name": "  "}, "needs a name"),
        ({"steps": []}, "at least one"),
        ({"steps": [{"user_ids": [], "group_ids": []}]}, "nobody to notify"),
        ({"esc_period": "soon"}, "Escalation period"),
        ({"conditions": [{"type": "severity", "operator": 5, "value": "9"}]}, "Severity must be"),
        ({"conditions": [{"type": "host", "operator": 5, "value": "1"}]}, "Operator not allowed"),
        ({"conditions": [{"type": "hostgroup", "operator": 0, "value": " "}]}, "needs a value"),
        ({"conditions": [{"type": "tag", "operator": 0, "value": "x"}]}, "Unsupported condition"),
    ],
)
def test_build_rejects_invalid_forms(bad, msg):
    with pytest.raises(ValueError, match=msg):
        build_action_params(_spec(**bad))


def _zabbix_action(**over):
    base = {
        "filter": {
            "evaltype": "0",
            "conditions": [
                {"conditiontype": "4", "operator": "5", "value": "3"},
                {"conditiontype": "0", "operator": "0", "value": "12"},
            ],
        },
        "operations": [
            {
                "operationtype": "0",
                "esc_step_from": "2",
                "esc_step_to": "2",
                "opmessage": {"mediatypeid": "1"},
                "opmessage_usr": [{"userid": "5"}],
                "opmessage_grp": [],
            },
            {
                "operationtype": "0",
                "esc_step_from": "1",
                "esc_step_to": "1",
                "opmessage": {"mediatypeid": "0"},
                "opmessage_usr": [],
                "opmessage_grp": [{"usrgrpid": "7"}],
            },
        ],
        "recovery_operations": [{"operationtype": "11"}],
    }
    base.update(over)
    return base


def test_parse_simple_action_orders_steps_and_reads_everything():
    d = parse_action(_zabbix_action())
    assert d["simple"] is True and d["reasons"] == []
    assert d["conditions"] == [
        {"type": "severity", "operator": 5, "value": "3"},
        {"type": "hostgroup", "operator": 0, "value": "12"},
    ]
    assert [s["step_from"] for s in d["steps"]] == [1, 2]
    assert d["steps"][0]["group_ids"] == ["7"] and d["steps"][1]["user_ids"] == ["5"]
    assert d["recovery_message"] is True


def test_parse_flags_anything_the_builder_would_lose():
    d = parse_action(
        _zabbix_action(
            filter={
                "evaltype": "3",
                "conditions": [{"conditiontype": "25", "operator": "0", "value": "x"}],
            },
            operations=[{"operationtype": "1"}],
            recovery_operations=[{"operationtype": "0", "opmessage": {}}],
        )
    )
    assert d["simple"] is False
    assert set(d["reasons"]) == {
        "custom condition logic",
        "a condition type the builder doesn't support",
        "an operation other than sending a message",
        "a recovery operation other than notifying everyone involved",
    }


def test_parse_empty_action_is_simple_with_nothing_in_it():
    d = parse_action({"filter": [], "operations": [], "recovery_operations": []})
    assert d == {
        "conditions": [],
        "steps": [],
        "recovery_message": False,
        "simple": True,
        "reasons": [],
    }
