# Hosts, Items & Triggers

## Hosts

- List, create, and delete Zabbix hosts; tag hosts to teams.
- Bulk-create from `.csv` / `.xlsx` (columns: `hostname`/`host`, `ip`/`ip_address`, optional `template` — defaults to `Linux by Zabbix agent`).
- Export the full inventory to `.xlsx`.

## Items

~20 monitoring item types are supported: agent, HTTP, SNMP, SNMP trap, internal, trapper, external, IPMI, SSH, telnet, JMX, calculated, dependent, Zabbix script, browser, ODBC/Agent2 DB monitors, file watch, and service check.

### Auto-create trigger

Nearly every item type (all except template items, and the legacy Process / Windows Service / File Watch panels, which predate this and have their own bespoke trigger types) supports an optional **Auto-create trigger** toggle:

- **Numeric items** (Float, Integer) get a real threshold trigger (operator + value) when a threshold is given.
- **String/log/text items** get a pattern-match trigger (`like`/`notlike`/`regexp`/`notregexp`) when a pattern is given.
- Leaving both blank falls back to a **"stopped reporting" (no data)** trigger — useful for items with nothing meaningful to threshold against but that still benefit from "stopped reporting" alerting.

Trigger-creation failures are logged but never block the item itself from being reported as created.

## Triggers

Manage triggers directly, independent of item creation. Trigger expressions use `last(/hostname/item_key) operator threshold` on Zabbix ≥6.2, or the classic `{hostname:item_key.last()} operator threshold` syntax below that.
