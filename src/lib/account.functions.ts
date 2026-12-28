import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Everything stored about the signed-in person, read with their own access rights. */
export const exportMyDataFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const own = async (table: "life_items" | "reminders" | "documents" | "integration_connections") => {
      const { data, error } = await supabase.from(table).select("*").eq("user_id", userId).limit(10000);
      if (error) throw new Error("export failed");
      return data;
    };
    const [profile, entitlement, payments, households, memberships] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase
        .from("subscription_entitlements")
        .select("plan, status, mode, billing_interval, currency, amount_subunits, current_period_end, cancelled_at")
        .eq("user_id", userId)
        .maybeSingle(),
      supabase
        .from("payments")
        .select("reference, plan, billing_interval, currency, amount_subunits, status, mode, kind, paid_at, created_at")
        .eq("user_id", userId)
        .limit(10000),
      supabase.from("households").select("*").eq("owner_id", userId).limit(1000),
      supabase.from("household_members").select("*").eq("user_id", userId).limit(1000),
    ]);
    const email = context.claims["email"];
    return {
      exported_at: new Date().toISOString(),
      account: { id: userId, email: typeof email === "string" ? email : null },
      profile: profile.data,
      subscription: entitlement.data,
      payments: payments.data ?? [],
      life_items: await own("life_items"),
      reminders: await own("reminders"),
      documents: await own("documents"),
      integration_connections: await own("integration_connections"),
      households: households.data ?? [],
      household_memberships: memberships.data ?? [],
    };
  });

export const deleteMyAccountFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ confirm: z.literal("DELETE") }).parse(input))
  .handler(async ({ context }): Promise<{ ok: true } | { ok: false; message: string }> => {
    try {
      const { deleteUserAccount } = await import("@/lib/account.server");
      await deleteUserAccount(context.userId);
      return { ok: true };
    } catch (error) {
      console.error("account deletion failed", error);
      const { BillingError } = await import("@/lib/paystack.server");
      return {
        ok: false,
        message:
          error instanceof BillingError
            ? `We couldn't stop your subscription, so your account was not deleted. ${error.message}`
            : "We couldn't finish deleting your account. Please try again.",
      };
    }
  });
