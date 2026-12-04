"""Pydantic request models for user endpoints."""

from pydantic import BaseModel, Field


class UserRequest(BaseModel):
    username: str
    password: str
    email: str | None = ""
    roles: list[str] = Field(default_factory=lambda: ["member"])
    # Write restrictions independent of roles: 'hostgroups', 'items', 'triggers'.
    restrictions: list[str] = Field(default_factory=list)
    team_id: int | None = None
    # Zabbix host group names to notify about; empty = unrestricted (every group the
    # user's team can see). See user_notification_groups in Database.py.
    notification_groups: list[str] = Field(default_factory=list)


class PasswordChangeRequest(BaseModel):
    new_password: str


class UserUpdateRequest(BaseModel):
    roles: list[str]
    restrictions: list[str] = Field(default_factory=list)
    team_id: int | None = None
    # None (not sent) leaves the saved scope as it is; [] clears it.
    notification_groups: list[str] | None = None
