import { describe, expect, it } from "vitest";
import { scheduleIsDue } from "../src/schedule.js";

describe("automation schedules", () => {
  it("runs an interval when enough time elapsed", () => {
    expect(scheduleIsDue({ enabled: true, kind: "interval", intervalMinutes: 60, times: [], timezone: "UTC", lastRunAt: "2026-01-01T00:00:00.000Z" }, new Date("2026-01-01T01:00:00.000Z"))).toBe(true);
  });
  it("matches configured wall-clock time in its timezone", () => {
    expect(scheduleIsDue({ enabled: true, kind: "times", intervalMinutes: 60, times: ["17:30"], timezone: "Asia/Kolkata" }, new Date("2026-01-01T12:00:00.000Z"))).toBe(true);
  });
  it("catches up once when the worker wakes after a configured time", () => {
    expect(scheduleIsDue({ enabled: true, kind: "times", intervalMinutes: 60, times: ["09:00", "18:00"], timezone: "UTC", lastTimeKey: "2026-01-01T09:00" }, new Date("2026-01-01T18:07:00.000Z"))).toBe(true);
  });
  it("never runs when disabled", () => {
    expect(scheduleIsDue({ enabled: false, kind: "interval", intervalMinutes: 5, times: [], timezone: "UTC" })).toBe(false);
  });
});
