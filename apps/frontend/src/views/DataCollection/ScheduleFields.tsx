"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

export type ScheduleKind = "once" | "daily" | "weekly" | "monthly";

export type ScheduleForm = {
  kind: ScheduleKind;
  every: number;
  days: number[]; // 0 = Monday ... 6 = Sunday
  day: number; // day of month
  startTime: string; // "HH:MM"
  durationMin: number;
};

export const defaultSchedule = (): ScheduleForm => ({
  kind: "once",
  every: 1,
  days: [0],
  day: 1,
  startTime: "02:00",
  durationMin: 60,
});

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** What the backend's `build_timeperiod` expects; undefined keeps the one-off window. */
export const scheduleToPayload = (s: ScheduleForm) => {
  if (s.kind === "once") {
    return undefined;
  }
  const [h, m] = s.startTime.split(":").map(Number);
  return {
    type: s.kind,
    every: s.every,
    days: s.days,
    day: s.day,
    start_time: (h || 0) * 3600 + (m || 0) * 60,
    period: s.durationMin * 60,
  };
};

export const scheduleError = (s: ScheduleForm): string | null => {
  if (s.kind === "once") {
    return null;
  }
  if (s.durationMin < 5) {
    return "Each window must last at least 5 minutes.";
  }
  if (s.kind === "weekly" && s.days.length === 0) {
    return "Choose at least one weekday.";
  }
  return null;
};

const NUMBER_RE = /\D/g;

export const ScheduleFields = ({
  value,
  onChange,
}: {
  value: ScheduleForm;
  onChange: (next: ScheduleForm) => void;
}) => {
  const set = (patch: Partial<ScheduleForm>) => onChange({ ...value, ...patch });
  const toggleDay = (d: number) =>
    set({ days: value.days.includes(d) ? value.days.filter((x) => x !== d) : [...value.days, d] });
  const numberField = (label: string, field: "every" | "day" | "durationMin", suffix: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`sched-${field}`}>{label}</Label>
      <div className="relative">
        <Input
          id={`sched-${field}`}
          type="text"
          inputMode="numeric"
          value={String(value[field])}
          onChange={(e) => set({ [field]: Number(e.target.value.replace(NUMBER_RE, "")) || 0 })}
          className="pr-14 text-right"
        />
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-text-muted">
          {suffix}
        </span>
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Repeats</Label>
        <Select value={value.kind} onValueChange={(v) => set({ kind: v as ScheduleKind })}>
          <SelectTrigger aria-label="Repeats">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="once">Once (between the dates below)</SelectItem>
            <SelectItem value="daily">Every day</SelectItem>
            <SelectItem value="weekly">Every week</SelectItem>
            <SelectItem value="monthly">Every month</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {value.kind !== "once" && (
        <>
          {value.kind === "weekly" && (
            <div className="flex flex-col gap-1.5">
              <Label>On</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((name, d) => (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={value.days.includes(d)}
                    onClick={() => toggleDay(d)}
                    className={cn(
                      "cursor-pointer rounded-[var(--radius-md)] border px-2.5 py-1 text-sm",
                      value.days.includes(d)
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-border text-text-muted hover:text-text",
                    )}
                  >
                    {name}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            {value.kind === "monthly"
              ? numberField("Day of month", "day", "")
              : numberField("Every", "every", "×")}
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="sched-start">Starts at</Label>
              <Input
                id="sched-start"
                type="time"
                value={value.startTime}
                onChange={(e) => set({ startTime: e.target.value })}
              />
            </div>
            {numberField("Lasts", "durationMin", "min")}
          </div>
          <p className="text-xs text-text-muted">
            {value.kind === "daily" && `Every ${value.every} day(s)`}
            {value.kind === "weekly" &&
              `Every ${value.every} week(s) on ${
                value.days
                  .slice()
                  .sort()
                  .map((d) => WEEKDAYS[d])
                  .join(", ") || "—"
              }`}
            {value.kind === "monthly" && `On day ${value.day} of every month`} at {value.startTime},
            for {value.durationMin} minutes, between the dates below.
          </p>
        </>
      )}
    </div>
  );
};
