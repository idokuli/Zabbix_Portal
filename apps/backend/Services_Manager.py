import json
import logging
import re
import time

from Zabbix_Base import ZabbixBase

logger = logging.getLogger(__name__)

# Zabbix's own meaning of service.algorithm (6.0+): 1 and 2 are easy to swap.
SERVICE_ALGORITHM = {
    0: "Set status to OK",
    1: "Most critical if all children have problems",
    2: "Most critical of child services",
}
SLA_PERIOD = {
    "PERIOD_DAILY": "Daily",
    "PERIOD_WEEKLY": "Weekly",
    "PERIOD_MONTHLY": "Monthly",
    "PERIOD_QUARTERLY": "Quarterly",
    "PERIOD_ANNUALLY": "Annually",
}

_ZABBIX_NOT_CONNECTED = "Zabbix not connected"


def _problem_tags(tags: list[dict] | None) -> list[dict]:
    """Normalise problem tags to Zabbix's shape; operator 0 = equals, 2 = contains."""
    return [
        {
            "tag": t["tag"],
            "operator": int(t.get("operator", 0)),
            "value": t.get("value", ""),
        }
        for t in (tags or [])
        if t.get("tag")
    ]


class ServicesManager(ZabbixBase):
    def __init__(self):
        super().__init__()
        logger.info("Services Manager ready.")

    # ── Services ───────────────────────────────────────────────────────

    def list_services(self, parentid: str | None = None) -> list[dict]:
        if not self.zapi:
            return []
        try:
            params: dict = dict(
                output=[
                    "serviceid",
                    "name",
                    "algorithm",
                    "sortorder",
                    "weight",
                    "status",
                    "description",
                ],
                selectChildren=["serviceid", "name"],
                selectParents=["serviceid", "name"],
                selectTags=["tag", "value"],
                selectProblemTags=["tag", "operator", "value"],
                sortfield="name",
            )
            if parentid:
                params["parentids"] = [parentid]
            services = self.zapi.service.get(**params)
            return [
                {
                    "serviceid": s["serviceid"],
                    "name": s["name"],
                    "algorithm": int(s.get("algorithm", 0)),
                    "algorithm_label": SERVICE_ALGORITHM.get(
                        int(s.get("algorithm", 0)), SERVICE_ALGORITHM[0]
                    ),
                    "sortorder": int(s.get("sortorder", 0)),
                    "weight": int(s.get("weight", 0)),
                    "status": int(s.get("status", -1)),
                    "description": s.get("description", ""),
                    "tags": s.get("tags", []),
                    "problem_tags": s.get("problem_tags", []),
                    "children": s.get("children", []),
                    "parents": s.get("parents", []),
                }
                for s in services
            ]
        except Exception:
            logger.exception("list_services failed")
            return []

    def create_service(
        self,
        name: str,
        algorithm: int = 0,
        sortorder: int = 0,
        weight: int = 0,
        description: str = "",
        parent_ids: list[str] | None = None,
        problem_tags: list[dict] | None = None,
    ) -> str:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            params: dict = {
                "name": name,
                "algorithm": algorithm,
                "sortorder": sortorder,
                "weight": weight,
                "description": description,
            }
            if parent_ids:
                params["parents"] = [{"serviceid": pid} for pid in parent_ids]
            if problem_tags:
                params["problem_tags"] = _problem_tags(problem_tags)
            result = self.zapi.service.create(**params)
            return result["serviceids"][0]
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def delete_service(self, serviceid: str) -> bool:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            self.zapi.service.delete([serviceid])
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def update_service(
        self,
        serviceid: str,
        name: str | None = None,
        algorithm: int | None = None,
        description: str | None = None,
        parent_ids: list[str] | None = None,
        problem_tags: list[dict] | None = None,
    ) -> bool:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            params: dict = {"serviceid": serviceid}
            if name is not None:
                params["name"] = name
            if algorithm is not None:
                params["algorithm"] = algorithm
            if description is not None:
                params["description"] = description
            # None leaves the field alone; an empty list clears it (Zabbix replaces the whole set).
            if parent_ids is not None:
                params["parents"] = [{"serviceid": pid} for pid in parent_ids]
            if problem_tags is not None:
                params["problem_tags"] = _problem_tags(problem_tags)
            self.zapi.service.update(**params)
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e

    # ── SLA ────────────────────────────────────────────────────────────

    def list_slas(self) -> list[dict]:
        if not self.zapi:
            return []
        try:
            slas = self.zapi.sla.get(
                output=[
                    "slaid",
                    "name",
                    "slo",
                    "period",
                    "timezone",
                    "description",
                    "status",
                    "effective_date",
                ],
                selectServiceTags=["tag", "value"],
                sortfield="name",
            )
            return [
                {
                    "slaid": s["slaid"],
                    "name": s["name"],
                    "slo": float(s.get("slo", 99.9)),
                    "period": s.get("period", "PERIOD_MONTHLY"),
                    "period_label": SLA_PERIOD.get(
                        s.get("period", "PERIOD_MONTHLY"), s.get("period", "")
                    ),
                    "timezone": s.get("timezone", "UTC"),
                    "description": s.get("description", ""),
                    "status": int(s.get("status", 0)),
                    "effective_date": int(s.get("effective_date", 0)),
                    "service_tags": s.get("serviceTags", s.get("service_tags", [])),
                }
                for s in slas
            ]
        except Exception:
            logger.exception("list_slas failed")
            return []

    def create_sla(
        self,
        name: str,
        slo: float,
        period: str = "PERIOD_MONTHLY",
        timezone: str = "UTC",
        description: str = "",
        service_tags: list | None = None,
    ) -> str:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            result = self.zapi.sla.create(
                name=name,
                slo=str(slo),
                period=period,
                timezone=timezone,
                description=description,
                status=0,
                effective_date=0,
                service_tags=service_tags or [],
                schedule=[{"period_from": 0, "period_to": 86400} for _ in range(7)],
            )
            return result["slaids"][0]
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def delete_sla(self, slaid: str) -> bool:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            self.zapi.sla.delete([slaid])
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def get_sla_report(self, slaid: str, periods: int = 3) -> list[dict]:
        if not self.zapi:
            return []
        try:
            result = self.zapi.sla.getsli(slaid=slaid, periods=periods)
            return result if isinstance(result, list) else [result]
        except Exception as e:
            logger.warning("sla.getsli failed: %s", e)
            return []

    def get_service_sla_status(self, serviceid: str) -> list[dict]:
        """Current-period availability of one service, for every enabled SLA that covers it.

        Asks Zabbix itself (sla.getsli with serviceids) instead of matching service tags here —
        a service the SLA doesn't cover is simply not returned, so no coverage rules are guessed.
        """
        out: list[dict] = []
        for sla in self.list_slas():
            if sla.get("status") != 1:
                continue
            try:
                res = self.zapi.sla.getsli(slaid=sla["slaid"], serviceids=[serviceid], periods=1)
            except Exception as exc:
                logger.debug(
                    "sla.getsli skipped SLA %s for service %s: %s", sla["slaid"], serviceid, exc
                )
                continue
            first_period = (res.get("sli") or [[]])[0] if isinstance(res, dict) else []
            entry = first_period[0] if first_period else None
            if not entry:
                continue
            period = (res.get("periods") or [{}])[0]
            out.append(
                {
                    "slaid": sla["slaid"],
                    "name": sla["name"],
                    "slo": sla["slo"],
                    "period_label": sla["period_label"],
                    "sli": float(entry.get("sli", 0)),
                    "uptime": int(entry.get("uptime", 0)),
                    "downtime": int(entry.get("downtime", 0)),
                    "error_budget": int(entry.get("error_budget", 0)),
                    "period_from": int(period.get("period_from", 0)),
                    "period_to": int(period.get("period_to", 0)),
                }
            )
        return out

    # ── Health Monitors ────────────────────────────────────────────────

    @staticmethod
    def _hm_slug(name: str) -> str:
        slug = re.sub(r"[^a-z0-9]", "_", name.lower().strip())[:30].strip("_")
        return slug or "monitor"

    def add_health_monitor(
        self,
        hostid: str,
        name: str,
        url: str,
        expected_contains: str = "ok",
        process_name: str | None = None,
    ) -> dict:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            http_key = f"health.http[{self._hm_slug(name)}]"
            if self.zapi.item.get(hostids=[hostid], filter={"key_": http_key}, output=["itemid"]):
                raise RuntimeError(
                    "A health monitor with a similar name already exists on this host."
                )

            proc_itemid = None
            proc_created = False
            if process_name:
                proc_key = f"proc.num[{process_name}]"
                existing_proc = self.zapi.item.get(
                    hostids=[hostid], filter={"key_": proc_key}, output=["itemid"]
                )
                if existing_proc:
                    proc_itemid = existing_proc[0]["itemid"]
                else:
                    r = self.zapi.item.create(
                        hostid=hostid,
                        name=f"[HealthMon] Process: {process_name}",
                        key_=proc_key,
                        type=0,
                        value_type=3,
                        delay="1m",
                    )
                    proc_itemid = r["itemids"][0]
                    proc_created = True

            description = json.dumps(
                {
                    "health_monitor": True,
                    "expected": expected_contains,
                    "url": url,
                    "proc_itemid": proc_itemid,
                    "proc_created": proc_created,
                }
            )
            result = self.zapi.item.create(
                hostid=hostid,
                name=f"[HealthMon] {name}",
                key_=http_key,
                type=19,
                value_type=4,
                url=url,
                request_method=0,
                retrieve_mode=0,
                delay="1m",
                timeout="15s",
                description=description,
            )
            return {"itemid": result["itemids"][0], "proc_itemid": proc_itemid}
        except RuntimeError:
            raise
        except Exception as e:
            raise RuntimeError(str(e)) from e

    @staticmethod
    def _parse_health_monitor_configs(items: list[dict]) -> tuple[list[dict], list[str]]:
        configs = []
        proc_itemids = []
        for item in items:
            try:
                config = json.loads(item.get("description", "{}") or "{}")
            except Exception:
                config = {}
            configs.append(config)
            if config.get("proc_itemid"):
                proc_itemids.append(config["proc_itemid"])
        return configs, proc_itemids

    def _fetch_proc_states(self, proc_itemids: list[str]) -> dict:
        if not proc_itemids:
            return {}
        proc_items = self.zapi.item.get(
            itemids=proc_itemids,
            output=["itemid", "lastvalue", "lastclock", "state"],
        )
        return {p["itemid"]: p for p in proc_items}

    @staticmethod
    def _health_monitor_running(item: dict, config: dict, proc_map: dict, now: float) -> bool:
        proc_itemid = config.get("proc_itemid")
        if proc_itemid and proc_itemid in proc_map:
            proc = proc_map[proc_itemid]
            proc_clock = int(proc.get("lastclock") or 0)
            return (
                int(proc.get("state", 1)) == 0
                and proc_clock > 0
                and (now - proc_clock) < 600
                and (proc.get("lastvalue") or "0").strip() == "1"
            )
        state = int(item.get("state", 0))
        lastclock = int(item.get("lastclock") or 0)
        return state == 0 and lastclock > 0 and (now - lastclock) < 600

    @classmethod
    def _build_health_monitor_entry(
        cls, item: dict, config: dict, proc_map: dict, now: float
    ) -> dict:
        lastclock = int(item.get("lastclock") or 0)
        lastvalue = item.get("lastvalue", "") or ""
        expected = config.get("expected", "ok")
        proc_itemid = config.get("proc_itemid")
        running = cls._health_monitor_running(item, config, proc_map, now)
        working = running and expected.lower() in lastvalue.lower()
        host_info = (item.get("hosts") or [{}])[0]
        return {
            "itemid": item["itemid"],
            "name": item["name"].removeprefix("[HealthMon] "),
            "host": host_info.get("host", ""),
            "hostid": item.get("hostid", ""),
            "url": config.get("url", ""),
            "expected": expected,
            "running": running,
            "working": working,
            "last_value": lastvalue[:200] if lastvalue else None,
            "last_check": lastclock or None,
            "proc_itemid": proc_itemid,
            "has_proc_check": bool(proc_itemid),
        }

    def list_health_monitors(self, hostid: str | None = None) -> list[dict]:
        if not self.zapi:
            return []
        try:
            params: dict = dict(
                search={"key_": "health.http["},
                startSearch=True,
                output=[
                    "itemid",
                    "name",
                    "key_",
                    "lastvalue",
                    "lastclock",
                    "state",
                    "description",
                    "hostid",
                ],
                selectHosts=["hostid", "host"],
            )
            if hostid:
                params["hostids"] = [hostid]
            items = self.zapi.item.get(**params)

            configs, proc_itemids = self._parse_health_monitor_configs(items)
            proc_map = self._fetch_proc_states(proc_itemids)

            now = time.time()
            return [
                self._build_health_monitor_entry(item, config, proc_map, now)
                for item, config in zip(items, configs, strict=True)
            ]
        except Exception as e:
            logger.exception("list_health_monitors failed")
            raise RuntimeError(str(e)) from e

    def delete_health_monitor(self, itemid: str) -> bool:
        if not self.zapi:
            raise RuntimeError(_ZABBIX_NOT_CONNECTED)
        try:
            items = self.zapi.item.get(itemids=[itemid], output=["itemid", "description"])
            if not items:
                raise RuntimeError("Item not found")
            try:
                config = json.loads(items[0].get("description", "{}") or "{}")
            except Exception:
                config = {}
            self.zapi.item.delete([itemid])
            proc_itemid = config.get("proc_itemid")
            if proc_itemid and config.get("proc_created"):
                try:
                    self.zapi.item.delete([proc_itemid])
                except Exception as exc:
                    logger.debug(
                        "Failed to delete proc item during health-monitor cleanup: %s",
                        exc,
                    )
            return True
        except RuntimeError:
            raise
        except Exception as e:
            raise RuntimeError(str(e)) from e
