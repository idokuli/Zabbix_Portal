"""Translate between Zabbix trigger-action objects and the simple form the portal's builder edits.

The builder covers the common case — "when a problem matches these conditions, message these
people, optionally escalate, and send a recovery message". Anything richer (remote commands,
custom condition logic, tags, ...) is detected as not-simple so the portal never edits an action
in a way that would silently discard that part of it.
"""

import re
from typing import Any

# Zabbix action filter condition types the builder understands.
CONDITION_TYPES = {"hostgroup": 0, "host": 1, "severity": 4}
_TYPE_NAMES = {v: k for k, v in CONDITION_TYPES.items()}
# Allowed operators per condition: 0 equals, 1 not equals, 5 >=, 6 <= (the last two for severity).
_OPERATORS = {"hostgroup": {0, 1}, "host": {0, 1}, "severity": {0, 5, 6}}

OP_SEND_MESSAGE = 0
OP_NOTIFY_ALL_INVOLVED = 11  # recovery: tell everyone who was notified about the problem

_ESC_PERIOD_RE = re.compile(r"^\d+[smhdw]?$")

DEFAULT_PROBLEM_SUBJECT = "Problem: {EVENT.NAME}"
DEFAULT_PROBLEM_MESSAGE = (
    "Problem started at {EVENT.TIME} on {EVENT.DATE}\n"
    "Problem name: {EVENT.NAME}\n"
    "Host: {HOST.NAME}\n"
    "Severity: {EVENT.SEVERITY}\n"
    "Operational data: {EVENT.OPDATA}\n"
    "Original problem ID: {EVENT.ID}"
)
DEFAULT_RECOVERY_SUBJECT = "Resolved in {EVENT.DURATION}: {EVENT.NAME}"
DEFAULT_RECOVERY_MESSAGE = (
    "Problem has been resolved at {EVENT.RECOVERY.TIME} on {EVENT.RECOVERY.DATE}\n"
    "Problem name: {EVENT.NAME}\n"
    "Problem duration: {EVENT.DURATION}\n"
    "Host: {HOST.NAME}\n"
    "Severity: {EVENT.SEVERITY}\n"
    "Original problem ID: {EVENT.ID}"
)


def parse_action(action: dict[str, Any]) -> dict[str, Any]:
    """Describe a Zabbix action (fetched with selectFilter/Operations/RecoveryOperations extend)."""
    reasons: list[str] = []
    raw_filter = action.get("filter")
    filt: dict[str, Any] = raw_filter if isinstance(raw_filter, dict) else {}
    if int(filt.get("evaltype", 0)) not in (0, 1):
        reasons.append("custom condition logic")

    conditions: list[dict[str, Any]] = []
    for c in filt.get("conditions", []):
        name = _TYPE_NAMES.get(int(c.get("conditiontype", -1)))
        if name is None:
            reasons.append("a condition type the builder doesn't support")
            continue
        conditions.append(
            {"type": name, "operator": int(c.get("operator", 0)), "value": str(c.get("value", ""))}
        )

    steps: list[dict[str, Any]] = []
    for op in action.get("operations") or []:
        if int(op.get("operationtype", -1)) != OP_SEND_MESSAGE or "opmessage" not in op:
            reasons.append("an operation other than sending a message")
            continue
        steps.append(
            {
                "step_from": int(op.get("esc_step_from", 1)),
                "step_to": int(op.get("esc_step_to", 1)),
                "mediatypeid": str(op["opmessage"].get("mediatypeid", "0")),
                "user_ids": [str(u["userid"]) for u in op.get("opmessage_usr", [])],
                "group_ids": [str(g["usrgrpid"]) for g in op.get("opmessage_grp", [])],
            }
        )
    steps.sort(key=lambda s: s["step_from"])

    recovery_ops = action.get("recovery_operations") or []
    if any(int(op.get("operationtype", -1)) != OP_NOTIFY_ALL_INVOLVED for op in recovery_ops):
        reasons.append("a recovery operation other than notifying everyone involved")

    return {
        "conditions": conditions,
        "steps": steps,
        "recovery_message": len(recovery_ops) > 0,
        "simple": not reasons,
        "reasons": sorted(set(reasons)),
    }


def _build_condition(c: dict[str, Any]) -> dict[str, Any]:
    ctype = c.get("type")
    if ctype not in CONDITION_TYPES:
        raise ValueError(f"Unsupported condition '{ctype}'")
    operator = int(c.get("operator", 0))
    if operator not in _OPERATORS[ctype]:
        raise ValueError(f"Operator not allowed for a {ctype} condition")
    value = str(c.get("value", "")).strip()
    if not value:
        raise ValueError(f"A {ctype} condition needs a value")
    if ctype == "severity" and value not in {"0", "1", "2", "3", "4", "5"}:
        raise ValueError("Severity must be 0 (not classified) to 5 (disaster)")
    return {"conditiontype": CONDITION_TYPES[ctype], "operator": operator, "value": value}


def build_action_params(spec: dict[str, Any]) -> dict[str, Any]:
    """Turn the builder's form into the keyword arguments for action.create / action.update."""
    name = str(spec.get("name", "")).strip()
    if not name:
        raise ValueError("An action needs a name")
    esc_period = str(spec.get("esc_period") or "1h")
    if not _ESC_PERIOD_RE.match(esc_period):
        raise ValueError("Escalation period must look like 30m, 1h or 1d")
    steps = spec.get("steps") or []
    if not steps:
        raise ValueError("Add at least one person or group to notify")

    operations = []
    for i, step in enumerate(steps, start=1):
        users, groups = step.get("user_ids") or [], step.get("group_ids") or []
        if not users and not groups:
            raise ValueError(f"Step {i} has nobody to notify")
        operations.append(
            {
                "operationtype": OP_SEND_MESSAGE,
                "esc_step_from": i,
                "esc_step_to": i,
                "esc_period": "0",  # 0 = use the action's own step duration
                "evaltype": 0,
                "opmessage": {
                    "default_msg": 0,
                    "mediatypeid": str(step.get("mediatypeid") or "0"),  # 0 = any media type
                    "subject": DEFAULT_PROBLEM_SUBJECT,
                    "message": DEFAULT_PROBLEM_MESSAGE,
                },
                "opmessage_usr": [{"userid": str(u)} for u in users],
                "opmessage_grp": [{"usrgrpid": str(g)} for g in groups],
            }
        )

    params: dict[str, Any] = {
        "name": name,
        "esc_period": esc_period,
        "filter": {
            "evaltype": 0,  # And/Or: same-type conditions are OR'd, different types AND'd
            "conditions": [_build_condition(c) for c in spec.get("conditions") or []],
        },
        "operations": operations,
        "recovery_operations": [],
    }
    if spec.get("recovery_message", True):
        params["recovery_operations"] = [
            {
                "operationtype": OP_NOTIFY_ALL_INVOLVED,
                "opmessage": {
                    "default_msg": 0,
                    "subject": DEFAULT_RECOVERY_SUBJECT,
                    "message": DEFAULT_RECOVERY_MESSAGE,
                },
            }
        ]
    return params
