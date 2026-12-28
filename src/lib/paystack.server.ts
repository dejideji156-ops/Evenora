// Server-only Paystack billing logic. Never import this from a route or *.functions.ts at module
// scope; load it inside a handler with `await import("@/lib/paystack.server")`.
//
// Rules this file enforces:
// - A subscription changes only after reading the transaction or subscription back from Paystack.
//   Nothing is trusted from the browser or from a webhook body.
// - Paystack reports whether a transaction is "test" or "live". Test transactions are recorded as
//   test and never unlock a paid plan (see effective_plan in the database).
// - No card details are read or stored.
import { z } from "zod";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { convertSubunits, isPaymentMode, nextPeriodEnd, type BillingInterval, type PaymentMode } from "@/lib/plans";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/paystack";
const PUBLISHED_URL = "https://project--9aed501b-924b-4df2-b805-da9b095ba7da.lovable.app";
// The app's other published hosts (its lovable.app subdomain and custom domains) go here.
const APP_HOSTS: string[] = ["evenora-life-atlas.lovable.app"];

/** An error whose message is safe to show to the person using the app. */
export class BillingError extends Error {}

/** A refusal from Paystack, with the code Paystack gave (for example `unsupported_currency`). */
class PaystackError extends Error {
  constructor(readonly code: string | undefined, message: string) {
    super(message);
  }
}

export function paystackConfigured(): boolean {
  return Boolean(process.env["LOVABLE_API_KEY"] && process.env["PAYSTACK_CONNECTION_KEY"]);
}

async function paystack(path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["PAYSTACK_CONNECTION_KEY"];
  if (!lovableKey || !connectionKey) throw new BillingError("Payments aren't connected yet.");
  const response = await fetch(`${GATEWAY_URL}/${path}`, {
    method: init.method ?? "GET",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = z.object({ status: z.boolean(), message: z.string().optional(), code: z.string().optional(), data: z.unknown() }).safeParse(payload);
  if (!response.ok || !parsed.success || !parsed.data.status) {
    const message = parsed.success ? parsed.data.message : "no response body";
    console.error(`Paystack ${path} failed [${response.status}]: ${message ?? ""}`);
    throw new PaystackError(parsed.success ? parsed.data.code : undefined, `Paystack ${path} failed [${response.status}]`);
  }
  return parsed.data.data;
}

const customerSchema = z.object({ id: z.number(), customer_code: z.string() });
const transactionSchema = z.object({
  id: z.number(),
  status: z.string(),
  reference: z.string(),
  amount: z.number(),
  currency: z.string(),
  domain: z.string().optional(),
  fees: z.number().nullish(),
  channel: z.string().nullish(),
  paid_at: z.string().nullish(),
  customer: customerSchema,
});
const subscriptionSchema = z.object({
  subscription_code: z.string(),
  status: z.string(),
  domain: z.string().optional(),
  email_token: z.string().nullish(),
  next_payment_date: z.string().nullish(),
  customer: z.object({ customer_code: z.string() }),
  plan: z.object({ plan_code: z.string() }).nullish(),
});

function modeOf(domain: string | undefined): "test" | "live" {
  // Anything Paystack does not explicitly call live is treated as test, so it can never unlock a plan.
  return domain === "live" ? "live" : "test";
}

function asInterval(value: string | null): BillingInterval {
  return value === "yearly" ? "yearly" : "monthly";
}

/** Accepts only the app's own hosts; anything else falls back to the published app. */
export function returnOrigin(browserOrigin: string): string {
  if (!URL.canParse(browserOrigin)) return PUBLISHED_URL;
  const { protocol, hostname, origin } = new URL(browserOrigin);
  const projectId = process.env["__LOVABLE_PROJECT_ID"] ?? "";
  const publishedHost = new URL(PUBLISHED_URL).hostname;
  const appDomain = publishedHost.split(".").slice(1).join(".").replaceAll(".", "\\.");
  const previewHost = new RegExp(`^id-preview(-[a-z0-9]+)?--${projectId}(\\.[a-z0-9-]+)?\\.${appDomain}$`);
  const ownHost =
    (projectId !== "" && previewHost.test(hostname)) || hostname === publishedHost || APP_HOSTS.includes(hostname);
  return protocol === "https:" && ownHost ? origin : PUBLISHED_URL;
}

export async function getPaymentMode(): Promise<PaymentMode> {
  const { data } = await supabaseAdmin.from("billing_settings").select("payment_mode").maybeSingle();
  return isPaymentMode(data?.payment_mode) ? data.payment_mode : "off";
}

type PriceRow = {
  id: string;
  plan: string;
  currency: string;
  billing_interval: string;
  amount_subunits: number;
  provider_plan_code: string | null;
  provider_plan_code_live: string | null;
};

/** Paystack keeps separate plans for test and live, so each mode has its own stored plan code. */
async function ensurePlanCode(price: PriceRow, mode: "test" | "live"): Promise<string> {
  const existing = mode === "live" ? price.provider_plan_code_live : price.provider_plan_code;
  if (existing) return existing;
  const created = z.object({ plan_code: z.string() }).parse(
    await paystack("plan", {
      method: "POST",
      body: {
        name: `EVENORA ${price.plan} (${price.billing_interval})`,
        interval: price.billing_interval === "yearly" ? "annually" : "monthly",
        amount: price.amount_subunits,
        currency: price.currency,
      },
    }),
  );
  const patch = mode === "live" ? { provider_plan_code_live: created.plan_code } : { provider_plan_code: created.plan_code };
  await supabaseAdmin.from("plan_prices").update(patch).eq("id", price.id);
  return created.plan_code;
}

export async function startCheckout(input: {
  userId: string;
  email: string;
  isOwner: boolean;
  plan: string;
  interval: BillingInterval;
  currency: string;
  origin: string;
  displayCurrency?: string | undefined;
}): Promise<{ url: string }> {
  const mode = await getPaymentMode();
  if (mode === "off") throw new BillingError("Paid plans aren't open yet.");
  if (mode === "test" && !input.isOwner) throw new BillingError("Paid plans aren't open yet.");
  if (!paystackConfigured()) throw new BillingError("Payments aren't connected yet.");

  const { data: price } = await supabaseAdmin
    .from("plan_prices")
    .select("id, plan, currency, billing_interval, amount_subunits, provider_plan_code, provider_plan_code_live")
    .eq("plan", input.plan)
    .eq("currency", input.currency)
    .eq("billing_interval", input.interval)
    .eq("active", true)
    .maybeSingle();
  if (!price) throw new BillingError("That plan isn't available in this currency.");

  // Only a currency Paystack has confirmed for this business may be charged.
  const { data: confirmed } = await supabaseAdmin
    .from("provider_currencies")
    .select("status")
    .eq("provider", "paystack")
    .eq("currency", price.currency)
    .maybeSingle();
  if (confirmed?.status !== "available") throw new BillingError(`We can't take payments in ${price.currency} yet. Please choose another currency.`);

  // What the person was looking at, when it differs from the currency they are charged in.
  let display: { display_currency: string; display_amount_subunits: number } | null = null;
  if (input.displayCurrency && input.displayCurrency !== price.currency) {
    const { data: rates } = await supabaseAdmin.from("fx_rates").select("currency, rate").in("currency", [price.currency, input.displayCurrency]);
    const from = rates?.find((r) => r.currency === price.currency);
    const to = rates?.find((r) => r.currency === input.displayCurrency);
    if (from && to) {
      display = {
        display_currency: input.displayCurrency,
        display_amount_subunits: convertSubunits(price.amount_subunits, Number(from.rate), Number(to.rate)),
      };
    }
  }

  const planCode = await ensurePlanCode(price, mode);
  const reference = `evn-${crypto.randomUUID()}`;
  const { error: insertError } = await supabaseAdmin.from("payments").insert({
    user_id: input.userId,
    reference,
    plan: price.plan,
    billing_interval: price.billing_interval,
    currency: price.currency,
    amount_subunits: price.amount_subunits,
    status: "pending",
    ...(display ?? {}),
  });
  if (insertError) throw new Error(`payments insert failed: ${insertError.message}`);

  try {
    const data = z.object({ authorization_url: z.string().url() }).parse(
      await paystack("transaction/initialize", {
        method: "POST",
        body: {
          email: input.email,
          amount: price.amount_subunits,
          currency: price.currency,
          plan: planCode,
          reference,
          callback_url: `${returnOrigin(input.origin)}/billing`,
          metadata: { user_id: input.userId, plan: price.plan, interval: price.billing_interval },
        },
      }),
    );
    await supabaseAdmin.from("payments").update({ checkout_url: data.authorization_url }).eq("reference", reference);
    return { url: data.authorization_url };
  } catch (error) {
    await supabaseAdmin.from("payments").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
    if (error instanceof PaystackError && error.code === "unsupported_currency") {
      await supabaseAdmin
        .from("provider_currencies")
        .upsert({ provider: "paystack", currency: price.currency, status: "rejected", checked_at: new Date().toISOString() });
      throw new BillingError(`We can't take payments in ${price.currency} yet. Please choose another currency.`);
    }
    throw error;
  }
}

async function findSubscriptionCode(customerCode: string, planCode: string | null): Promise<z.infer<typeof subscriptionSchema> | null> {
  const customer = z
    .object({ subscriptions: z.array(z.object({ subscription_code: z.string(), status: z.string() })).optional() })
    .safeParse(await paystack(`customer/${encodeURIComponent(customerCode)}`));
  if (!customer.success) return null;
  for (const candidate of customer.data.subscriptions ?? []) {
    if (candidate.status !== "active" && candidate.status !== "non-renewing") continue;
    const full = subscriptionSchema.safeParse(await paystack(`subscription/${encodeURIComponent(candidate.subscription_code)}`));
    if (!full.success) continue;
    if (planCode && full.data.plan?.plan_code !== planCode) continue;
    return full.data;
  }
  return null;
}

async function disableSubscription(code: string): Promise<void> {
  const sub = subscriptionSchema.parse(await paystack(`subscription/${encodeURIComponent(code)}`));
  if (sub.status !== "active") return;
  await paystack("subscription/disable", { method: "POST", body: { code, token: sub.email_token } });
}

export type ConfirmResult = { state: "paid" | "pending" | "failed" | "unknown"; mode: "test" | "live" | null };

/**
 * The single place a checkout becomes a subscription. Called by the return page (through a server
 * function) and by the webhook; both only pass a reference, which is then verified with Paystack.
 */
export async function confirmPayment(reference: string, ownerUserId?: string): Promise<ConfirmResult> {
  const { data: payment } = await supabaseAdmin.from("payments").select("*").eq("reference", reference).maybeSingle();
  if (!payment || !payment.user_id) return { state: "unknown", mode: null };
  if (ownerUserId && payment.user_id !== ownerUserId) return { state: "unknown", mode: null };
  if (payment.status === "paid") return { state: "paid", mode: payment.mode === "live" ? "live" : "test" };

  const tx = transactionSchema.parse(await paystack(`transaction/verify/${encodeURIComponent(reference)}`));
  const genuine =
    tx.status === "success" && tx.amount === payment.amount_subunits && tx.currency === payment.currency;
  if (!genuine) {
    if (tx.status === "failed" || tx.status === "reversed") {
      await supabaseAdmin.from("payments").update({ status: "failed" }).eq("id", payment.id).eq("status", "pending");
      return { state: "failed", mode: null };
    }
    return { state: "pending", mode: null };
  }

  const mode = modeOf(tx.domain);
  const paidAt = tx.paid_at ? new Date(tx.paid_at) : new Date();
  // Guarded on the old status so two confirmations (return page + webhook) apply the payment once.
  const { data: claimed } = await supabaseAdmin
    .from("payments")
    .update({
      status: "paid",
      mode,
      fees_subunits: tx.fees ?? null,
      provider_transaction_id: String(tx.id),
      channel: tx.channel ?? null,
      paid_at: paidAt.toISOString(),
      checkout_url: null,
    })
    .eq("id", payment.id)
    .neq("status", "paid")
    .select("id");
  if (!claimed || claimed.length === 0) return { state: "paid", mode };

  const { data: previous } = await supabaseAdmin
    .from("subscription_entitlements")
    .select("*")
    .eq("user_id", payment.user_id)
    .maybeSingle();

  // A test payment must never replace a real, live subscription.
  const previousIsLivePaid =
    previous && previous.mode === "live" && previous.plan !== "free" && previous.status !== "expired";
  if (mode === "test" && previousIsLivePaid) return { state: "paid", mode };

  const interval = asInterval(payment.billing_interval);
  const { data: price } = await supabaseAdmin
    .from("plan_prices")
    .select("provider_plan_code, provider_plan_code_live")
    .eq("plan", payment.plan)
    .eq("currency", payment.currency)
    .eq("billing_interval", payment.billing_interval)
    .maybeSingle();
  const planCode = (mode === "live" ? price?.provider_plan_code_live : price?.provider_plan_code) ?? null;

  let subscriptionCode: string | null = null;
  let periodEnd = nextPeriodEnd(paidAt, interval).toISOString();
  try {
    const sub = await findSubscriptionCode(tx.customer.customer_code, planCode);
    if (sub) {
      subscriptionCode = sub.subscription_code;
      if (sub.next_payment_date) periodEnd = new Date(sub.next_payment_date).toISOString();
    }
  } catch (error) {
    console.error("subscription lookup after payment failed", error);
  }

  const { error: upsertError } = await supabaseAdmin.from("subscription_entitlements").upsert({
    user_id: payment.user_id,
    plan: payment.plan,
    status: "active",
    mode,
    provider: "paystack",
    provider_customer_id: tx.customer.customer_code,
    provider_subscription_id: subscriptionCode,
    billing_interval: interval,
    currency: payment.currency,
    amount_subunits: payment.amount_subunits,
    current_period_end: periodEnd,
    cancelled_at: null,
    updated_at: new Date().toISOString(),
  });
  if (upsertError) throw new Error(`entitlement update failed: ${upsertError.message}`);

  // Changing plan: stop the old subscription so the person is not billed twice.
  const oldCode = previous?.provider_subscription_id;
  if (oldCode && oldCode !== subscriptionCode && previous?.mode === mode) {
    try {
      await disableSubscription(oldCode);
    } catch (error) {
      console.error("could not stop the previous subscription", error);
    }
  }
  return { state: "paid", mode };
}

/** A renewal charge Paystack made on its own: the reference is new to us, the customer is not. */
export async function recordRenewal(reference: string): Promise<void> {
  const tx = transactionSchema.parse(await paystack(`transaction/verify/${encodeURIComponent(reference)}`));
  if (tx.status !== "success") return;
  const { data: ent } = await supabaseAdmin
    .from("subscription_entitlements")
    .select("*")
    .eq("provider_customer_id", tx.customer.customer_code)
    .maybeSingle();
  if (!ent || ent.plan === "free" || !ent.billing_interval) return;
  const mode = modeOf(tx.domain);
  if (mode !== ent.mode) return;
  const paidAt = tx.paid_at ? new Date(tx.paid_at) : new Date();
  const { error } = await supabaseAdmin.from("payments").insert({
    user_id: ent.user_id,
    reference: tx.reference,
    plan: ent.plan,
    billing_interval: ent.billing_interval,
    currency: tx.currency,
    amount_subunits: tx.amount,
    fees_subunits: tx.fees ?? null,
    status: "paid",
    kind: "renewal",
    mode,
    channel: tx.channel ?? null,
    provider_transaction_id: String(tx.id),
    paid_at: paidAt.toISOString(),
  });
  if (error) return; // already recorded (unique reference)
  await supabaseAdmin
    .from("subscription_entitlements")
    .update({
      status: ent.status === "cancelled" ? "cancelled" : "active",
      current_period_end: nextPeriodEnd(paidAt, asInterval(ent.billing_interval)).toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", ent.user_id);
}

/** Reads a subscription back from Paystack and mirrors its state. `paymentFailed` marks it past due. */
export async function syncSubscription(code: string, paymentFailed = false): Promise<void> {
  const sub = subscriptionSchema.parse(await paystack(`subscription/${encodeURIComponent(code)}`));
  const { data: ent } = await supabaseAdmin
    .from("subscription_entitlements")
    .select("*")
    .eq("provider_customer_id", sub.customer.customer_code)
    .maybeSingle();
  if (!ent || ent.plan === "free") return;
  if (modeOf(sub.domain) !== ent.mode) return;
  // Ignore events about a subscription this person has already replaced.
  if (ent.provider_subscription_id && ent.provider_subscription_id !== code) return;

  const periodEnd = sub.next_payment_date ? new Date(sub.next_payment_date).toISOString() : ent.current_period_end;
  const stillPaidFor = periodEnd !== null && new Date(periodEnd).getTime() > Date.now();
  let status: string;
  if (sub.status === "active") status = paymentFailed ? "past_due" : "active";
  else if (sub.status === "non-renewing") status = "cancelled";
  else if (sub.status === "attention") status = "past_due";
  else status = stillPaidFor ? "cancelled" : "expired";

  await supabaseAdmin
    .from("subscription_entitlements")
    .update({
      status,
      provider_subscription_id: code,
      current_period_end: periodEnd,
      cancelled_at: status === "cancelled" ? (ent.cancelled_at ?? new Date().toISOString()) : status === "active" ? null : ent.cancelled_at,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", ent.user_id);
}

/** Stops renewal. The person keeps their plan until the period they paid for ends. */
export async function cancelSubscription(userId: string): Promise<void> {
  const { data: ent } = await supabaseAdmin
    .from("subscription_entitlements")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (!ent || ent.plan === "free" || !ent.provider_customer_id) throw new BillingError("You don't have a paid plan to cancel.");
  if (ent.status === "cancelled" || ent.status === "expired") return;
  if (!paystackConfigured()) throw new BillingError("Payments aren't connected yet.");

  let code = ent.provider_subscription_id;
  if (!code) code = (await findSubscriptionCode(ent.provider_customer_id, null))?.subscription_code ?? null;
  if (!code) throw new BillingError("Your subscription is still being set up. Please try again in a few minutes.");
  await disableSubscription(code);
  await supabaseAdmin
    .from("subscription_entitlements")
    .update({
      status: "cancelled",
      provider_subscription_id: code,
      cancelled_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", userId);
}

export async function paymentKnown(reference: string): Promise<boolean> {
  const { data } = await supabaseAdmin.from("payments").select("id").eq("reference", reference).maybeSingle();
  return Boolean(data);
}

/** Every currency Paystack offers in any country it serves, read from Paystack itself. */
async function listPaystackCurrencies(): Promise<string[]> {
  const countries = z
    .array(
      z
        .object({
          default_currency_code: z.string().nullish(),
          relationships: z.object({ currency: z.object({ data: z.array(z.string()).nullish() }).nullish() }).nullish(),
        })
        .passthrough(),
    )
    .parse(await paystack("country"));
  const codes = new Set<string>();
  for (const c of countries) {
    for (const code of [c.default_currency_code, ...(c.relationships?.currency?.data ?? [])]) {
      if (code && /^[A-Z]{3}$/.test(code)) codes.add(code);
    }
  }
  return [...codes].sort();
}

/**
 * Owner action. Reads Paystack's currency list, then asks Paystack to open (never pay) a checkout in
 * each one to learn which currencies this business can really charge. Only those become chargeable.
 * Each check leaves one unpaid, abandoned transaction in the Paystack account.
 */
export async function checkPaystackCurrencies(ownerEmail: string): Promise<{ available: string[]; rejected: string[]; unknown: string[] }> {
  if (!paystackConfigured()) throw new BillingError("Payments aren't connected yet.");
  const listed = await listPaystackCurrencies();
  const { data: settings } = await supabaseAdmin.from("billing_settings").select("base_currency").maybeSingle();
  const base = settings?.base_currency ?? "NGN";
  const [{ data: rateRows }, { data: basePrices }] = await Promise.all([
    supabaseAdmin.from("fx_rates").select("currency, rate").limit(1000),
    supabaseAdmin.from("plan_prices").select("amount_subunits").eq("currency", base).eq("source", "set").order("amount_subunits", { ascending: false }).limit(1),
  ]);
  const rates = new Map((rateRows ?? []).map((r) => [r.currency, Number(r.rate)]));
  const sample = basePrices?.[0]?.amount_subunits;
  const baseRate = rates.get(base);
  const result = { available: [] as string[], rejected: [] as string[], unknown: [] as string[] };
  for (const currency of listed) {
    const rate = rates.get(currency);
    let status: "listed" | "available" | "rejected" = "listed";
    if (sample && baseRate && rate) {
      try {
        await paystack("transaction/initialize", {
          method: "POST",
          body: {
            email: ownerEmail,
            amount: convertSubunits(sample, baseRate, rate),
            currency,
            reference: `evn-check-${crypto.randomUUID()}`,
            metadata: { purpose: "currency check, never paid" },
          },
        });
        status = "available";
      } catch (error) {
        if (error instanceof PaystackError && error.code === "unsupported_currency") status = "rejected";
      }
    }
    (status === "available" ? result.available : status === "rejected" ? result.rejected : result.unknown).push(currency);
    await supabaseAdmin
      .from("provider_currencies")
      .upsert({ provider: "paystack", currency, status, checked_at: new Date().toISOString() });
  }
  return result;
}
