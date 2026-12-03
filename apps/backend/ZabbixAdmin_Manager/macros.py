"""Zabbix global macros."""

import logging
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from zabbix_utils import ZabbixAPI

logger = logging.getLogger(__name__)


# What the list shows instead of a secret macro's value (Zabbix never returns it). Never send it
# back as a value: that would overwrite the real secret with these characters.
HIDDEN_VALUE_MASK = "••••••"


class MacrosMixin:
    """Mixed into ZabbixAdminManager. Assumes `self.zapi` from ZabbixBase."""

    if TYPE_CHECKING:
        zapi: "ZabbixAPI | None"

    def list_global_macros(self) -> list[dict]:
        if not self.zapi:
            return []
        try:
            macros = self.zapi.usermacro.get(
                output="extend",
                globalmacro=True,
                sortfield="macro",
            )
            MACRO_TYPES = {0: "Text", 1: "Secret text", 2: "Vault secret"}
            return [
                {
                    "globalmacroid": m["globalmacroid"],
                    "macro": m["macro"],
                    # Only a real secret is hidden. A vault macro's "value" is the vault path, not a
                    # secret, so it stays visible.
                    "value": HIDDEN_VALUE_MASK
                    if int(m.get("type", 0)) == 1
                    else m.get("value", ""),
                    "type": int(m.get("type", 0)),
                    "type_label": MACRO_TYPES.get(int(m.get("type", 0)), "Text"),
                    "description": m.get("description", ""),
                }
                for m in macros
            ]
        except Exception as e:
            logger.exception("list_global_macros failed")
            raise RuntimeError(str(e)) from e

    _ZABBIX_NOT_CONNECTED = "Zabbix not connected"

    def create_global_macro(
        self, macro: str, value: str, description: str = "", macro_type: int = 0
    ) -> str:
        if not self.zapi:
            raise RuntimeError(self._ZABBIX_NOT_CONNECTED)
        if not macro.startswith("{$"):
            macro = "{$" + macro.strip("{$}") + "}"
        try:
            result = self.zapi.usermacro.createglobal(
                macro=macro, value=value, description=description, type=macro_type
            )
            return result["globalmacroids"][0]
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def update_global_macro(
        self, globalmacroid: str, value: str | None, description: str = ""
    ) -> bool:
        """Change a macro. `value=None` leaves the value alone — the only way to edit a secret
        macro's description without knowing (or overwriting) the secret."""
        if not self.zapi:
            raise RuntimeError(self._ZABBIX_NOT_CONNECTED)
        params: dict = {"globalmacroid": globalmacroid, "description": description}
        if value is not None:
            params["value"] = value
        try:
            self.zapi.usermacro.updateglobal(**params)
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e

    def delete_global_macro(self, globalmacroid: str) -> bool:
        if not self.zapi:
            raise RuntimeError(self._ZABBIX_NOT_CONNECTED)
        try:
            self.zapi.usermacro.deleteglobal([globalmacroid])
            return True
        except Exception as e:
            raise RuntimeError(str(e)) from e
