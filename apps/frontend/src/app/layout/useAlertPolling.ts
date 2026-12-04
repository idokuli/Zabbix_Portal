import type { MutableRefObject } from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import { isCustomId, playSoundById } from "../../lib/soundLibrary";
import { type AlertEvent, api, type Problem, type StoredNotif } from "../api";
import { playAlertSound } from "./alertSounds";
import { type NotificationSettings, resolveNotificationProfile } from "./useNotificationSettings";

const updateSeenProblemIds = (
  problems: Problem[],
  seenIds: Set<string>,
  polledSince: MutableRefObject<number>,
  firstPoll: MutableRefObject<boolean>,
): Problem[] => {
  const currentIds = new Set(problems.map((p) => p.eventid));

  if (firstPoll.current) {
    polledSince.current = Math.floor(Date.now() / 1000);
    for (const id of currentIds) {
      seenIds.add(id);
    }
    firstPoll.current = false;
    return [];
  }

  for (const id of seenIds) {
    if (!currentIds.has(id)) {
      seenIds.delete(id);
    }
  }

  const unseenProblems = problems.filter((p) => !seenIds.has(p.eventid));
  for (const p of unseenProblems) {
    seenIds.add(p.eventid);
  }

  return unseenProblems.filter((p) => !p.acknowledged && p.clock > polledSince.current);
};

const toProblemHistoryEntries = (newProblems: Problem[]): StoredNotif[] =>
  newProblems.map((p) => ({
    id: p.eventid,
    source: "zabbix" as const,
    hostname: p.hostname,
    severity: p.severity,
    name: p.name,
    clock: p.clock,
    acknowledged: p.acknowledged,
  }));

const playProblemSound = (
  newProblems: Problem[],
  soundRef: MutableRefObject<boolean>,
  soundPresetRef: MutableRefObject<string>,
) => {
  if (!soundRef.current) {
    return;
  }
  const maxSev = Math.max(...newProblems.map((p) => p.severity));
  const preset = soundPresetRef.current;
  if (isCustomId(preset)) {
    void playSoundById(preset);
  } else {
    playAlertSound(maxSev, preset);
  }
};

const notifyNewProblems = (
  newProblems: Problem[],
  showDesktopNotification: (title: string, body: string, persistentOverride?: boolean) => void,
  persistent: boolean,
) => {
  const top = newProblems.reduce((best, p) => (p.severity > best.severity ? p : best));
  showDesktopNotification(
    newProblems.length > 1 ? `${newProblems.length} new problems` : top.name,
    newProblems.length > 1
      ? `Highest: ${top.name} (${top.hostname})`
      : `${top.hostname} · ${top.severity_name}`,
    persistent,
  );
};

const eventsToProblems = (
  newEvents: AlertEvent[],
  hostGroups: Record<string, string[]>,
): Problem[] =>
  newEvents.map((e) => ({
    eventid: `rule-${e.id}`,
    hostname: e.hostname,
    groups: hostGroups[e.hostname] ?? [],
    severity: e.severity,
    severity_name: "",
    name: `${e.item_name} ${e.operator} ${e.threshold} (actual: ${e.actual_value})`,
    clock: e.fired_at,
    age_seconds: Math.floor(Date.now() / 1000) - e.fired_at,
    acknowledged: false,
  }));

const eventsToHistoryEntries = (newEvents: AlertEvent[]): StoredNotif[] =>
  newEvents.map((e) => ({
    id: `rule-${e.id}`,
    source: "rule" as const,
    hostname: e.hostname,
    severity: e.severity,
    name: `${e.item_name} ${e.operator} ${e.threshold} (actual: ${e.actual_value})`,
    clock: e.fired_at,
    acknowledged: false,
  }));

// Per-user notification scope (Team Lead-set, see NotificationScopePicker) — an empty
// list means unrestricted (notify about every group the user's team can already see).
// Only applies to real Zabbix problems; alert-rule events have no `groups` data and are
// already inherently personal (a user only sees rules they created), so they're never
// scoped by this filter.
export const isNotifiableForUser = (p: Problem, allowedGroups: string[]): boolean =>
  allowedGroups.length === 0 || p.groups.some((g) => allowedGroups.includes(g));

// Snoozing lets a user silence the repeat-ring for one problem without acknowledging it.
// Persisted per-browser (localStorage), keyed by eventid → snooze-until epoch ms.
const SNOOZE_STORAGE_KEY = "problemSnoozeUntil";
const readSnoozeMap = (): Record<string, number> => {
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_STORAGE_KEY) ?? "{}") as Record<string, number>;
  } catch {
    return {};
  }
};

const writeSnoozeMap = (map: Record<string, number>) => {
  localStorage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(map));
};

// Alert-rule events (synthetic "rule-" ids) have no Zabbix acknowledgement state, so
// only real Zabbix problems participate in the repeat-ring / snooze workflow.
const isRealProblem = (p: Problem) => !p.eventid.startsWith("rule-");

const readRuleSoundsMap = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem("alertRuleSounds") ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
};

const topSeverityEvent = (events: AlertEvent[]): AlertEvent =>
  events.reduce((best, e) => (e.severity > best.severity ? e : best), events[0] as AlertEvent);

const playEventSound = (
  newEvents: AlertEvent[],
  soundRef: MutableRefObject<boolean>,
  soundPresetRef: MutableRefObject<string>,
) => {
  if (!soundRef.current) {
    return;
  }
  const ruleSoundsMap = readRuleSoundsMap();
  const topEvent = topSeverityEvent(newEvents);
  const ruleSound = ruleSoundsMap[topEvent.rule_id] ?? "default";
  if (ruleSound === "none") {
    return;
  }
  const preset = ruleSound === "default" ? soundPresetRef.current : ruleSound;
  if (isCustomId(preset)) {
    void playSoundById(preset);
  } else {
    playAlertSound(topEvent.severity, preset);
  }
};

const notifyNewEvents = (
  newEvents: AlertEvent[],
  showDesktopNotification: (title: string, body: string, persistentOverride?: boolean) => void,
  persistent: boolean,
) => {
  const top = topSeverityEvent(newEvents);
  showDesktopNotification(
    newEvents.length > 1
      ? `${newEvents.length} new alerts`
      : `${top.item_name} ${top.operator} ${top.threshold}`,
    `${top.hostname} · actual: ${top.actual_value}`,
    persistent,
  );
};

export const useAlertPolling = ({
  saveToHistory,
  showDesktopNotification,
  soundRef,
  soundPresetRef,
  notificationSettings,
  defaultPersistentRef,
}: {
  saveToHistory: (entries: StoredNotif[]) => void;
  showDesktopNotification: (title: string, body: string, persistentOverride?: boolean) => void;
  soundRef: MutableRefObject<boolean>;
  soundPresetRef: MutableRefObject<string>;
  notificationSettings: NotificationSettings;
  defaultPersistentRef: MutableRefObject<boolean>;
}) => {
  const [health, setHealth] = useState<{ ok: boolean; zabbix: boolean } | null>(null);
  const [activeProblems, setActiveProblems] = useState<Problem[]>([]);
  const [notifications, setNotifications] = useState<Problem[]>([]);

  const seenIds = useRef<Set<string>>(new Set());
  const seenEventIds = useRef<Set<number>>(new Set());
  const firstPoll = useRef(true);
  const firstEventPoll = useRef(true);
  const polledSince = useRef(0);

  // Kept in sync every render (same pattern as soundRef in useSoundSettings) so the
  // repeat-ring interval below always reads the latest problems without having to
  // tear down and recreate the interval on every poll.
  const activeProblemsRef = useRef<Problem[]>(activeProblems);
  activeProblemsRef.current = activeProblems;

  // Same pattern, for the settings the repeat-ring and pollers read every tick —
  // avoids re-registering the interval on every settings change mid-ring.
  const settingsRef = useRef(notificationSettings);
  settingsRef.current = notificationSettings;

  // How many times each problem has repeat-rung, for `repeatLimit` — pruned
  // whenever a problem drops out of activeProblems (acknowledged, resolved,
  // or a fresh eventid cycle) so it doesn't grow unbounded.
  const repeatCountRef = useRef<Record<string, number>>({});

  // Per-eventid resolved persistence, set at push time (initial toast or a
  // repeat-ring re-push) — the auto-dismiss effect below reads this instead
  // of re-resolving it, since a problem's groups can't change mid-toast.
  const notifPersistentRef = useRef<Record<string, boolean>>({});

  const snoozeMapRef = useRef<Record<string, number>>(
    typeof window === "undefined" ? {} : readSnoozeMap(),
  );

  // Alert-rule events (AlertEvent) only carry a hostname, not host groups, so
  // resolving them through the same resolveNotificationProfile() path as real
  // Zabbix problems needs a hostname → groups lookup. Host-group membership
  // changes rarely, so this refreshes on its own slow interval, independent
  // of notificationSettings.pollIntervalSec — a stale group list for a minute
  // after someone edits groups in Zabbix is an acceptable trade for not
  // re-fetching the full host list on every problem/event poll tick.
  const hostGroupsRef = useRef<Record<string, string[]>>({});
  useEffect(() => {
    let cancelled = false;
    const load = () => {
      api
        .listHosts()
        .then((res) => {
          if (cancelled) {
            return;
          }
          const map: Record<string, string[]> = {};
          for (const h of res.hosts) {
            map[h.host] = (h.groups ?? []).map((g) => g.name);
          }
          hostGroupsRef.current = map;
        })
        .catch(() => {
          // Keep whatever was last resolved — a transient failure here
          // shouldn't un-mute/re-mute every alert-rule event mid-session.
        });
    };
    load();
    const t = window.setInterval(load, 5 * 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  // Fetched once at mount — a Team Lead's later change to this user's scope takes effect
  // on their next page load/login, same as roles and restrictions already do.
  const notificationGroupsRef = useRef<string[]>([]);
  useEffect(() => {
    api
      .getMyNotificationGroups()
      .then((r) => {
        notificationGroupsRef.current = r.groups;
      })
      .catch(() => {});
  }, []);

  // Every list of active problems goes through the scope, including the refreshes AppShell
  // does itself (notification drawer, acknowledge).
  const setScopedProblems = useCallback((problems: Problem[]) => {
    setActiveProblems(
      problems.filter((p) => isNotifiableForUser(p, notificationGroupsRef.current)),
    );
  }, []);

  const snoozeProblem = useCallback((eventid: string, minutes: number) => {
    const map = { ...snoozeMapRef.current, [eventid]: Date.now() + minutes * 60_000 };
    snoozeMapRef.current = map;
    writeSnoozeMap(map);
  }, []);

  // Repeat-ring: as long as a real Zabbix problem stays unacknowledged and unsnoozed,
  // re-play the alert sound on an interval so it can't be missed after the initial
  // ping — interval length, an overall on/off, and a max-repeats cap are all
  // user-configurable (Notification settings).
  useEffect(() => {
    const ring = () => {
      const settings = settingsRef.current;
      if (!settings.repeatEnabled) {
        return;
      }
      const map = snoozeMapRef.current;
      const now = Date.now();
      let pruned = false;
      for (const [id, until] of Object.entries(map)) {
        if (until <= now) {
          delete map[id];
          pruned = true;
        }
      }
      if (pruned) {
        writeSnoozeMap(map);
      }
      const activeIds = new Set(activeProblemsRef.current.map((p) => p.eventid));
      for (const id of Object.keys(repeatCountRef.current)) {
        if (!activeIds.has(id)) {
          delete repeatCountRef.current[id];
        }
      }
      const stillRinging = activeProblemsRef.current.filter((p) => {
        if (!isRealProblem(p) || p.acknowledged || map[p.eventid] > now) {
          return false;
        }
        const profile = resolveNotificationProfile(
          settings,
          p.groups,
          defaultPersistentRef.current,
        );
        if (!profile.shouldNotify) {
          return false;
        }
        const count = repeatCountRef.current[p.eventid] ?? 0;
        return settings.repeatLimit <= 0 || count < settings.repeatLimit;
      });
      if (stillRinging.length > 0) {
        for (const p of stillRinging) {
          repeatCountRef.current[p.eventid] = (repeatCountRef.current[p.eventid] ?? 0) + 1;
          notifPersistentRef.current[p.eventid] = resolveNotificationProfile(
            settings,
            p.groups,
            defaultPersistentRef.current,
          ).persistent;
        }
        playProblemSound(stillRinging, soundRef, soundPresetRef);
        // Re-surface the toast too — sound alone leaves no clue which problem rang,
        // especially for ones that predate this page load and never toasted at all.
        setNotifications((prev) => {
          const ringingIds = new Set(stillRinging.map((p) => p.eventid));
          const rest = prev.filter((p) => !ringingIds.has(p.eventid));
          return [...stillRinging, ...rest].slice(0, 8);
        });
      }
    };
    const t = window.setInterval(ring, notificationSettings.repeatIntervalMin * 60_000);
    return () => window.clearInterval(t);
  }, [soundRef, soundPresetRef, notificationSettings.repeatIntervalMin, defaultPersistentRef]);

  const dismissNotif = useCallback((eventid: string) => {
    setNotifications((prev) => prev.filter((p) => p.eventid !== eventid));
  }, []);

  // Health poll
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const h = await api.health();
        if (!cancelled) {
          setHealth({ ok: h.status === "online", zabbix: !!h.zabbix_connected });
        }
      } catch {
        if (!cancelled) {
          setHealth({ ok: false, zabbix: false });
        }
      }
    };
    void load();
    const t = window.setInterval(load, 10_000);
    return () => {
      cancelled = true;
      window.clearInterval(t);
    };
  }, []);

  // Problem poll
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await api.getProblems();
        if (cancelled) {
          return;
        }
        const problems = res.problems.filter((p) =>
          isNotifiableForUser(p, notificationGroupsRef.current),
        );
        setActiveProblems(problems);

        const unseen = updateSeenProblemIds(problems, seenIds.current, polledSince, firstPoll);
        // Group-muted problems still show up everywhere else (Problems page,
        // Overview, activeProblems above) — "muted" only means the
        // notification pipeline (toast/sound/desktop/history) skips them.
        const settings = settingsRef.current;
        const newProblems = unseen.filter(
          (p) =>
            resolveNotificationProfile(settings, p.groups, defaultPersistentRef.current)
              .shouldNotify,
        );

        if (newProblems.length > 0) {
          for (const p of newProblems) {
            notifPersistentRef.current[p.eventid] = resolveNotificationProfile(
              settings,
              p.groups,
              defaultPersistentRef.current,
            ).persistent;
          }
          setNotifications((prev) => [...newProblems, ...prev].slice(0, 8));
          saveToHistory(toProblemHistoryEntries(newProblems));
          playProblemSound(newProblems, soundRef, soundPresetRef);
          const top = newProblems.reduce((best, p) => (p.severity > best.severity ? p : best));
          notifyNewProblems(
            newProblems,
            showDesktopNotification,
            notifPersistentRef.current[top.eventid] ?? defaultPersistentRef.current,
          );
        }
      } catch {
        // silently fail
      }
    };

    void poll();
    const t = window.setInterval(poll, notificationSettings.pollIntervalSec * 1000);
    window.addEventListener("problemAcknowledged", poll);
    return () => {
      cancelled = true;
      window.clearInterval(t);
      window.removeEventListener("problemAcknowledged", poll);
    };
  }, [
    saveToHistory,
    showDesktopNotification,
    soundRef,
    soundPresetRef,
    notificationSettings.pollIntervalSec,
    defaultPersistentRef,
  ]);

  // Custom alert events poll
  useEffect(() => {
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await api.getAlertEvents();
        if (cancelled) {
          return;
        }

        if (firstEventPoll.current) {
          seenEventIds.current = new Set(res.events.map((e) => e.id));
          firstEventPoll.current = false;
          return;
        }

        const candidates = res.events.filter((e) => !seenEventIds.current.has(e.id));
        seenEventIds.current = new Set(res.events.map((e) => e.id));

        // Alert-rule events are resolved through the same
        // resolveNotificationProfile() path as real Zabbix problems — using
        // the rule's host's current group membership (hostGroupsRef) — so a
        // host-group rule or "only configured groups" setting mutes/pins
        // rule-based alerts exactly the same way it does Zabbix problems,
        // instead of every rule event always falling back to the default.
        const settings = settingsRef.current;
        const hostGroups = hostGroupsRef.current;
        const newEvents = candidates.filter(
          (e) =>
            resolveNotificationProfile(
              settings,
              hostGroups[e.hostname] ?? [],
              defaultPersistentRef.current,
            ).shouldNotify,
        );

        if (newEvents.length > 0) {
          for (const e of newEvents) {
            notifPersistentRef.current[`rule-${e.id}`] = resolveNotificationProfile(
              settings,
              hostGroups[e.hostname] ?? [],
              defaultPersistentRef.current,
            ).persistent;
          }
          const persistent =
            notifPersistentRef.current[`rule-${topSeverityEvent(newEvents).id}`] ??
            defaultPersistentRef.current;
          setNotifications((prev) =>
            [...eventsToProblems(newEvents, hostGroups), ...prev].slice(0, 8),
          );
          saveToHistory(eventsToHistoryEntries(newEvents));
          playEventSound(newEvents, soundRef, soundPresetRef);
          notifyNewEvents(newEvents, showDesktopNotification, persistent);
        }
      } catch {
        // silently fail
      }
    };
    const pollMs = notificationSettings.pollIntervalSec * 1000;
    const delay = window.setTimeout(() => {
      void poll();
    }, pollMs);
    const t = window.setInterval(poll, pollMs);
    return () => {
      cancelled = true;
      window.clearTimeout(delay);
      window.clearInterval(t);
    };
  }, [
    saveToHistory,
    showDesktopNotification,
    soundRef,
    soundPresetRef,
    notificationSettings.pollIntervalSec,
    defaultPersistentRef,
  ]);

  // Auto-dismiss non-persistent notifications after 8 s. Persistence is
  // resolved per-notification at push time (notifPersistentRef, set above by
  // whichever path pushed it) — a notification from a group rule marked
  // non-persistent clears itself regardless of severity; one resolved
  // persistent (the default, or an explicit group rule) never auto-dismisses.
  useEffect(() => {
    if (notifications.length === 0) {
      return;
    }
    const timer = setTimeout(() => {
      setNotifications((prev) =>
        prev.filter((p) => notifPersistentRef.current[p.eventid] !== false),
      );
    }, 8_000);
    return () => clearTimeout(timer);
  }, [notifications]);

  return {
    health,
    activeProblems,
    setActiveProblems: setScopedProblems,
    notifications,
    setNotifications,
    dismissNotif,
    snoozeProblem,
  };
};
