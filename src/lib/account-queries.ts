import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { isPaymentMode, type PaymentMode } from "@/lib/plans";

export const profileQuery = (userId: string) =>
  queryOptions({
    queryKey: ["profile", userId],
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const isOwnerQuery = (userId: string) =>
  queryOptions({
    queryKey: ["is_owner", userId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
      if (error) throw error;
      return data === true;
    },
    staleTime: 60_000,
  });

export const entitlementQuery = (userId: string) =>
  queryOptions({
    queryKey: ["entitlement", userId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscription_entitlements")
        .select("plan, status, mode, billing_interval, currency, amount_subunits, current_period_end, cancelled_at")
        .eq("user_id", userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

export const paymentModeQuery = queryOptions({
  queryKey: ["payment_mode"],
  queryFn: async (): Promise<PaymentMode> => {
    const { data, error } = await supabase.from("billing_settings").select("payment_mode").maybeSingle();
    if (error) throw error;
    return isPaymentMode(data?.payment_mode) ? data.payment_mode : "off";
  },
});
