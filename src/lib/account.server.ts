// Server-only account removal. Load inside a handler with `await import("@/lib/account.server")`.
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "evenora-private";

async function removeFolder(prefix: string): Promise<void> {
  for (let round = 0; round < 50; round++) {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).list(prefix, { limit: 1000 });
    if (error || !data || data.length === 0) return;
    const files: string[] = [];
    for (const entry of data) {
      if (entry.id === null) await removeFolder(`${prefix}/${entry.name}`);
      else files.push(`${prefix}/${entry.name}`);
    }
    if (files.length === 0) return;
    const { error: removeError } = await supabaseAdmin.storage.from(BUCKET).remove(files);
    if (removeError) throw new Error(`file removal failed: ${removeError.message}`);
  }
}

/** Deletes everything belonging to one person, then the sign-in itself. */
export async function deleteUserAccount(userId: string): Promise<void> {
  const { data: ent } = await supabaseAdmin
    .from("subscription_entitlements")
    .select("plan, status")
    .eq("user_id", userId)
    .maybeSingle();
  if (ent && ent.plan !== "free" && (ent.status === "active" || ent.status === "past_due" || ent.status === "trialing")) {
    // Stop future charges first; if that fails the account is kept so nobody is billed for a deleted account.
    const { cancelSubscription } = await import("@/lib/paystack.server");
    await cancelSubscription(userId);
  }

  await removeFolder(userId);

  const steps = [
    supabaseAdmin.from("reminders").delete().eq("user_id", userId),
    supabaseAdmin.from("documents").delete().eq("user_id", userId),
    supabaseAdmin.from("life_items").delete().eq("user_id", userId),
    supabaseAdmin.from("integration_connections").delete().eq("user_id", userId),
    supabaseAdmin.from("household_members").delete().eq("user_id", userId),
    supabaseAdmin.from("households").delete().eq("owner_id", userId),
    supabaseAdmin.from("audit_events").delete().eq("actor_id", userId),
    supabaseAdmin.from("subscription_entitlements").delete().eq("user_id", userId),
    // Payment records are kept for the business's accounts, but no longer point at a person.
    supabaseAdmin.from("payments").update({ user_id: null, checkout_url: null }).eq("user_id", userId),
  ];
  for (const step of steps) {
    const { error } = await step;
    if (error) throw new Error(`account data removal failed: ${error.message}`);
  }

  const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);
  if (error) throw new Error(`sign-in removal failed: ${error.message}`);
}
