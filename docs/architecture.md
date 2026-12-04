# Architecture

## Backend

```mermaid
flowchart LR
    ZabbixBase --> HostManager
    ZabbixBase --> ItemManager
    ZabbixBase --> MetricsManager
    ZabbixBase --> DashboardManager
    ZabbixBase --> AlertManager
    ZabbixBase --> ZabbixSync
    ZabbixBase --> DataCollectionManager
    ZabbixBase --> ReportManager
    ZabbixBase --> ActionsManager
    ZabbixBase --> ZabbixAdminManager
    ZabbixBase --> ServicesManager
    Database.py --> main["Zabbix_Main.py"]
    Auth.py --> main
    User_Management.py --> main
    HostManager --> main
    ItemManager --> main
    MetricsManager --> main
    DashboardManager --> main
    AlertManager --> main
    ZabbixSync --> main
    DataCollectionManager --> main
    ReportManager --> main
    ActionsManager --> main
    ZabbixAdminManager --> main
    ServicesManager --> main
```

- **`ZabbixBase`** loads `apps/backend/.env` and creates a `zabbix_utils.ZabbixAPI` session. All managers inherit from it; `self.zapi` is `None` when Zabbix is unreachable.
- **`HostManager`** — host CRUD and Excel export.
- **`ItemManager`** — item and trigger creation across ~20 item types. Trigger expression syntax is chosen from the detected Zabbix version. Every item type (except template items and the legacy process/service/file-watch panels) supports an optional `create_trigger` flag that auto-creates a threshold, pattern-match, or "no data" trigger depending on the item's value type.
- **`MetricsManager`** — active problems (with acknowledgement audit), item history, historical problem windows. Acknowledging is open to any authenticated user with host access; unacknowledging (reopening a problem) needs `problems.unacknowledge`. Standalone notes on a problem are independent of acknowledgement — any user can add one and delete their own; deleting others' needs `problems.unacknowledge`.
- **`DashboardManager`** — native Zabbix graphs, graph image proxying, Chart.js series, per-host last-value aggregation.
- **`AlertManager`** — user-defined threshold alert rules, evaluated on a background thread (`ALERT_CHECK_INTERVAL`, default 15s).
- **`ZabbixSync`** — bidirectional user/group/host-group sync between the portal DB and Zabbix, via `LISTEN/NOTIFY` and a periodic background sync. Every portal team gets a same-named Zabbix host group, kept in sync automatically.
- **`DataCollectionManager`** — template groups, host groups, templates, maintenance windows, event correlation, discovery rules.
- **`ReportManager`** — read-only: top triggers, Zabbix's own audit log, action log, notification history, per-host-group availability. Zabbix's audit log always attributes writes to one shared service account — the separate portal-side `Audit_Log.py` (surfaced as "Portal Actions") is what actually attributes changes to the logged-in user.
- **`ActionsManager`** — trigger/service/discovery/autoregistration/internal actions, media types, scripts.
- **`ZabbixAdminManager`** — Zabbix server administration: user groups, roles, API tokens, proxies, proxy groups, global macros, authentication settings, the item queue, housekeeping.
- **`ServicesManager`** — business services, SLAs with SLA reports, "health monitor" checks. The portal has no page for these; alert rules only list the health monitors.
- **`Database.py`** — owns a `psycopg2` connection pool, creates the schema, and runs idempotent migrations on every startup. Key tables: `teams`, `team_users`, `user_team_memberships` (multi-team membership), `host_assignments`, `team_host_groups` (extra Zabbix groups linked to a team), `user_notification_groups` (per-user notification scope), `dashboard_layouts` / `dashboard_pages`, `portal_roles`, `portal_settings`, `portal_audit_log`, `notification_history`, `alert_rules` / `alert_events`, `problem_acknowledgements`, `problem_notes`.
- **`Auth.py`** — password hashing (bcrypt), JWT creation/validation, and permission-based route dependencies, plus restriction-aware wrappers. The permission catalog and role resolution are in `permissions.py`.
- **`Audit_Log.py`**: the portal-side log of every change, written by request middleware.
- **`Observability.py`**: optional logs and traces to Data Prepper / OpenSearch.
- **`User_Management.py`** — all SQL for users, teams, host assignments, dashboard layouts, notification scope.
- **`Zabbix_Main.py`** — instantiates all managers and runs startup work (schema init, sync bootstrap, alert-checker thread) inside a FastAPI lifespan context manager. All route handlers live under `api/routes/`.

FastAPI runs on port **6769**, with 4 workers in the container image. Background threads (alert checker, sync) acquire a cross-worker file lock so they run in exactly one worker. A Server-Sent Events stream at `/events` pushes sync notifications to connected clients.

## Frontend

- All API calls go through a thin client in `src/app/api.ts`, prefixed with `/api` and proxied by a Next.js catch-all route handler to `BACKEND_URL`. The client holds the JWT in `localStorage`.
- Routing is the Next.js App Router (`src/app/`), with thin page files re-exporting view components from `src/views/`. Tabbed sections use one path per tab (for example `/reports/top-triggers`); old `?tab=` links redirect.
- Navigation is an icon rail plus a section panel, collapsible, with a drawer on narrow screens. Menu entries are hidden when the user lacks the permission; the API checks every request itself.
- UI components are Tailwind CSS with a shadcn-style set under `src/components/ui/`; a few parts, such as the command palette, are still MUI.
- No global state manager — components call the API client directly.
- All dates/times render through a shared `datetime.ts` module (`DD/MM/YYYY`, 24-hour `HH:MM:SS`) rather than locale-dependent `toLocaleString`.
- Per-browser preferences (theme, sound settings, desktop-notification toggles, Problems tab sort/hide preferences) live in `localStorage`, not the database — they're per-device by design. Org-wide settings instead live in a `portal_settings` table with a route in front of it.
- Desktop notifications and the alert repeat-ring are driven by `useAlertPolling.ts`, which polls problems and alert-rule events and re-rings anything still unacknowledged and not snoozed.
- i18n is wired via `react-i18next` (English + Hebrew stubs); the language switcher exists in code but is currently hidden.

## Data model highlights

- **Roles** are a PostgreSQL `TEXT[]` on `team_users.roles`: built-in role names and custom role keys (custom roles are stored in `portal_roles`). A user can hold several.
- **Restrictions** (`team_users.restrictions`) are a separate write-access denylist (Host Groups / Items / Triggers), independent of role, so they never leak into the many places that render `roles` as chips.
- **Notification scope** (`user_notification_groups`) narrows which host groups actually trigger toasts/sound/desktop notifications and the header badge for a given user — it does not affect the Problems tab, which always shows full team visibility.
- **Team↔host-group relationship**: every team auto-gets a same-named Zabbix host group; `team_host_groups` additionally lets a team manager link pre-existing groups to a team, and `display_order` controls which team's groups show first for a user in multiple teams.
