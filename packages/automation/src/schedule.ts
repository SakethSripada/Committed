import type { ScheduleSettings } from "./types.js";

function localTime(now: Date, timezone: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { date: `${value("year")}-${value("month")}-${value("day")}`, time: `${value("hour")}:${value("minute")}` };
}

function dueTimeKey(schedule: ScheduleSettings, now: Date): string | undefined {
  const local = localTime(now, schedule.timezone);
  const time = [...schedule.times].sort().filter((candidate) => candidate <= local.time).at(-1);
  return time ? `${local.date}T${time}` : undefined;
}

export function scheduleIsDue(schedule: ScheduleSettings, now = new Date()): boolean {
  if (!schedule.enabled) return false;
  if (schedule.kind === "interval") {
    if (!schedule.lastRunAt) return true;
    return now.getTime() - new Date(schedule.lastRunAt).getTime() >= schedule.intervalMinutes * 60_000;
  }
  const key = dueTimeKey(schedule, now);
  return Boolean(key && schedule.lastTimeKey !== key);
}

export function markScheduleRun(schedule: ScheduleSettings, now = new Date()): ScheduleSettings {
  return { ...schedule, lastRunAt: now.toISOString(), lastTimeKey: schedule.kind === "times" ? dueTimeKey(schedule, now) : schedule.lastTimeKey };
}
