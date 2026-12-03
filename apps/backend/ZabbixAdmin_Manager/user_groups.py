"""Zabbix user groups and the read-only Zabbix user list."""

import logging
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from zabbix_utils import ZabbixAPI

logger = logging.getLogger(__name__)

GUI_ACCESS = {0: "Default", 1: "Internal", 2: "LDAP", 3: "Disabled"}
USERS_STATUS = {0: "Enabled", 1: "Disabled"}


class UserGroupsMixin:
    """Mixed into ZabbixAdminManager. Assumes `self.zapi` from ZabbixBase."""

    if TYPE_CHECKING:
        zapi: "ZabbixAPI | None"

    def list_user_groups(self) -> list[dict]:
        if not self.zapi:
            return []
        try:
            groups = self.zapi.usergroup.get(
                output=["usrgrpid", "name", "gui_access", "users_status"],
                selectUsers=["userid", "username"],
                sortfield="name",
            )
            return [
                {
                    "usrgrpid": g["usrgrpid"],
                    "name": g["name"],
                    "gui_access": int(g["gui_access"]),
                    "gui_access_label": GUI_ACCESS.get(int(g["gui_access"]), "Default"),
                    "users_status": int(g["users_status"]),
                    "users_status_label": USERS_STATUS.get(int(g["users_status"]), "Enabled"),
                    "user_count": len(g.get("users", [])),
                    "users": g.get("users", []),
                }
                for g in groups
            ]
        except Exception as e:
            logger.exception("list_user_groups failed")
            raise RuntimeError(str(e)) from e

    def list_zabbix_users(self) -> list[dict]:
        if not self.zapi:
            return []
        try:
            users = self.zapi.user.get(
                output=["userid", "username", "name", "surname"],
                sortfield="username",
            )
            return [
                {
                    "userid": u["userid"],
                    "username": u["username"],
                    "display": f"{u.get('name', '')} {u.get('surname', '')}".strip()
                    or u["username"],
                }
                for u in users
            ]
        except Exception:
            logger.exception("list_zabbix_users failed")
            return []

    def create_user_group(
        self,
        name: str,
        gui_access: int = 0,
        users_status: int = 0,
        debug_mode: int = 0,
        userids: list[str] | None = None,
        hostgroup_rights: list[dict] | None = None,
        templategroup_rights: list[dict] | None = None,
        tag_filters: list[dict] | None = None,
    ) -> str:
        if not self.zapi:
            raise RuntimeError("Zabbix not connected")
        try:
            params: dict = {
                "name": name,
                "gui_access": gui_access,
                "users_status": users_status,
                "debug_mode": debug_mode,
            }
            if userids:
                params["userids"] = userids
            if hostgroup_rights:
                params["hostgroup_rights"] = [
                    {"id": r["id"], "permission": r["permission"]}
                    for r in hostgroup_rights
                    if r.get("id")
                ]
            if templategroup_rights:
                params["templategroup_rights"] = [
                    {"id": r["id"], "permission": r["permission"]}
                    for r in templategroup_rights
                    if r.get("id")
                ]
            if tag_filters:
                params["tag_filters"] = [
                    {
                        "groupid": f["groupid"],
                        "tag": f.get("tag", ""),
                        "value": f.get("value", ""),
                    }
                    for f in tag_filters
                    if f.get("groupid")
                ]
            result = self.zapi.usergroup.create(**params)
            return result["usrgrpids"][0]
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def get_user_group(self, usrgrpid: str) -> dict | None:
        """One group with its members, host/template-group rights and tag filters — what the
        edit form needs and what the portal checks before changing or deleting a group."""
        if not self.zapi:
            raise RuntimeError("Zabbix not connected")
        try:
            rows = self.zapi.usergroup.get(
                usrgrpids=[usrgrpid],
                output="extend",
                selectUsers=["userid", "username"],
                selectHostGroupRights="extend",
                selectTemplateGroupRights="extend",
                selectTagFilters="extend",
            )
        except Exception as e:
            raise RuntimeError(str(e)) from e
        if not rows:
            return None
        g = rows[0]
        return {
            "usrgrpid": g["usrgrpid"],
            "name": g["name"],
            "gui_access": int(g.get("gui_access", 0)),
            "users_status": int(g.get("users_status", 0)),
            "debug_mode": int(g.get("debug_mode", 0)),
            "users": g.get("users", []),
            "userids": [u["userid"] for u in g.get("users", [])],
            "hostgroup_rights": [
                {"id": r["id"], "permission": int(r["permission"])}
                for r in g.get("hostgroup_rights", [])
            ],
            "templategroup_rights": [
                {"id": r["id"], "permission": int(r["permission"])}
                for r in g.get("templategroup_rights", [])
            ],
            "tag_filters": [
                {"groupid": f["groupid"], "tag": f.get("tag", ""), "value": f.get("value", "")}
                for f in g.get("tag_filters", [])
            ],
        }

    def update_user_group(
        self,
        usrgrpid: str,
        name: str,
        gui_access: int = 0,
        users_status: int = 0,
        debug_mode: int = 0,
        userids: list[str] | None = None,
        hostgroup_rights: list[dict] | None = None,
        templategroup_rights: list[dict] | None = None,
        tag_filters: list[dict] | None = None,
    ) -> bool:
        """Replace a group's settings. Unlike create, empty lists are sent too: leaving rights or
        members out of the form must remove them, not silently keep them."""
        if not self.zapi:
            raise RuntimeError("Zabbix not connected")
        try:
            self.zapi.usergroup.update(
                usrgrpid=usrgrpid,
                name=name,
                gui_access=gui_access,
                users_status=users_status,
                debug_mode=debug_mode,
                userids=list(userids or []),
                hostgroup_rights=[
                    {"id": r["id"], "permission": r["permission"]}
                    for r in (hostgroup_rights or [])
                    if r.get("id")
                ],
                templategroup_rights=[
                    {"id": r["id"], "permission": r["permission"]}
                    for r in (templategroup_rights or [])
                    if r.get("id")
                ],
                tag_filters=[
                    {
                        "groupid": f["groupid"],
                        "tag": f.get("tag", ""),
                        "value": f.get("value", ""),
                    }
                    for f in (tag_filters or [])
                    if f.get("groupid")
                ],
            )
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def delete_user_group(self, usrgrpid: str) -> bool:
        if not self.zapi:
            raise RuntimeError("Zabbix not connected")
        try:
            self.zapi.usergroup.delete([usrgrpid])
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e
