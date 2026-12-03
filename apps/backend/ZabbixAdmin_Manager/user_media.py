"""Per-user notification media (where Zabbix sends each person's alerts)."""

import logging
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from zabbix_utils import ZabbixAPI

logger = logging.getLogger(__name__)

DEFAULT_SEVERITY = 63  # all six severity bits: not classified .. disaster
DEFAULT_PERIOD = "1-7,00:00-24:00"
_EMAIL_TYPE = 0
_NOT_CONNECTED = "Zabbix not connected"


def _as_list(sendto: object) -> list[str]:
    if isinstance(sendto, list):
        return [str(s) for s in sendto]
    return [str(sendto)] if sendto else []


class UserMediaMixin:
    """Mixed into ZabbixAdminManager. Assumes `self.zapi` from ZabbixBase."""

    if TYPE_CHECKING:
        zapi: "ZabbixAPI | None"

    def list_user_media(self) -> list[dict]:
        if not self.zapi:
            return []
        try:
            users = self.zapi.user.get(output="extend", selectMedias="extend", sortfield="username")
            return [
                {
                    "userid": u["userid"],
                    "username": u["username"],
                    "display": f"{u.get('name', '')} {u.get('surname', '')}".strip()
                    or u["username"],
                    "medias": [
                        {
                            "mediatypeid": str(m["mediatypeid"]),
                            "sendto": _as_list(m.get("sendto")),
                            "active": int(m.get("active", 0)),
                            "severity": int(m.get("severity", DEFAULT_SEVERITY)),
                            "period": m.get("period") or DEFAULT_PERIOD,
                        }
                        for m in u.get("medias", [])
                    ],
                }
                for u in users
            ]
        except Exception as e:
            logger.exception("list_user_media failed")
            raise RuntimeError(str(e)) from e

    def set_user_media(self, userid: str, medias: list[dict]) -> bool:
        """Replace ALL of a user's media (Zabbix's user.update replaces the whole set)."""
        if not self.zapi:
            raise RuntimeError(_NOT_CONNECTED)
        try:
            types = {
                str(t["mediatypeid"]): int(t["type"])
                for t in self.zapi.mediatype.get(output=["mediatypeid", "type"])
            }
            out = []
            for m in medias:
                mtid = str(m["mediatypeid"])
                if mtid not in types:
                    raise RuntimeError(f"Unknown media type {mtid}")
                addresses = [a.strip() for a in m.get("sendto", []) if a and a.strip()]
                if not addresses:
                    raise RuntimeError("Each media entry needs an address to send to")
                out.append(
                    {
                        "mediatypeid": mtid,
                        # Zabbix wants a list for email media and a single string for the rest.
                        "sendto": addresses if types[mtid] == _EMAIL_TYPE else addresses[0],
                        "active": 1 if int(m.get("active", 0)) else 0,
                        "severity": max(0, min(63, int(m.get("severity", DEFAULT_SEVERITY)))),
                        "period": m.get("period") or DEFAULT_PERIOD,
                    }
                )
            self.zapi.user.update(userid=userid, medias=out)
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e
