# Dashboards & Metrics

## Dashboard

- Native Zabbix graphs, time range from 1 minute up to 6 months.
- Host metrics: one tile per host with CPU, memory and disk bars.
- Saveable per-user or per-team widget layouts, with multiple named pages.

## Metrics — Problems

- Live active-problems table with acknowledgement audit.
- Item-history charts (Item Graphs), time range from 1 minute up to 6 months.
- Historical problem windows (resolved problems within a chosen time range).
- Sort by severity (default), newest, or oldest.
- Acknowledged problems can be auto-hidden after a chosen delay (1 min – 4 h, or never), with a live countdown per row — a portal-side display filter only, nothing is closed in Zabbix. If the same trigger fires again, Zabbix issues a fresh event, so it reappears as a new, unacknowledged problem.

### Acknowledging & notes

- Click a problem row to open its details panel.
- Any authenticated user with host access can **acknowledge** a problem, optionally with a note.
- **Unacknowledging** (reopening) needs the `problems.unacknowledge` permission (Team Lead and root by default) — it clears the acknowledgement and re-enters the alert workflow, including the repeat-ring if it stays unacknowledged.
- **Standalone notes** are independent of acknowledgement — log what you've tried, or comment on a problem someone else already acknowledged, any number of times. A user can delete their own note; deleting someone else's needs `problems.unacknowledge`.
