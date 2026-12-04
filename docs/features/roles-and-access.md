# Roles & Access Control

## Roles

| Role | Description |
|---|---|
| `root` | Full platform access: every permission |
| `team_lead` | Runs their own team: users, hosts, assignments, passwords, most configuration |
| `operator` | Creates and deletes hosts, edits host tags, items, triggers and health monitors |
| `member` | Read-only access to the team's hosts |
| `auditor` | Read-only visibility across teams (only root can grant it) |

A user can hold several roles. Choosing a higher built-in role in the UI also selects the lower ones. Nobody can grant more than they hold themselves.

## Permissions and custom roles

Every protected action maps to a permission key (`hosts.create`, `items.write`, `users.manage`, `scope.all_teams`, ...). The catalog is in `apps/backend/permissions.py` and is shown on **Users → Roles & permissions**. Only root can create or delete teams. The built-in roles are fixed sets of permissions. Anyone with `roles.manage` (root and team lead by default) can create custom roles from permissions they hold, and give them to users or whole teams. Most reading needs no permission; the exceptions are the audit logs and the Zabbix access and server pages.

## Restrictions

Independent of roles, a user can also carry one or more **write restrictions**, set in the same Create/Edit User form:

| Restriction | Section | Removes |
|---|---|---|
| `hostgroups` | Data Collection | Create/rename/delete host groups and editing their membership |
| `items` | Monitoring | Create/edit/delete items on any host |
| `triggers` | Monitoring | Create/edit/delete triggers on any host |

Restrictions remove write access even if the user's role would otherwise grant it — e.g. a `team_lead` with the `hostgroups` restriction can still manage users and hosts, but not host groups. Read access is unaffected, and `root` always bypasses restrictions.

## Notification scope

Anyone who can manage users can also restrict which Zabbix host group(s) a user (including themselves) gets *notified* about — see [Alerts & Notifications](alerts-and-notifications.md).

## Authentication

Two methods:

- **Local** — username/password in PostgreSQL with bcrypt hashing. Root always uses local auth.
- **Portal LDAP** — sign in with LDAP/Active Directory credentials. Accounts are created automatically on first login (JIT provisioning) with the `operator` role. Configured in **Zabbix access → Portal login**.

Users synced from Zabbix are tagged `source='zabbix'`, distinguishable from local (`source='local'`) and LDAP JIT-provisioned (`source='ldap'`) accounts. The sync never deletes local or LDAP users.

Portal usernames are **case-insensitive at login** — the lookup matches on `LOWER(username)`, so `IdOkUlI`, `idokuli`, and `IDOKULI` all resolve to the same account, matching LDAP/AD behavior. Accounts the portal creates are stored lowercase to prevent one directory user from accumulating duplicate accounts; accounts from other sources keep their original casing.
