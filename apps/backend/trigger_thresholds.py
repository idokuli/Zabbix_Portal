"""Alert thresholds for graph overlays: the numeric level a simple trigger fires at.

Only triggers whose whole expression is one comparison on a single item
(``last(/host/key)>90`` or classic ``{host:key.last()}>90``) are reported.
Anything more complex (several conditions, arithmetic, nodata, ...) has no single
line to draw, so it is skipped rather than approximated.
"""

import logging
import re
from typing import Any

logger = logging.getLogger(__name__)

_OP = r"(?P<op>>=|<=|>|<)\s*(?P<val>-?\d+(?:\.\d+)?)\s*$"


def _patterns(key: str) -> list[re.Pattern[str]]:
    k = re.escape(key)
    return [
        # Zabbix 6.2 and newer: function of /host/key compared to a number
        re.compile(rf"^\s*(?:last|avg|min|max)\(\s*/[^/]+/{k}\s*(?:,[^()]*)?\)\s*{_OP}"),
        # Classic syntax: {host:key.function()} compared to a number
        re.compile(rf"^\s*\{{[^:}}]+:{k}\.(?:last|avg|min|max)\([^)]*\)\}}\s*{_OP}"),
    ]


def parse_threshold(expression: str, key: str) -> tuple[str, float] | None:
    """Return (operator, value) if *expression* is a single comparison on item *key*."""
    for pat in _patterns(key):
        m = pat.match(expression)
        if m:
            return m.group("op"), float(m.group("val"))
    return None


def thresholds_for_items(zapi: Any, itemids: list[str]) -> dict[str, list[dict[str, Any]]]:
    """Map itemid -> [{value, operator, severity, name}] for enabled simple triggers."""
    out: dict[str, list[dict[str, Any]]] = {}
    if not zapi or not itemids:
        return out
    try:
        triggers = zapi.trigger.get(
            itemids=itemids,
            output="extend",
            selectItems=["itemid", "key_"],
        )
    except Exception as exc:
        logger.debug("trigger.get for thresholds failed: %s", exc)
        return out
    for trig in triggers:
        if str(trig.get("status", "0")) != "0":
            continue
        for item in trig.get("items", []):
            if item.get("itemid") not in itemids:
                continue
            parsed = parse_threshold(trig.get("expression", ""), item.get("key_", ""))
            if parsed:
                op, value = parsed
                out.setdefault(item["itemid"], []).append(
                    {
                        "value": value,
                        "operator": op,
                        "severity": int(trig.get("priority", 0)),
                        "name": trig.get("description", ""),
                    }
                )
    return out
