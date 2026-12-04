# Alerts & Notifications

## Custom alert rules

Any user can define their own threshold-based alert rules (severity + condition), evaluated on a background thread every `ALERT_CHECK_INTERVAL` seconds (default 15, minimum 5). Rule events are personal to the user who created them. Alert rules notify in the browser only; email, chat and scripts come from Zabbix actions.

## Desktop notifications & sound

Toast notifications, an audible alert, and a notification center in the top bar fire when new problems appear. A master **Notifications** switch turns all of them off. Two further toggles control the extras:

- **Desktop notifications** — master on/off; greys out once the browser permission is explicitly denied (no re-prompting after a block).
- **Keep notifications on screen** — on by default; pins the toast until dismissed instead of letting it auto-fade (Chromium/Windows only; Safari ignores it).

Both require a secure context (`https://` or `localhost`).

## Repeat-ring & snooze

An unacknowledged problem's alert sound repeats until it is acknowledged or snoozed, by default every 5 minutes. **Notification settings** changes how often, and how many times. Snooze (5, 15 or 30 minutes, or 1 hour) is on the popup card and silences that one problem without acknowledging it. Problems already active when the tab loads get no initial popup; the repeat-ring brings them up later.

## Per-user notification scope

Anyone who can manage users can choose which Zabbix host group(s) a user gets notified about. It is not an access control: it only filters popups, sound, desktop notifications, and the problem count and drawer in the top bar.

- Set with the **Notifications** list in the Create/Edit User form.
- It offers the team's own host group and the groups linked to the team.
- **Nothing checked means everything the user can see.** This is the default.
- **The Problems page is never filtered.**
- Alert-rule events are not affected.
- A change applies at the user's next sign-in or page reload.

## Notification settings

Per browser: how often to check, how often and how many times to repeat, and rules per host group (which groups pin their popups, or notify only for the listed groups).

## Notification history

The bell keeps this portal's own history. Messages that Zabbix actually sent (email, chat, SMS, webhook) are under **Reports → Notifications**.

## Where Zabbix sends messages

Set up a channel under **Alerts → Zabbix actions → Media types**, give each person an address under **Zabbix access → Notification media**, then build a trigger action that says who is told, and when.
