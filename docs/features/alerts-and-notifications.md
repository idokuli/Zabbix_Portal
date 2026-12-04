# Alerts & Notifications

## Custom alert rules

Any user can define their own threshold-based alert rules (severity + condition), evaluated on a background thread every `ALERT_CHECK_INTERVAL` seconds (default 15, minimum 5). Rule events are personal to the user who created them.

## Desktop notifications & sound

Toast notifications, an audible alert, and a notification center in the top bar fire when new problems appear. Two independent toggles control this:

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

## Notification history

`GET /reports/notifications` surfaces recent notification history (`?hours=&limit=`), open to any authenticated user.
