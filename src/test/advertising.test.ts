import { describe, expect, it } from "vitest";
import { isAdEligible } from "@/lib/advertising";

const now = new Date("2026-12-27T12:00:00Z");
describe("Free-only advertising", () => {
  it("Free users are eligible after their plan loads", () => {
    expect(isAdEligible(null, true, now)).toBe(true);
  });
  it.each(["plus", "family", "pro"])("keeps live %s users ad-free", (plan) => {
    expect(isAdEligible({ plan, status: "active", mode: "live", current_period_end: "2027-02-01T00:00:00Z" }, true, now)).toBe(false);
  });
  it("does not show ads while the plan is loading or failed", () => {
    expect(isAdEligible(undefined, false, now)).toBe(false);
    expect(isAdEligible(null, false, now)).toBe(false);
  });
  it("test subscriptions remain Free", () => {
    expect(isAdEligible({ plan: "pro", status: "active", mode: "test", current_period_end: null }, true, now)).toBe(true);
  });
  it("keeps cancelled paid users ad-free through their paid period", () => {
    expect(isAdEligible({ plan: "plus", status: "cancelled", mode: "live", current_period_end: "2027-02-01T00:00:00Z" }, true, now)).toBe(false);
  });
  it("expired subscriptions return to Free eligibility", () => {
    expect(isAdEligible({ plan: "plus", status: "expired", mode: "live", current_period_end: "2026-12-01T00:00:00Z" }, true, now)).toBe(true);
  });
});