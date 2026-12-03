import logging
import time
from typing import Any

from Zabbix_Base import ZabbixBase

logger = logging.getLogger(__name__)

# Upper bound on events read to rank triggers, so one busy window can't pull the whole table.
_MAX_COUNTED_EVENTS = 50000

SEVERITY_MAP = {
    0: "Not classified",
    1: "Information",
    2: "Warning",
    3: "Average",
    4: "High",
    5: "Disaster",
}
PORTAL_SEVERITY = {
    0: "None",
    1: "Info",
    2: "Low",
    3: "Medium",
    4: "High",
    5: "Critical",
}

AUDIT_ACTIONS = {
    0: "Add",
    1: "Update",
    2: "Delete",
    3: "Login",
    4: "Logout",
    5: "Enable",
    6: "Disable",
    7: "History clear",
    8: "Execute",
    9: "Config refresh",
    10: "Push value",
}
AUDIT_RESOURCES = {
    0: "User",
    3: "Host",
    4: "Action",
    5: "Graph",
    6: "Graph element",
    7: "Trigger",
    8: "Host group",
    9: "Item",
    10: "Image",
    11: "Map",
    13: "Screen element",
    14: "History",
    15: "Discovery rule",
    16: "Service",
    17: "Maintenance",
    18: "Regex",
    19: "Macro",
    20: "Template",
    22: "User group",
    23: "Application",
    24: "Trigger",
    25: "Dashboard",
    26: "Report",
    27: "Module",
    28: "Event",
    29: "Alert",
    30: "Zabbix server",
    31: "Media type",
    32: "Proxy",
    33: "Authentication",
    34: "Template group",
    35: "User directory",
    36: "Housekeeping",
    37: "Connector",
    38: "Token",
    39: "Role",
    40: "Scheduled report",
}


class ReportManager(ZabbixBase):
    def __init__(self):
        super().__init__()
        logger.info("Report Manager ready.")

    # ── Top Triggers ───────────────────────────────────────────────────

    def _count_problem_events(self, since: int) -> dict[str, tuple[int, int]]:
        """Return {triggerid: (problem_count, last_fired_clock)} for trigger problem events
        since `since`. Newest events are kept if the window holds more than
        _MAX_COUNTED_EVENTS, so a very busy server under-counts the oldest ones."""
        events = self.zapi.event.get(
            source=0,  # trigger events
            object=0,
            value=1,  # PROBLEM (not OK) events only
            time_from=since,
            output=["eventid", "objectid", "clock"],
            sortfield=["clock"],
            sortorder="DESC",
            limit=_MAX_COUNTED_EVENTS,
        )
        counts: dict[str, tuple[int, int]] = {}
        for e in events:
            tid = e["objectid"]
            n, last = counts.get(tid, (0, 0))
            counts[tid] = (n + 1, max(last, int(e["clock"])))
        return counts

    def get_top_triggers(
        self, limit: int = 100, severity_min: int = 0, hours: int = 24
    ) -> list[dict]:
        """Triggers ranked by how many times they went into PROBLEM in the window.

        A trigger that fired often but is fine now still appears; a currently-firing
        trigger with no new event in the window does not (its problem started earlier)."""
        if not self.zapi:
            return []
        try:
            counts = self._count_problem_events(int(time.time()) - hours * 3600)
            if not counts:
                return []
            params: dict[str, Any] = dict(
                triggerids=list(counts),
                output=["triggerid", "description", "priority", "lastchange", "status", "value"],
                selectHosts=["hostid", "host", "name"],
                selectLastEvent=["eventid", "clock", "acknowledged"],
            )
            if severity_min > 0:
                params["filter"] = {"priority": list(range(severity_min, 6))}
            triggers = self.zapi.trigger.get(**params)
            rows = [
                {
                    "triggerid": t["triggerid"],
                    "description": t["description"],
                    "priority": int(t["priority"]),
                    "severity_label": PORTAL_SEVERITY.get(int(t["priority"]), "Unknown"),
                    "lastchange": int(t["lastchange"]),
                    "status": int(t["status"]),
                    "value": int(t["value"]),
                    "hosts": t.get("hosts", []),
                    "last_event": t.get("lastEvent"),
                    "problem_count": counts[t["triggerid"]][0],
                    "last_fired": counts[t["triggerid"]][1],
                }
                for t in triggers
                if t["triggerid"] in counts
            ]
            rows.sort(key=lambda r: (-r["problem_count"], -r["last_fired"]))
            return rows[:limit]
        except Exception as e:
            logger.exception("get_top_triggers failed")
            raise RuntimeError(str(e)) from e

    # ── Audit Log ──────────────────────────────────────────────────────

    def get_audit_log(
        self, limit: int = 200, time_from: int | None = None, userid: str | None = None
    ) -> list[dict]:
        if not self.zapi:
            return []
        try:
            params: dict = dict(output="extend", limit=limit, sortfield="clock", sortorder="DESC")
            if time_from:
                params["time_from"] = time_from
            if userid:
                params["userids"] = [userid]
            entries = self.zapi.auditlog.get(**params)
            return [
                {
                    "auditid": e.get("auditid", ""),
                    "userid": e.get("userid", ""),
                    "username": e.get("username", ""),
                    "clock": int(e.get("clock", 0)),
                    "action": AUDIT_ACTIONS.get(int(e.get("action", 0)), str(e.get("action", ""))),
                    "resourcetype": AUDIT_RESOURCES.get(
                        int(e.get("resourcetype", 0)), str(e.get("resourcetype", ""))
                    ),
                    "resourceid": e.get("resourceid", ""),
                    "resourcename": e.get("resourcename", ""),
                    "ip": e.get("ip", ""),
                    "details": e.get("details", ""),
                }
                for e in entries
            ]
        except Exception as e:
            logger.exception("get_audit_log failed")
            raise RuntimeError(str(e)) from e

    # ── Action Log ────────────────────────────────────────────────────

    def get_action_log(self, limit: int = 200, time_from: int | None = None) -> list[dict]:
        if not self.zapi:
            return []
        try:
            params: dict = dict(output="extend", limit=limit, sortfield="clock", sortorder="DESC")
            if time_from:
                params["time_from"] = time_from
            alerts = self.zapi.alert.get(**params)
            return [
                {
                    "alertid": a.get("alertid", ""),
                    "actionid": a.get("actionid", ""),
                    "eventid": a.get("eventid", ""),
                    "clock": int(a.get("clock", 0)),
                    "message": a.get("message", ""),
                    "subject": a.get("subject", ""),
                    "sendto": a.get("sendto", ""),
                    "status": int(a.get("status", 0)),
                    "retries": int(a.get("retries", 0)),
                    "error": a.get("error", ""),
                    "mediatypeid": a.get("mediatypeid", ""),
                    "userid": a.get("userid", ""),
                }
                for a in alerts
            ]
        except Exception as e:
            logger.exception("get_action_log failed")
            raise RuntimeError(str(e)) from e

    # ── Notifications (Zabbix delivery history) ───────────────────────

    def get_notification_history(
        self, hours: int = 24, limit: int = 500, include_commands: bool = False
    ) -> list[dict]:
        """Return recent Zabbix notification deliveries (alerts sent to users by Zabbix actions).

        Remote commands run by actions (alerttype 1) are left out unless include_commands is
        set; rows carry `alerttype` (0 message, 1 remote command) either way."""
        if not self.zapi:
            return []
        import time as _time

        try:
            since = int(_time.time()) - hours * 3600
            # alerttype filter param was removed in Zabbix 7.x — filter by value in Python instead
            kwargs: dict = dict(
                output=[
                    "alertid",
                    "userid",
                    "mediatypeid",
                    "clock",
                    "sendto",
                    "subject",
                    "message",
                    "status",
                    "retries",
                    "error",
                    "eventid",
                    "alerttype",
                ],
                time_from=since,
                sortfield="clock",
                sortorder="DESC",
                limit=limit,
            )
            if self._zabbix_version < (7, 0) and not include_commands:
                kwargs["alerttype"] = 0
            alerts = self.zapi.alert.get(**kwargs)
            # Zabbix 7 dropped the alerttype request filter, so filter here (0 = message)
            if self._zabbix_version >= (7, 0) and not include_commands:
                alerts = [a for a in alerts if str(a.get("alerttype", "0")) == "0"]
            # Batch-fetch usernames and media type names
            user_ids = list({a["userid"] for a in alerts if a.get("userid")})
            mtype_ids = list({a["mediatypeid"] for a in alerts if a.get("mediatypeid")})
            user_map: dict = {}
            mtype_map: dict = {}
            if user_ids:
                try:
                    users = self.zapi.user.get(userids=user_ids, output=["userid", "username"])
                    user_map = {u["userid"]: u["username"] for u in users}
                except Exception as exc:
                    logger.debug("Failed to enrich notification user names: %s", exc)
            if mtype_ids:
                try:
                    mtypes = self.zapi.mediatype.get(
                        mediatypeids=mtype_ids, output=["mediatypeid", "name"]
                    )
                    mtype_map = {m["mediatypeid"]: m["name"] for m in mtypes}
                except Exception as exc:
                    logger.debug("Failed to enrich notification media type names: %s", exc)
            STATUS_LABELS = {0: "Not sent", 1: "Sent", 2: "Failed"}
            return [
                {
                    "alertid": a["alertid"],
                    "clock": int(a["clock"]),
                    "sendto": a.get("sendto", ""),
                    "subject": a.get("subject", ""),
                    "status": int(a.get("status", 0)),
                    "status_label": STATUS_LABELS.get(int(a.get("status", 0)), "Unknown"),
                    "error": a.get("error", ""),
                    "username": user_map.get(a.get("userid", ""), a.get("userid", "")),
                    "media_type": mtype_map.get(a.get("mediatypeid", ""), ""),
                    "message": a.get("message", ""),
                    "retries": int(a.get("retries", 0) or 0),
                    "eventid": a.get("eventid", ""),
                    "alerttype": int(a.get("alerttype", 0) or 0),
                }
                for a in alerts
            ]
        except Exception as e:
            logger.exception("get_notification_history failed")
            raise RuntimeError(str(e)) from e

    # ── Availability ───────────────────────────────────────────────────

    def get_availability(
        self,
        hours: int = 24,
        groupid: str | None = None,
        time_from: int | None = None,
        time_to: int | None = None,
    ) -> list[dict]:
        """Per-host availability based on problems in the time window.

        Pass explicit time_from/time_to (epoch seconds) for a specific date range — e.g.
        the Availability report's month-range picker, which can span up to 6 months and
        need not end at "now". Without them, the window is the last `hours` hours up to
        now (the report's preset buttons: 1h/6h/24h/7d/30d)."""
        if not self.zapi:
            return []
        try:
            now = int(time.time())
            since = time_from if time_from is not None else now - hours * 3600
            until = time_to if time_to is not None else now
            window = until - since
            if window <= 0:
                return []
            params: dict = dict(
                output=["eventid", "objectid", "clock", "r_clock", "severity", "name"],
                time_from=since,
                limit=2000,
            )
            # Only constrain the upper bound for an explicit past range — the preset
            # buttons intentionally have no upper bound (they run up to "now").
            if time_to is not None:
                params["time_till"] = until
            if groupid:
                params["groupids"] = [groupid]
            problems = self.zapi.problem.get(**params)

            if not problems:
                return []

            # problem.get no longer supports selectHosts in Zabbix 7.x;
            # resolve hosts via trigger.get (objectid = triggerid for trigger problems)
            triggerids = list({p["objectid"] for p in problems})
            triggers = self.zapi.trigger.get(
                output=["triggerid"],
                selectHosts=["hostid", "host"],
                triggerids=triggerids,
            )
            trig_to_hosts = {t["triggerid"]: t.get("hosts", []) for t in triggers}
            host_down = self._aggregate_host_downtime(problems, trig_to_hosts, since, until)

            results = [
                {
                    **v,
                    "availability_pct": round(
                        100.0 * max(0, window - v["downtime_seconds"]) / window, 2
                    ),
                }
                for v in host_down.values()
            ]
            return sorted(results, key=lambda x: x["availability_pct"])
        except Exception as e:
            logger.exception("get_availability failed")
            raise RuntimeError(str(e)) from e

    @staticmethod
    def _aggregate_host_downtime(
        problems: list[dict], trig_to_hosts: dict[str, list[dict]], since: int, until: int
    ) -> dict[str, dict]:
        """Sum per-host downtime seconds and problem counts, clamping each problem's
        window to [since, until] (an unresolved problem is clamped to `until`, not
        "now" — see get_availability's docstring)."""
        host_down: dict[str, dict] = {}
        for p in problems:
            start = int(p["clock"])
            end = int(p["r_clock"]) if p.get("r_clock") and int(p["r_clock"]) > 0 else until
            downtime = max(0, min(end, until) - max(start, since))
            for h in trig_to_hosts.get(p["objectid"], []):
                hid = h["hostid"]
                if hid not in host_down:
                    host_down[hid] = {
                        "hostid": hid,
                        "hostname": h["host"],
                        "downtime_seconds": 0,
                        "problem_count": 0,
                    }
                host_down[hid]["problem_count"] += 1
                host_down[hid]["downtime_seconds"] += downtime
        return host_down
