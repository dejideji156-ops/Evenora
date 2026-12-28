import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type BillingResult<T> = ({ ok: true } & T) | { ok: false; message: string };

const GENERIC = "Something went wrong with billing. Please try again.";

// Only messages written for people (BillingError) leave the server; everything else is logged.
async function safely<T>(run: () => Promise<T>): Promise<BillingResult<T>> {
  const { BillingError } = await import("@/lib/paystack.server");
  try {
    return { ok: true, ...(await run()) };
  } catch (error) {
    if (error instanceof BillingError) return { ok: false, message: error.message };
    console.error("billing error", error);
    return { ok: false, message: GENERIC };
  }
}

export const startCheckoutFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        plan: z.enum(["plus", "family", "pro"]),
        interval: z.enum(["monthly", "yearly"]),
        currency: z.string().regex(/^[A-Z]{3}$/),
        origin: z.string().max(200),
        displayCurrency: z.string().regex(/^[A-Z]{3}$/).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) =>
    safely(async () => {
      const { startCheckout, BillingError } = await import("@/lib/paystack.server");
      const { data: isOwner } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
      const email = context.claims["email"];
      if (typeof email !== "string" || !email) throw new BillingError("Your account needs a verified email address.");
      return startCheckout({ userId: context.userId, email, isOwner: isOwner === true, ...data });
    }),
  );

export const verifyCheckoutFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ reference: z.string().min(4).max(100).regex(/^[A-Za-z0-9.=_-]+$/) }).parse(input))
  .handler(async ({ data, context }) =>
    safely(async () => {
      const { confirmPayment } = await import("@/lib/paystack.server");
      return confirmPayment(data.reference, context.userId);
    }),
  );

export const cancelSubscriptionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) =>
    safely(async () => {
      const { cancelSubscription } = await import("@/lib/paystack.server");
      await cancelSubscription(context.userId);
      return {};
    }),
  );

/** Owner-only: whether a Paystack account is connected on the server. Never returns any key. */
export const paystackStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: isOwner } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (isOwner !== true) throw new Error("Forbidden");
    const { paystackConfigured } = await import("@/lib/paystack.server");
    return { connected: paystackConfigured() };
  });

async function requireOwner(context: { supabase: { rpc: (fn: "has_role", args: { _user_id: string; _role: "admin" }) => PromiseLike<{ data: boolean | null }> }; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (data !== true) throw new Error("Forbidden");
}

/** Exchange rates, the currencies that can really be charged, and a suggestion from the person's location. */
export const currencyOverviewFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ region: z.string().regex(/^[A-Za-z]{2}$/).optional() }).parse(input))
  .handler(async ({ data }) =>
    safely(async () => {
      const { currencyOverview } = await import("@/lib/currency.server");
      return currencyOverview(data.region);
    }),
  );

/** Owner-only: ask Paystack which currencies this business can charge, then price them. */
export const checkCurrenciesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOwner(context);
    return safely(async () => {
      const { checkPaystackCurrencies, BillingError } = await import("@/lib/paystack.server");
      const { refreshRates, ensureConvertedPrices } = await import("@/lib/currency.server");
      const email = context.claims["email"];
      if (typeof email !== "string" || !email) throw new BillingError("Your account needs a verified email address.");
      await refreshRates();
      const result = await checkPaystackCurrencies(email);
      await ensureConvertedPrices();
      return result;
    });
  });

/** Owner-only: recalculate converted prices from today's exchange rates. Prices the owner set stay as they are. */
export const recalculatePricesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireOwner(context);
    return safely(async () => {
      const { refreshRates, ensureConvertedPrices } = await import("@/lib/currency.server");
      await refreshRates(true);
      return { changed: await ensureConvertedPrices(true) };
    });
  });
