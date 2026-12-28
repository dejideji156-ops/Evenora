import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

// Paystack calls this address. The body is treated only as a hint: every event is read back from
// Paystack before anything changes, so a forged request cannot activate or alter a subscription.
const bodySchema = z.object({
  event: z.string().max(100),
  data: z
    .object({
      reference: z.string().max(200).optional(),
      subscription_code: z.string().max(200).optional(),
      subscription: z.object({ subscription_code: z.string().max(200).optional() }).nullish(),
    })
    .passthrough(),
});

export const Route = createFileRoute("/api/public/paystack-webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const ok = () => new Response("ok", { status: 200 });
        const raw = await request.text();
        if (raw.length > 200_000) return ok();
        let json: unknown;
        try {
          json = JSON.parse(raw);
        } catch {
          return ok();
        }
        const parsed = bodySchema.safeParse(json);
        if (!parsed.success) return ok();
        const { event, data } = parsed.data;

        try {
          const billing = await import("@/lib/paystack.server");
          if (!billing.paystackConfigured()) return ok();
          const subscriptionCode = data.subscription_code ?? data.subscription?.subscription_code;
          if (event === "charge.success" && data.reference) {
            if (await billing.paymentKnown(data.reference)) await billing.confirmPayment(data.reference);
            else await billing.recordRenewal(data.reference);
          } else if (
            (event === "subscription.create" || event === "subscription.not_renew" || event === "subscription.disable") &&
            subscriptionCode
          ) {
            await billing.syncSubscription(subscriptionCode);
          } else if (event === "invoice.payment_failed" && subscriptionCode) {
            await billing.syncSubscription(subscriptionCode, true);
          }
        } catch (error) {
          // Answer 200 anyway: the return page and the next event both re-check with Paystack.
          console.error("paystack webhook handling failed", error);
        }
        return ok();
      },
    },
  },
});
