# Dashboards & Metrics

## Dashboard

- Native Zabbix graphs, time range from 1 minute up to 6 months.
- Host metrics: one tile per host with CPU, memory and disk bars.
- Saveable per-user or per-team widget layouts, with multiple named pages.

## Monitoring

- **Problems:** live active-problems table with acknowledgement audit.
- **Latest data:** the last value of every item on a host.
- **Item graphs:** item-history charts, 1 minute up to 6 months. Not in the menu; open `/monitoring/item-graphs`.
- **Problem history:** resolved problems in a chosen time range. Not in the menu; open `/monitoring/problem-history`.

## Problems

- Sort by severity (default), newest, or oldest.
- Acknowledged problems can be auto-hidden after a chosen delay (1 min – 4 h, or never), with a live countdown per row — a portal-side display filter only, nothing is closed in Zabbix. If the same trigger fires again, Zabbix issues a fresh event, so it reappears as a new, unacknowledged problem.

### Acknowledging & notes

- Click a problem row to open its details panel.
- Any authenticated user with host access can **acknowledge** a problem, optionally with a note.
- **Unacknowledging** (reopening) needs the `problems.unacknowledge` permission (Team Lead and root by default) — it clears the acknowledgement and re-enters the alert workflow, including the repeat-ring if it stays unacknowledged.
- **Standalone notes** are independent of acknowledgement — log what you've tried, or comment on a problem someone else already acknowledged, any number of times. A user can delete their own note; deleting someone else's needs `problems.unacknowledge`.
