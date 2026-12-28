// Server-only: exchange rates, location-based currency suggestion and converted prices.
// Load inside a handler with `await import("@/lib/currency.server")`.
import countryToCurrency from "country-to-currency";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { convertSubunits } from "@/lib/plans";

const RATES_MAX_AGE_MS = 12 * 60 * 60 * 1000;

export async function getBaseCurrency(): Promise<string> {
  const { data } = await supabaseAdmin.from("billing_settings").select("base_currency").maybeSingle();
  return data?.base_currency ?? "NGN";
}

/** Fetches today's exchange rates when the stored ones are stale. A failed fetch keeps the old rates. */
export async function refreshRates(force = false): Promise<void> {
  const base = await getBaseCurrency();
  const { data: latest } = await supabaseAdmin
    .from("fx_rates")
    .select("fetched_at, base_currency")
    .order("fetched_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const fresh = latest && latest.base_currency === base && Date.now() - new Date(latest.fetched_at).getTime() < RATES_MAX_AGE_MS;
  if (fresh && !force) return;
  try {
    const response = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`);
    if (!response.ok) throw new Error(`rates request failed [${response.status}]`);
    const parsed = z
      .object({ result: z.literal("success"), base_code: z.string(), rates: z.record(z.string(), z.number()) })
      .parse(await response.json());
    const now = new Date().toISOString();
    const rows = Object.entries(parsed.rates)
      .filter(([code, rate]) => /^[A-Z]{3}$/.test(code) && rate > 0)
      .map(([currency, rate]) => ({ currency, rate, base_currency: parsed.base_code, fetched_at: now }));
    if (rows.length === 0) throw new Error("rates response was empty");
    const { error } = await supabaseAdmin.from("fx_rates").upsert(rows);
    if (error) throw new Error(error.message);
  } catch (error) {
    console.error("exchange rate refresh failed", error);
  }
}

export async function loadRates(): Promise<{ rates: Record<string, number>; updatedAt: string | null }> {
  const { data } = await supabaseAdmin.from("fx_rates").select("currency, rate, fetched_at").limit(1000);
  const rates: Record<string, number> = {};
  let updatedAt: string | null = null;
  for (const row of data ?? []) {
    rates[row.currency] = Number(row.rate);
    if (!updatedAt || row.fetched_at > updatedAt) updatedAt = row.fetched_at;
  }
  return { rates, updatedAt };
}

/** Currencies a payment service has confirmed it can charge for this business. */
export async function chargeableCurrencies(): Promise<string[]> {
  const { data } = await supabaseAdmin.from("provider_currencies").select("currency").eq("status", "available").limit(1000);
  return [...new Set((data ?? []).map((r) => r.currency))].sort();
}

/**
 * Gives every confirmed currency a price for each plan and period, converted from the owner's
 * prices. Prices the owner set are never touched. Existing converted prices change only when
 * `recalculate` is true, because a changed amount needs a new plan at the payment service.
 */
export async function ensureConvertedPrices(recalculate = false): Promise<number> {
  const base = await getBaseCurrency();
  const [{ rates }, chargeable, { data: prices }] = await Promise.all([
    loadRates(),
    chargeableCurrencies(),
    supabaseAdmin.from("plan_prices").select("id, plan, currency, billing_interval, amount_subunits, source").limit(5000),
  ]);
  const baseRate = rates[base];
  if (!baseRate || !prices) return 0;
  const basePrices = prices.filter((p) => p.currency === base && p.source === "set");
  let changed = 0;
  for (const currency of chargeable) {
    const rate = rates[currency];
    if (currency === base || !rate) continue;
    for (const bp of basePrices) {
      const existing = prices.find((p) => p.plan === bp.plan && p.currency === currency && p.billing_interval === bp.billing_interval);
      if (existing && (existing.source === "set" || !recalculate)) continue;
      const amount = convertSubunits(bp.amount_subunits, baseRate, rate);
      const values = { amount_subunits: amount, source: "converted", fx_rate: rate / baseRate, converted_at: new Date().toISOString(), active: true };
      const { error } = existing
        ? await supabaseAdmin
            .from("plan_prices")
            .update({ ...values, provider_plan_code: null, provider_plan_code_live: null })
            .eq("id", existing.id)
            .eq("source", "converted")
        : await supabaseAdmin.from("plan_prices").insert({ ...values, plan: bp.plan, currency, billing_interval: bp.billing_interval });
      if (error) console.error("converted price write failed", error.message);
      else changed += 1;
    }
  }
  return changed;
}

/** Country from the network edge when present, otherwise the region of the browser's language. */
function detectCountry(regionHint: string | undefined): string | null {
  let header: string | undefined;
  try {
    header = getRequestHeader("cf-ipcountry") ?? undefined;
  } catch {
    header = undefined;
  }
  for (const candidate of [header, regionHint]) {
    const code = candidate?.toUpperCase();
    if (code && /^[A-Z]{2}$/.test(code) && code !== "XX" && code !== "T1") return code;
  }
  return null;
}

export async function currencyOverview(regionHint: string | undefined) {
  await refreshRates();
  await ensureConvertedPrices();
  const [base, { rates, updatedAt }, chargeable] = await Promise.all([getBaseCurrency(), loadRates(), chargeableCurrencies()]);
  const country = detectCountry(regionHint);
  const local = country ? (countryToCurrency as Record<string, string | undefined>)[country] : undefined;
  return {
    base,
    rates,
    ratesUpdatedAt: updatedAt,
    chargeable,
    country,
    suggested: local && rates[local] ? local : null,
  };
}
