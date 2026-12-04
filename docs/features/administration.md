# Administration

Zabbix server administration is available in the portal, in two menu sections.

## Zabbix access

Needs the `zabbix.access` permission.

- **User groups** and **Zabbix roles**: Zabbix's own permission profiles, separate from portal teams and roles.
- **Notification media**: where Zabbix reaches each person.
- **API tokens**: root only by default.
- **Portal login**: LDAP / Active Directory sign-in for this portal, with a connection test. Root only by default.

## Zabbix server

- **Proxies**, **proxy groups** (Zabbix 7.x) and **global macros**: need `zabbix.infrastructure`.
- **Housekeeping**: data retention. If a long-range graph is empty or partial, check the trend retention here.
- **Zabbix auth**: how people sign in to Zabbix itself, including its LDAP servers.

The item queue has no page, because Zabbix 7 removed the API it needed.

## Role gating in Zabbix itself

Each Zabbix UI element in the role dialog needs a minimum Zabbix role type (User, Admin or Super admin), as Zabbix enforces on `role.create` and `role.update`. For example the audit log needs Super admin and the notifications report needs Admin or higher.
