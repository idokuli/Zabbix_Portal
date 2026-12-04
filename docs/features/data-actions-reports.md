# Data Collection, Actions & Reports

## Data Collection

Manage template groups, host groups, templates, maintenance windows (one-off or repeating), event correlation rules, and discovery rules. All list operations are open to any authenticated user; changes need the matching permission (Team Lead and root by default).

## Health monitors

Simple URL or host checks that alert rules can target. They are created through the API (`POST /health-monitors`); the portal has no page for creating them, and no Business Services or SLA page.

## Actions, Media Types & Scripts

Under **Alerts → Zabbix actions**: trigger, service, discovery, autoregistration and internal actions, media types, scripts, and notification history. Any user can read them; changes need `actions.manage` or `media.manage`.

## Reports (read-only)

Every report can be exported to CSV.

| Report | Notes |
|---|---|
| Availability | Per host group, preset windows up to 30 days or a custom range up to 6 months |
| Top triggers | By problem count, with severity and time filters |
| Notifications | What Zabbix sent, with delivery status; message text needs `reports.audit`. Replaces the old Action Log page |
| Audit log | Zabbix's own log, needs `reports.audit`. Every write shows the shared Zabbix service account |
| Portal actions | Needs `reports.audit`. The accurate per-user log of changes |

### Why "Portal Actions" exists

Every write to Zabbix goes through one shared service account (`ZABBIX_USER`), so Zabbix's own audit log can never attribute a change to the real logged-in portal user. A separate portal-side audit table is populated by request middleware for every mutating request, decoding the request's own JWT — this is the only accurate record of who did what in the portal, retained 90 days.
