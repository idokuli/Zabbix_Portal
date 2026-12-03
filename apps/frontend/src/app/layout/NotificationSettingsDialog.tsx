"use client";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MultiSelect } from "@/components/ui/multi-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { api } from "../api";
import type { NotificationGroupRule, NotificationSettings } from "./useNotificationSettings";

const REPEAT_INTERVAL_OPTIONS = [1, 2, 5, 10, 15, 30, 60];
const POLL_INTERVAL_OPTIONS = [5, 10, 15, 30, 60];
const NON_DIGIT_RE = /\D/g;

const RuleRow = ({
  rule,
  groupOptions,
  onChange,
  onRemove,
}: {
  rule: NotificationGroupRule;
  groupOptions: Array<{ value: string; label: string }>;
  onChange: (patch: Partial<Omit<NotificationGroupRule, "id">>) => void;
  onRemove: () => void;
}) => (
  <div className="flex flex-col gap-2 rounded-[var(--radius-md)] border border-border bg-surface-raised/40 p-3">
    <div className="flex items-start gap-2">
      <div className="flex-1">
        <MultiSelect
          placeholder="Select host groups…"
          value={rule.groups}
          onChange={(groups) => onChange({ groups })}
          options={groupOptions}
        />
      </div>
      <button
        type="button"
        aria-label="Remove rule"
        onClick={onRemove}
        className="shrink-0 cursor-pointer rounded p-1.5 text-text-faint hover:text-danger"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
    <div className="flex items-center justify-between">
      <Label className="text-xs text-text-muted">Keep notifications on screen for this group</Label>
      <Switch
        checked={rule.persistent}
        onCheckedChange={(checked) => onChange({ persistent: checked })}
      />
    </div>
  </div>
);

export const NotificationSettingsDialog = ({
  open,
  onClose,
  settings,
  updateSettings,
  addRule,
  updateRule,
  removeRule,
}: {
  open: boolean;
  onClose: () => void;
  settings: NotificationSettings;
  updateSettings: (patch: Partial<Omit<NotificationSettings, "rules">>) => void;
  addRule: () => void;
  updateRule: (id: string, patch: Partial<Omit<NotificationGroupRule, "id">>) => void;
  removeRule: (id: string) => void;
}) => {
  const [groupOptions, setGroupOptions] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    if (!open) {
      return;
    }
    api
      .listHostGroups({ mine: true })
      .then((r) => setGroupOptions(r.groups.map((g) => ({ value: g.name, label: g.name }))))
      .catch(() => {});
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Notification settings</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold text-text-muted">Repeat</p>
            <div className="flex items-center justify-between">
              <Label>Repeat unacknowledged alerts</Label>
              <Switch
                checked={settings.repeatEnabled}
                onCheckedChange={(checked) => updateSettings({ repeatEnabled: checked })}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <Label className="shrink-0">Repeat every</Label>
              <Select
                value={String(settings.repeatIntervalMin)}
                onValueChange={(v) => updateSettings({ repeatIntervalMin: Number(v) })}
                disabled={!settings.repeatEnabled}
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {REPEAT_INTERVAL_OPTIONS.map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      {m} minute{m !== 1 ? "s" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <Label>Stop repeating after</Label>
                <p className="text-xs text-text-faint">
                  Number of repeats before it goes quiet, even if still unacknowledged — 0 means
                  never stop on its own (repeat until acknowledged or snoozed)
                </p>
              </div>
              <div className="relative w-24 shrink-0">
                <Input
                  type="text"
                  inputMode="numeric"
                  value={settings.repeatLimit}
                  onChange={(e) =>
                    updateSettings({
                      repeatLimit: Math.max(0, Number(e.target.value.replace(NON_DIGIT_RE, ""))),
                    })
                  }
                  disabled={!settings.repeatEnabled}
                  className="pr-12 text-right"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-text-faint">
                  times
                </span>
              </div>
            </div>
          </div>

          <div className="h-px bg-border" />

          <div className="flex flex-col gap-3">
            <p className="text-xs font-semibold text-text-muted">Frequency</p>
            <div className="flex items-center justify-between gap-3">
              <Label className="shrink-0">Check for new problems every</Label>
              <Select
                value={String(settings.pollIntervalSec)}
                onValueChange={(v) => updateSettings({ pollIntervalSec: Number(v) })}
              >
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {POLL_INTERVAL_OPTIONS.map((s) => (
                    <SelectItem key={s} value={String(s)}>
                      {s} seconds
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="h-px bg-border" />

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-text-muted">Host group rules</p>
              <Badge variant="neutral">{settings.rules.length}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label>Only notify for configured groups</Label>
                <p className="text-xs text-text-faint">
                  Hosts in a group below with no rule are muted entirely
                </p>
              </div>
              <Switch
                checked={settings.onlyConfiguredGroups}
                onCheckedChange={(checked) => updateSettings({ onlyConfiguredGroups: checked })}
              />
            </div>
            <div className="flex flex-col gap-2">
              {settings.rules.map((rule) => (
                <RuleRow
                  key={rule.id}
                  rule={rule}
                  groupOptions={groupOptions}
                  onChange={(patch) => updateRule(rule.id, patch)}
                  onRemove={() => removeRule(rule.id)}
                />
              ))}
            </div>
            <Button variant="outline" size="sm" className="gap-1.5 self-start" onClick={addRule}>
              <Plus className="size-3.5" />
              Add group rule
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
