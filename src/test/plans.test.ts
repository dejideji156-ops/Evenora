import { describe, expect, it } from "vitest";
import { canStartCheckout, chargeCurrencyFor, convertSubunits, effectivePlan, monthlyRecordWindow, monthlyValue, nextPeriodEnd } from "@/lib/plans";

const now = new Date("2027-01-15T12:00:00Z");
const future = "2027-02-01T00:00:00Z";
const past = "2026-12-01T00:00:00Z";

describe("which plan a person gets", () => {
  it("no subscription means Free", () => {
    expect(effectivePlan(null, now)).toBe("free");
  });
  it("a live, active subscription unlocks its plan", () => {
    expect(effectivePlan({ plan: "pro", status: "active", mode: "live", current_period_end: future }, now)).toBe("pro");
  });
  it("a test-mode payment never unlocks a paid plan", () => {
    expect(effectivePlan({ plan: "pro", status: "active", mode: "test", current_period_end: future }, now)).toBe("free");
  });
  it("a cancelled subscription keeps its plan until the paid period ends", () => {
    expect(effectivePlan({ plan: "plus", status: "cancelled", mode: "live", current_period_end: future }, now)).toBe("plus");
    expect(effectivePlan({ plan: "plus", status: "cancelled", mode: "live", current_period_end: past }, now)).toBe("free");
  });
  it("a failed renewal drops to Free once the paid period is over", () => {
    expect(effectivePlan({ plan: "family", status: "past_due", mode: "live", current_period_end: past }, now)).toBe("free");
  });
  it("an expired subscription is Free", () => {
    expect(effectivePlan({ plan: "pro", status: "expired", mode: "live", current_period_end: future }, now)).toBe("free");
  });
  it("an active subscription whose renewal is long overdue is Free", () => {
    expect(effectivePlan({ plan: "pro", status: "active", mode: "live", current_period_end: past }, now)).toBe("free");
  });
});

describe("who can start a checkout", () => {
  it("nobody while payments are off", () => {
    expect(canStartCheckout("off", true)).toBe(false);
    expect(canStartCheckout("off", false)).toBe(false);
  });
  it("only owners in test mode", () => {
    expect(canStartCheckout("test", true)).toBe(true);
    expect(canStartCheckout("test", false)).toBe(false);
  });
  it("everyone when live", () => {
    expect(canStartCheckout("live", false)).toBe(true);
  });
});

describe("billing periods", () => {
  it("monthly renews a month later and yearly a year later", () => {
    expect(nextPeriodEnd(new Date("2027-01-15T00:00:00Z"), "monthly").toISOString()).toBe("2027-02-15T00:00:00.000Z");
    expect(nextPeriodEnd(new Date("2027-01-15T00:00:00Z"), "yearly").toISOString()).toBe("2028-01-15T00:00:00.000Z");
  });
  it("a yearly plan counts as one twelfth per month of recurring revenue", () => {
    expect(monthlyValue(2500000, "yearly")).toBe(208333);
    expect(monthlyValue(250000, "monthly")).toBe(250000);
  });
  it("the Free record allowance resets at the start of each UTC calendar month", () => {
    expect(monthlyRecordWindow(new Date("2027-01-15T12:00:00Z"))).toEqual({
      start: "2027-01-01T00:00:00.000Z",
      end: "2027-02-01T00:00:00.000Z",
    });
    expect(monthlyRecordWindow(new Date("2027-12-31T23:00:00Z")).end).toBe("2028-01-01T00:00:00.000Z");
  });
});

describe("currencies", () => {
  it("a currency no payment service has confirmed is never the charge currency", () => {
    expect(chargeCurrencyFor("GBP", ["NGN", "USD"], ["USD", "NGN"])).toBe("USD");
    expect(chargeCurrencyFor("GBP", ["NGN"], ["USD", "NGN"])).toBe("NGN");
  });
  it("a confirmed currency is charged as chosen", () => {
    expect(chargeCurrencyFor("USD", ["NGN", "USD"], ["USD", "NGN"])).toBe("USD");
  });
  it("nothing is chargeable until a payment service confirms a currency", () => {
    expect(chargeCurrencyFor("NGN", [], ["USD", "NGN"])).toBeNull();
  });
  it("converts between currencies quoted against the same base", () => {
    // NGN 2,500.00 at 1 NGN = 0.0007 USD is USD 1.75
    expect(convertSubunits(250000, 1, 0.0007)).toBe(175);
    // amounts of 100 units or more are rounded to whole units
    expect(convertSubunits(100, 0.0007, 1)).toBe(142900);
  });
});
