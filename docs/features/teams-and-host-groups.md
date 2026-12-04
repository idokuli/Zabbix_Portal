# Teams & Host Groups

Teams group users and host assignments together. A user can belong to multiple teams simultaneously and sees the union of all their teams' hosts.

## Who can change a team

Only root can create or delete a team. Someone with `teams.manage` (Team Lead by default) can change their own team's members, hosts, linked groups and extra roles.

**Extra roles apply everywhere.** A role given to a team is added to each member's roles in every team they belong to, not only that one. It takes effect at their next sign-in.

## Auto-created host groups

Every portal team automatically gets a same-named Zabbix host group, kept in sync: creating a team creates (or reuses) the group, and assigning/removing a host from a team adds/removes it from that group too (alongside a parallel `team:<name>` Zabbix host tag used for filtering).

## Linked host groups

A team's group set isn't limited to its one auto-created group. Anyone who can manage the team (`teams.manage`) can link any pre-existing Zabbix host group to a team — e.g. one created directly in Zabbix, or a shared functional group like "Linux servers":

1. Click **Assign Group** on the team's card.
2. Tick one or more groups (search to narrow), click **Assign** — the same interaction as assigning a host to a team.
3. The card's **Linked Host Groups** chip list shows what's linked; click the **×** on a chip to unlink.

The same group can be linked to multiple teams, and members then see every linked group in "Filter by group" pickers alongside the team's own auto-created group.

## Group order

For a user in two or more teams, **Group Order** lets you reorder the teams with up/down arrows to control which team's group(s) show first in the "Filter by group" dropdown. This only affects ordering *between* different teams — the groups within one team (its own name plus links) are grouped together right after the team's name.

## Filtering

The "Filter by group" pickers on Problems and Hosts are scoped to the caller's own team-owned host group(s) rather than every group platform-wide. Root and auditor see every group (unrestricted).
