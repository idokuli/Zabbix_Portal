"use client";
import { useCallback, useState } from "react";
import { generateId } from "../utils";

// A per-host-group override: problems whose host belongs to one of `groups`
// use this rule's `persistent` value instead of the global default — e.g. a
// "dev" group that never pins notifications, next to a "prod" group that
// always does, so the two don't get visually confused with each other.
export type NotificationGroupRule = {
  id: string;
  groups: string[];
  persistent: boolean;
};

export type NotificationSettings = {
  // Master switch. Off means nothing is announced at all: no popup, sound, desktop
  // notification, repeat-ring or history entry. Problems are still tracked as "seen", so
  // turning it back on doesn't replay everything that happened in between.
  enabled: boolean;
  // When true, only problems matching a configured group rule notify at all —
  // everything else (any group with no rule) is muted. When false (default),
  // unmatched groups still notify, using the global "default persistent"
  // toggle in the sound menu.
  onlyConfiguredGroups: boolean;
  repeatEnabled: boolean;
  // 0 = unlimited (matches the original always-repeat behavior).
  repeatLimit: number;
  pollIntervalSec: number;
  repeatIntervalMin: number;
  rules: NotificationGroupRule[];
};

const STORAGE_KEY = "notificationSettings";

const DEFAULT_SETTINGS: NotificationSettings = {
  enabled: true,
  onlyConfiguredGroups: false,
  repeatEnabled: true,
  repeatLimit: 0,
  pollIntervalSec: 10,
  repeatIntervalMin: 5,
  rules: [],
};

const readSettings = (): NotificationSettings => {
  if (typeof window === "undefined") {
    return DEFAULT_SETTINGS;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed, rules: parsed.rules ?? [] };
  } catch {
    return DEFAULT_SETTINGS;
  }
};

export const useNotificationSettings = () => {
  const [settings, setSettings] = useState<NotificationSettings>(readSettings);

  const persist = useCallback((next: NotificationSettings) => {
    setSettings(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<Omit<NotificationSettings, "rules">>) => {
      persist({ ...settings, ...patch });
    },
    [settings, persist],
  );

  const addRule = useCallback(() => {
    persist({
      ...settings,
      rules: [...settings.rules, { id: generateId(), groups: [], persistent: true }],
    });
  }, [settings, persist]);

  const updateRule = useCallback(
    (id: string, patch: Partial<Omit<NotificationGroupRule, "id">>) => {
      persist({
        ...settings,
        rules: settings.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      });
    },
    [settings, persist],
  );

  const removeRule = useCallback(
    (id: string) => {
      persist({ ...settings, rules: settings.rules.filter((r) => r.id !== id) });
    },
    [settings, persist],
  );

  return { settings, updateSettings, addRule, updateRule, removeRule };
};

// Resolves whether/how to notify for a problem given its host groups.
// Problems with no group info (alert-rule-based synthetic events aren't tied
// to a Zabbix host group in this app's data model) always notify using the
// global default — group rules have nothing to match against, and silently
// muting every alert-rule notification whenever "only configured groups" is
// on would be a confusing surprise, not an intentional choice the user made.
export const resolveNotificationProfile = (
  settings: NotificationSettings,
  groups: string[],
  defaultPersistent: boolean,
): { shouldNotify: boolean; persistent: boolean } => {
  if (!settings.enabled) {
    return { shouldNotify: false, persistent: false };
  }
  if (groups.length === 0) {
    return { shouldNotify: true, persistent: defaultPersistent };
  }
  const rule = settings.rules.find((r) => r.groups.some((g) => groups.includes(g)));
  if (rule) {
    return { shouldNotify: true, persistent: rule.persistent };
  }
  if (settings.onlyConfiguredGroups) {
    return { shouldNotify: false, persistent: false };
  }
  return { shouldNotify: true, persistent: defaultPersistent };
};
