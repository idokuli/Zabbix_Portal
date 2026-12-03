"""Pydantic request models for action/media-type/script endpoints."""

from typing import Literal

from pydantic import BaseModel


class ActionCondition(BaseModel):
    type: Literal["severity", "hostgroup", "host"]
    operator: int = 0  # 0 equals, 1 not equals, 5 >= and 6 <= (severity only)
    value: str


class ActionStep(BaseModel):
    user_ids: list[str] = []
    group_ids: list[str] = []
    mediatypeid: str = "0"  # "0" = any media type the recipient has


class ActionBuilderFields(BaseModel):
    """The builder form for a trigger action; omit `steps` for the old bare create."""

    conditions: list[ActionCondition] = []
    steps: list[ActionStep] | None = None
    recovery_message: bool = True


class ActionCreateRequest(ActionBuilderFields):
    name: str
    eventsource: int = 0
    esc_period: str = "1h"


class ActionUpdateRequest(ActionBuilderFields):
    name: str
    esc_period: str = "1h"


class MediaTypeCreateRequest(BaseModel):
    name: str
    type: int = 0
    description: str = ""
    smtp_server: str = ""
    smtp_helo: str = ""
    smtp_email: str = ""
    script: str = ""
    webhook_script: str = ""


class MediaTypeUpdateRequest(BaseModel):
    name: str
    type: int = 0
    description: str = ""
    smtp_server: str = ""
    smtp_email: str = ""
    script: str = ""
    webhook_script: str = ""


class ScriptCreateRequest(BaseModel):
    name: str
    command: str
    execute_on: int = 1
    scope: int = 2
    description: str = ""
