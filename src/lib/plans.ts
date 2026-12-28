// Plan and payment-mode rules shared by the browser and the server. Pure functions only.
export const planIds = ["free", "plus", "family", "pro"] as const;
export type PlanId = (typeof planIds)[number];
export type BillingInterval = "monthly" | "yearly";
/** off = paid plans not open; test = Paystack test environment; live = real payments. */
export type PaymentMode = "off" | "test" | "live";

export type EntitlementLike = {
  plan: string;
  status: string;
  mode: string;
  current_period_end: string | null;
};

const GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === "string" && (planIds as readonly string[]).includes(value);
}

export function isPaymentMode(value: unknown): value is PaymentMode {
  return value === "off" || value === "test" || value === "live";
}

/**
 * The plan a person actually gets. Mirrors public.effective_plan in the database.
 * Only a live subscription unlocks a paid plan; a test-mode subscription never does.
 */
export function effectivePlan(e: EntitlementLike | null | undefined, now: Date = new Date()): PlanId {
  if (!e || !isPlanId(e.plan) || e.plan === "free") return "free";
  if (e.mode !== "live") return "free";
  const end = e.current_period_end ? new Date(e.current_period_end).getTime() : null;
  if (e.status === "active" || e.status === "trialing") {
    return end === null || end > now.getTime() - GRACE_MS ? e.plan : "free";
  }
  if (e.status === "cancelled" || e.status === "past_due") {
    return end !== null && end > now.getTime() ? e.plan : "free";
  }
  return "free";
}

/** Who may start a checkout: nobody while payments are off, owners only in test mode, everyone when live. */
export function canStartCheckout(mode: PaymentMode, isOwner: boolean): boolean {
  if (mode === "live") return true;
  if (mode === "test") return isOwner;
  return false;
}

/** Amounts are stored in the currency's subunit (kobo, cents…): 250000 is 2,500.00. */
export function formatMoney(subunits: number, currency: string): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      maximumFractionDigits: subunits % 100 === 0 ? 0 : 2,
    }).format(subunits / 100);
  } catch {
    return `${currency} ${(subunits / 100).toFixed(2)}`;
  }
}

export function nextPeriodEnd(from: Date, interval: BillingInterval): Date {
  const d = new Date(from.getTime());
  if (interval === "yearly") d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** UTC bounds of the calendar month used for the Free plan's record allowance. */
export function monthlyRecordWindow(now: Date = new Date()): { start: string; end: string } {
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: end.toISOString() };
}

/** Monthly-equivalent value of a subscription, for recurring revenue. */
export function monthlyValue(amountSubunits: number, interval: BillingInterval): number {
  return interval === "yearly" ? Math.round(amountSubunits / 12) : amountSubunits;
}

/**
 * Converts an amount between two currencies whose rates are quoted against the same base.
 * Large amounts are rounded to whole units so converted prices read cleanly.
 */
export function convertSubunits(amountSubunits: number, rateFrom: number, rateTo: number): number {
  if (!(rateFrom > 0) || !(rateTo > 0)) throw new Error("exchange rate missing");
  const raw = (amountSubunits * rateTo) / rateFrom;
  return raw >= 10_000 ? Math.round(raw / 100) * 100 : Math.max(1, Math.round(raw));
}

/**
 * The currency a person is actually charged in. Their chosen currency when a payment service has
 * confirmed it; otherwise the first confirmed fallback; null when nothing is confirmed yet.
 */
export function chargeCurrencyFor(selected: string, chargeable: readonly string[], fallbacks: readonly string[]): string | null {
  if (chargeable.includes(selected)) return selected;
  for (const f of fallbacks) if (chargeable.includes(f)) return f;
  return chargeable[0] ?? null;
}
