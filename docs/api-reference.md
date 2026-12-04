# API Reference

All paths require a `Bearer` JWT unless noted. "Operator+" = root / team_lead / operator; "Team Lead+" = root / team_lead; "Root" = root only. These describe the built-in roles; each protected route checks a permission, so a custom role holding it is allowed too.

## Auth

| Method | Path            | Auth | Description |
| ------ | --------------- | ---- | ----------- |
| POST   | `/auth/login`   | No   | Login — returns a JWT |
| GET    | `/auth/me`      | Yes  | Decoded current user, with current permissions |
| GET    | `/auth/ldap-status` | No | Whether LDAP sign-in is offered on the login page |

## Status & sync

| Method | Path                      | Auth | Description |
| ------ | ------------------------- | ---- | ----------- |
| GET    | `/health`                 | No   | API + Zabbix connectivity check |
| POST   | `/sync`                   | Root | Trigger a full bidirectional Zabbix sync now |
| GET    | `/sync/debug/{team_name}` | Root | Inspect Zabbix groups/permissions for a team |
| GET    | `/events`                 | Yes  | Server-Sent Events stream for real-time sync |

## Hosts

| Method | Path                     | Auth       | Description |
| ------ | ------------------------ | ---------- | ----------- |
| GET    | `/hosts`                 | Yes        | List hosts (filtered by team for non-root/auditor) |
| GET    | `/hosts/download`        | Yes        | Export host inventory to `.xlsx` |
| GET    | `/templates`             | Yes        | List available Zabbix templates |
| POST   | `/hosts`                 | Operator+  | Create a single host |
| POST   | `/hosts/bulk`            | Operator+  | Bulk create from CSV / XLSX upload |
| PUT    | `/hosts/{hostname}`      | Team Lead+ | Update display name, IP, proxy, or status |
| PUT    | `/hosts/{hostname}/tags` | Operator+  | Update custom tags on a host |
| DELETE | `/hosts/{hostname}`      | Operator+  | Delete a host |
| GET    | `/hosts/{hostname}/templates` | Yes | Templates linked to a host |
| POST   | `/hosts/{hostname}/templates` | Operator+ | Link a template to a host |
| DELETE | `/hosts/{hostname}/templates/{templateid}` | Operator+ | Unlink a template |

## Items & Triggers

| Method | Path                     | Auth      | Description |
| ------ | ------------------------ | --------- | ----------- |
| GET    | `/items`                 | Yes       | List all items across all hosts (`?search=`) |
| GET    | `/items/keys`            | Yes       | List agent item keys from templates linked to a host (`?hostname=`, team-restricted) |
| GET    | `/items/{hostname}`      | Yes       | List items for a host |
| POST   | `/items`                 | Operator+ | Add a Zabbix agent item to a host |
| POST   | `/items/bulk`            | Operator+ | Add the same item to multiple hosts |
| PUT    | `/items/{itemid}`        | Operator+ | Update an item (name, delay, status, key) |
| DELETE | `/items/{itemid}`        | Operator+ | Delete an item |
| GET    | `/triggers`              | Yes       | List all triggers across all hosts (`?search=&hostname=`) |
| GET    | `/triggers/{hostname}`   | Yes       | List triggers for a host |
| POST   | `/triggers`              | Operator+ | Add a trigger to an item |
| POST   | `/triggers/bulk`         | Operator+ | Add the same trigger to multiple hosts |
| PUT    | `/triggers/{triggerid}`  | Operator+ | Update name, severity, status, or expression |
| DELETE | `/triggers/{triggerid}`  | Operator+ | Delete a trigger |
| GET    | `/templates/{templateid}/items` | Yes | Items of a template |
| POST   | `/templates/{templateid}/items` | Operator+ | Add a template item |
| PUT    | `/templates/{templateid}/items/{itemid}` | Operator+ | Update a template item |
| DELETE | `/templates/{templateid}/items/{itemid}` | Operator+ | Delete a template item |

`POST /items` and its specialized siblings each add a different Zabbix item type — `/items/http`, `/items/service`, `/items/filewatch`, `/items/script`, `/items/db/odbc`, `/items/db/agent2`, `/items/snmp`, `/items/snmptrap`, `/items/internal`, `/items/trapper`, `/items/external`, `/items/ipmi`, `/items/ssh`, `/items/telnet`, `/items/jmx`, `/items/calculated`, `/items/dependent`, `/items/zabbix-script`, `/items/browser` — all `POST`, all Operator+, each with its own request body shape (see `api/schemas/items.py` for the per-type Pydantic models). Every one of these (plus `/items/process` and `/items/winsvc`, but not `/items/filewatch`, which has its own trigger model) accepts an optional `create_trigger` flag that auto-creates a trigger for the new item; see [Hosts, Items & Triggers](features/hosts-items-triggers.md).

## Metrics

| Method | Path                          | Auth | Description |
| ------ | ----------------------------- | ---- | ----------- |
| GET    | `/metrics/problems`           | Yes  | Active Zabbix problems |
| POST   | `/metrics/problems/{eventid}/acknowledge` | Yes | Acknowledge a Zabbix problem |
| POST   | `/metrics/problems/{eventid}/unacknowledge` | Team Lead+ | Unacknowledge a Zabbix problem, reopening it |
| POST   | `/metrics/problems/{eventid}/note` | Yes | Add a note to a problem without acknowledging it |
| DELETE | `/metrics/problems/{eventid}/note/{note_id}` | Yes | Delete a note: your own, or anyone's with `problems.unacknowledge` (Team Lead+ by default) |
| GET    | `/metrics/acknowledgements`   | Yes  | Acknowledgement audit log |
| GET    | `/metrics/problems/history`   | Yes  | Historical problems in a time window |
| GET    | `/metrics/history/{itemid}`   | Yes  | Item history time-series (`?minutes=`) plus `thresholds` (alert levels of simple triggers on the item) |

## Dashboard

| Method | Path                                   | Auth | Description |
| ------ | -------------------------------------- | ---- | ----------- |
| GET    | `/dashboard/graphs`                    | Yes  | List Zabbix graphs (`?hostid=`) |
| GET    | `/dashboard/graphs/{graphid}/image`    | Yes  | Proxy native Zabbix graph PNG |
| GET    | `/dashboard/graphs/{graphid}/data`     | Yes  | Chart.js series for a graph; each series carries `thresholds` (alert levels of simple triggers on its item) |
| GET    | `/dashboard/hosts/metrics`             | Yes  | Last metric values for all hosts |
| GET    | `/dashboard/hosts/cpu-trend`           | Yes  | Recent CPU history per host for sparklines (`hours` 1–24, default 1; team-scoped) |
| GET    | `/dashboard/items/recent`              | Yes  | Recently created items |
| GET    | `/dashboard/layout`                    | Yes  | Saved widget layout (`?scope=user\|team`) |
| PUT    | `/dashboard/layout`                    | Yes  | Save widget layout |
| GET    | `/dashboard/pages`                     | Yes  | List named dashboard pages |
| POST   | `/dashboard/pages`                     | Yes  | Create a page |
| PUT    | `/dashboard/pages/{page_key}`          | Yes  | Update a page |
| DELETE | `/dashboard/pages/{page_key}`          | Yes  | Delete a page |

## Teams

| Method | Path                                | Auth       | Description |
| ------ | ----------------------------------- | ---------- | ----------- |
| GET    | `/teams/overview`                   | Yes        | Teams with members and assigned hosts |
| GET    | `/teams/mine`                       | Yes        | The teams used for group ordering (root/auditor: all) |
| GET    | `/teams`                            | Yes        | List teams (root/auditor: all; others: only their own) |
| POST   | `/teams`                            | Root       | Create a team |
| DELETE | `/teams/{team_id}`                  | Root       | Delete a team; also deletes the same-named Zabbix user group and host group. Response has `warnings` for any part Zabbix refused |
| POST   | `/teams/{team_id}/hosts`            | Team Lead+ | Assign a host to a team |
| DELETE | `/teams/{team_id}/hosts/{hostname}` | Team Lead+ | Remove a host from a team |
| PUT    | `/teams/{team_id}/display-order`    | Team Lead+ | Set a team's rank in team-scoped group pickers (lower shows first); non-root only for teams they belong to |
| GET/PUT | `/teams/{team_id}/roles`           | Team Lead+ | Read / set the extra roles every member gets (own team only for non-root; a non-root caller can't add or remove a role above their own) |
| POST/DELETE | `/teams/{team_id}/members[/{user_id}]` | Team Lead+ | Add / remove a member (own team only; non-root can't touch root/auditor accounts) |
| GET    | `/teams/{team_id}/groups`           | Team Lead+ | List Zabbix host groups explicitly linked to a team |
| POST   | `/teams/{team_id}/groups`           | Team Lead+ | Link a Zabbix host group to a team |
| DELETE | `/teams/{team_id}/groups/{group_name}` | Team Lead+ | Unlink a Zabbix host group from a team |

## Users

| Method | Path                       | Auth       | Description |
| ------ | -------------------------- | ---------- | ----------- |
| GET    | `/users`                   | Team Lead+ | List users (root sees all; team lead sees their team) |
| POST   | `/users`                   | Team Lead+ | Create a new user |
| GET    | `/users/me/notification-groups` | Yes   | Your own notification host-group scope (empty = unrestricted) |
| PUT    | `/users/{user_id}`         | Team Lead+ | Update roles, restrictions, notification scope and/or team (non-root: own team only, no higher-privileged targets, can't change the team; the last root can't be demoted) |
| PUT    | `/users/{user_id}/password`| Team Lead+ | Change a user's password (non-root: not for root/auditor accounts) |
| DELETE | `/users/{user_id}`         | Team Lead+ | Delete a user (not yourself, not the last root, non-root: not a root/auditor) |

## Portal roles

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| GET    | `/portal-roles` | Yes | Built-in and custom roles with their permissions |
| POST   | `/portal-roles` | `roles.manage` | Create a custom role (only permissions you hold) |
| PUT    | `/portal-roles/{key}` | `roles.manage` | Edit a role you created (root: any custom role) |
| DELETE | `/portal-roles/{key}` | `roles.manage` | Delete a role; 409 while a user or team has it |
| POST   | `/portal-roles/{key}/members` | `users.manage` | Give the role to users |
| DELETE | `/portal-roles/{key}/members/{user_id}` | `users.manage` | Take the role from a user |

## Alerts (per-user threshold rules)

| Method | Path                            | Auth | Description |
| ------ | ------------------------------- | ---- | ----------- |
| GET    | `/alerts/rules`                 | Yes  | List the current user's alert rules (each with `current_value` and `last_fired`) |
| POST   | `/alerts/rules`                 | Yes  | Create an alert rule (threshold condition) |
| PUT    | `/alerts/rules/{rule_id}`       | Yes  | Update an alert rule |
| DELETE | `/alerts/rules/{rule_id}`       | Yes  | Delete an alert rule |
| PATCH  | `/alerts/rules/{rule_id}/toggle`| Yes  | Enable/disable an alert rule |
| GET    | `/alerts/events`                | Yes  | Recent alert events for the current user |
| GET    | `/alerts/notification-history`  | Yes  | The current user's notification-bell history |
| POST   | `/alerts/notification-history`  | Yes  | Add to that history |

## Data Collection (`/dc/*`)

Template groups, host groups, templates, maintenance windows, event correlation, and discovery rules — each follows the same `GET` (list, any role) / `POST` (create, Team Lead+) / `DELETE` (Team Lead+) shape, plus `PUT` to rename groups and a `GET .../{groupid}/members` to list contents:

| Resource | List | Create | Rename | Delete | Members |
| -------- | ---- | ------ | ------ | ------ | ------- |
| Template groups | `GET /dc/template-groups` | `POST /dc/template-groups` | `PUT /dc/template-groups/{groupid}` | `DELETE /dc/template-groups/{groupid}` | `GET /dc/template-groups/{groupid}/members` |
| Host groups | `GET /dc/host-groups` | `POST /dc/host-groups` | `PUT /dc/host-groups/{groupid}` | `DELETE /dc/host-groups/{groupid}` | `GET /dc/host-groups/{groupid}/members` |
| Templates (list has `host_count`, detail has `hosts`) | `GET /dc/templates` | `POST /dc/templates` | — | `DELETE /dc/templates/{templateid}` | — |
| Maintenance windows (list includes `recurring`; create takes an optional `schedule`: daily/weekly/monthly) | `GET /dc/maintenances` | `POST /dc/maintenances` | — | `DELETE /dc/maintenances/{maintenanceid}` | — |
| Event correlations | `GET /dc/correlations` | `POST /dc/correlations` | — | `DELETE /dc/correlations/{correlationid}` | — |
| Discovery rules | `GET /dc/discovery-rules` | `POST /dc/discovery-rules` | — | `DELETE /dc/discovery-rules/{druleid}` | — |

Also:

| Method | Path | Auth | Description |
| ------ | ---- | ---- | ----------- |
| PUT | `/dc/host-groups/{groupid}/members` | `hostgroups.write` | Set a host group's members |
| PUT | `/dc/template-groups/{groupid}/members` | `templates.manage` | Set a template group's members |
| GET | `/dc/templates/{templateid}` | Yes | Template detail, including the hosts using it |
| PUT | `/dc/templates/{templateid}` | `templates.manage` | Update a template |

All `GET`s require any authenticated user; all `POST`/`PUT`/`DELETE`s require Team Lead+.

`GET /dc/host-groups` accepts an optional `?scope=mine`, used by the Problems and Hosts "Filter by group" pickers to restrict (and order) the result to the caller's own team-owned group(s) instead of every host group platform-wide; see `PUT /teams/{team_id}/display-order`. Omitted for admin pages (Data Collection, Maintenance, User Groups) that manage every group.

## Reports (read-only)

| Method | Path                     | Auth | Description |
| ------ | ------------------------ | ---- | ----------- |
| GET    | `/reports/top-triggers`  | Yes  | Triggers ranked by problem events in the window; each row has `problem_count` and `last_fired` (`?limit=&severity_min=&hours=`) |
| GET    | `/reports/audit-log`     | Team Lead+ | Zabbix's own audit log (`?limit=&time_from=&userid=`) — always attributes writes to the shared `ZABBIX_USER` service account, never the real portal user (see `/reports/portal-actions`) |
| GET    | `/reports/portal-actions` | Team Lead+ | Portal-side write-action log, correctly attributed to the real logged-in user (`?limit=&hours=`) |
| GET    | `/reports/action-log`    | Yes  | Raw Zabbix alert rows (`?limit=&time_from=`); the portal's Notifications tab now covers this, the route is kept for API users |
| GET    | `/reports/availability`  | Yes  | Per-host-group availability (`?hours=&groupid=`, or an explicit `?time_from=&time_to=` epoch-second range up to 6 months — the two are mutually exclusive; `time_from`/`time_to` must be provided together) |
| GET    | `/reports/notifications` | Yes  | Notification history (`?hours=&limit=`); rows carry `alerttype`, `retries`, `eventid`. `message` and `include_commands=true` (remote commands) are Team Lead+ only |

## Actions, Media Types & Scripts

| Method | Path                           | Auth      | Description |
| ------ | ------------------------------ | --------- | ----------- |
| GET    | `/actions`                     | Yes       | List actions (`?eventsource=` — trigger/discovery/autoregistration/internal/service), each with a structured `detail` |
| POST   | `/actions`                     | Team Lead+| Create an action; with `conditions`/`steps`/`recovery_message` it is created fully configured (trigger actions) |
| PUT    | `/actions/{actionid}`          | Team Lead+| Re-save a trigger action from the builder form (refused if the action has parts the builder can't represent) |
| PUT    | `/actions/{actionid}/toggle`   | Team Lead+| Enable/disable an action |
| DELETE | `/actions/{actionid}`          | Team Lead+| Delete an action |
| GET    | `/media-types`                 | Yes       | List media types |
| POST   | `/media-types`                 | Team Lead+| Create a media type |
| PUT    | `/media-types/{mediatypeid}/toggle` | Team Lead+ | Enable/disable a media type |
| DELETE | `/media-types/{mediatypeid}`   | Team Lead+| Delete a media type |
| PUT    | `/media-types/{mediatypeid}`   | Team Lead+| Update a media type |
| GET    | `/scripts`                     | Yes       | List scripts |
| POST   | `/scripts`                     | Team Lead+| Create a script |
| DELETE | `/scripts/{scriptid}`          | Team Lead+| Delete a script |

## Services, SLA & Health Monitors

These routes exist, but the portal UI has no Business Services or SLA page any more; only the health-monitor list is used (by alert rules).

| Method | Path                          | Auth       | Description |
| ------ | ------------------------------ | ---------- | ----------- |
| GET    | `/services`                    | Yes        | List business services with parents, children and `problem_tags` (`?parentid=`) |
| POST   | `/services`                    | Team Lead+ | Create a service (optional `parent_ids`, `problem_tags`) |
| PUT    | `/services/{serviceid}`        | Team Lead+ | Update a service (omitted `parent_ids`/`problem_tags` are left alone; `[]` clears them) |
| GET    | `/services/{serviceid}/sla`    | Yes        | Current-period availability of the service for each enabled SLA that covers it |
| DELETE | `/services/{serviceid}`        | Team Lead+ | Delete a service |
| GET    | `/sla`                         | Yes        | List SLAs |
| POST   | `/sla`                         | Team Lead+ | Create an SLA |
| DELETE | `/sla/{slaid}`                 | Team Lead+ | Delete an SLA |
| GET    | `/sla/{slaid}/report`          | Yes        | SLA report (`?periods=`, 1–12) |
| GET    | `/health-monitors`             | Yes        | List health-monitor items (`?hostid=`) |
| POST   | `/health-monitors`             | Operator+  | Add a URL/host health-monitor item |
| DELETE | `/health-monitors/{itemid}`    | Operator+  | Delete a health-monitor item |

## Administration

Zabbix server administration — reads and writes of proxies, proxy groups and macros need the `zabbix.infrastructure` permission (Team Lead and root by default; a Member can no longer read macro values or the proxy list). `/api-tokens` and the housekeeping/auth-settings writes are **Root only**. The item-queue route (`GET /admin/queue`) still exists but has no page: Zabbix 7 removed the queue API.

| Method | Path                          | Auth       | Description |
| ------ | ------------------------------ | ---------- | ----------- |
| GET    | `/user-groups`                 | Team Lead+ | List Zabbix user groups; each has `managed_by` (`team` or `sync`) when the portal keeps it in step |
| POST   | `/user-groups`                 | Team Lead+ | Create a user group (non-root: host-group rights and tag filters only on their own team's host groups, else 403) |
| GET    | `/user-groups/{usrgrpid}`      | Team Lead+ | One group with its members, host/template-group rights and tag filters |
| PUT    | `/user-groups/{usrgrpid}`      | Team Lead+ | Replace a group's settings (members, rights and filters left out are removed). 409 for a team/sync group; non-root: 403 unless every host group involved, before and after, is their own team's |
| DELETE | `/user-groups/{usrgrpid}`      | Team Lead+ | Delete a user group; 409 for a portal team's group or one the user sync uses; non-root: 403 if it reaches other teams' host groups |
| GET    | `/zabbix-users`                 | Team Lead+ | List native Zabbix users (read-only) |
| GET    | `/zabbix-users/media`           | Team Lead+ | Zabbix users with their notification media |
| PUT    | `/zabbix-users/{userid}/media`  | Team Lead+ | Replace a Zabbix user's notification media (email, chat, SMS…) |
| GET    | `/roles`                       | Team Lead+ | List Zabbix user roles |
| POST   | `/roles`                       | Team Lead+ | Create a role |
| PUT    | `/roles/{roleid}`              | Team Lead+ | Rename a role |
| DELETE | `/roles/{roleid}`              | Team Lead+ | Delete a role |
| GET    | `/api-tokens`                  | Root       | List Zabbix API tokens |
| POST   | `/api-tokens`                  | Root       | Create an API token |
| DELETE | `/api-tokens/{tokenid}`        | Root       | Delete an API token |
| GET    | `/proxies`                     | Team Lead+ | List proxies, each with `state` / `state_label` (Zabbix 7 `state`; estimated from last contact on older servers) — cached for 30 s |
| POST   | `/proxies`                     | Team Lead+ | Create a proxy |
| PUT    | `/proxies/{proxyid}`           | Team Lead+ | Update a proxy |
| DELETE | `/proxies/{proxyid}`           | Team Lead+ | Delete a proxy |
| GET    | `/proxy_groups`                | Team Lead+ | List proxy groups (Zabbix 7.x) |
| PUT    | `/proxy_groups/{proxygroupid}` | Team Lead+ | Update a proxy group (name, failover period, minimum online, description) |
| POST   | `/proxy_groups`                | Team Lead+ | Create a proxy group |
| DELETE | `/proxy_groups/{proxygroupid}` | Team Lead+ | Delete a proxy group |
| GET    | `/macros`                      | Team Lead+ | List global macros (secret values are shown as `••••••`; vault paths are shown) |
| POST   | `/macros`                      | Team Lead+ | Create a global macro |
| PUT    | `/macros/{globalmacroid}`      | Team Lead+ | Update a global macro. Omit `value` (or send the masked placeholder) to keep the current value — the only way to edit a secret macro's description |
| DELETE | `/macros/{globalmacroid}`      | Team Lead+ | Delete a global macro |
| GET    | `/admin/queue`                 | Team Lead+ | Item processing queue overview |
| GET    | `/admin/settings`              | Team Lead+ | Read Zabbix server settings (incl. housekeeping) |
| PUT    | `/admin/housekeeping`          | Root       | Update housekeeping settings; storage periods must be a number with an optional unit (`365d`, `24h`, `2y`), else 422 |
| GET    | `/admin/auth`                  | Root       | Read authentication settings |
| PUT    | `/admin/auth`                  | Root       | Update authentication settings |
| POST   | `/admin/auth/ldap/test`        | Root       | Test a Zabbix LDAP connection |
| GET/POST | `/admin/auth/ldap/servers`   | Root       | List / add Zabbix LDAP servers |
| GET/PUT/DELETE | `/admin/auth/ldap/servers/{userdirectoryid}` | Root | Read, update or delete one |
| POST   | `/admin/auth/ldap/servers/{userdirectoryid}/default` | Root | Make it the default |
| GET    | `/admin/auth/portal-ldap`      | Root       | Read Portal LDAP config |
| PUT    | `/admin/auth/portal-ldap`      | Root       | Save Portal LDAP config |
| POST   | `/admin/auth/portal-ldap/test` | Root       | Test a Portal LDAP connection |

## Bulk import file format

CSV or XLSX with columns:

- `hostname` (or `host`) — required
- `ip` (or `ip_address`) — required
- `template` — optional, defaults to `Linux by Zabbix agent`

## Trigger expression format

The syntax depends on the Zabbix version; the portal picks it for you.

```
# Zabbix 6.2 and newer
last(/web-01/system.cpu.load)>5

# Older versions
{web-01:system.cpu.load.last()}>5
```

