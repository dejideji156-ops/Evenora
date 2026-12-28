import { describe, expect, it } from "vitest";
import { getConsistencyStats, getLocalDateKey } from "@/lib/date";

describe("getLocalDateKey", () => {
  it("formats the calendar date using local date fields", () => {
    const date = new Date(2026, 11, 28, 23, 45);
    expect(getLocalDateKey(date)).toBe("2026-12-28");
  });

  it("pads month and day values", () => {
    const date = new Date(2026, 0, 5, 8, 0);
    expect(getLocalDateKey(date)).toBe("2026-01-05");
  });
});


describe("getConsistencyStats", () => {
  it("counts consecutive local completion days and a seven-day activity window", () => {
    const now = new Date(2026, 11, 28, 12);
    const stats = getConsistencyStats([
      new Date(2026, 11, 28, 9).toISOString(),
      new Date(2026, 11, 27, 9).toISOString(),
      new Date(2026, 11, 26, 9).toISOString(),
      new Date(2026, 11, 24, 9).toISOString(),
    ], now);
    expect(stats).toEqual({ currentStreak: 3, bestStreak: 3, activeDaysThisWeek: 4 });
  });

  it("keeps yesterday's streak alive without requiring a daily check-in", () => {
    const now = new Date(2026, 11, 28, 12);
    const stats = getConsistencyStats([new Date(2026, 11, 27, 9).toISOString()], now);
    expect(stats.currentStreak).toBe(1);
  });

  it("does not count an old streak as current", () => {
    const now = new Date(2026, 11, 28, 12);
    const stats = getConsistencyStats([new Date(2026, 11, 20, 9).toISOString()], now);
    expect(stats.currentStreak).toBe(0);
    expect(stats.bestStreak).toBe(1);
  });
});
