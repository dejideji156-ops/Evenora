import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { entitlementQuery, isOwnerQuery, paymentModeQuery } from "@/lib/account-queries";
import { cancelSubscriptionFn, currencyOverviewFn, startCheckoutFn, verifyCheckoutFn } from "@/lib/billing.functions";
import {
  canStartCheckout, chargeCurrencyFor, convertSubunits, effectivePlan, formatMoney, isPlanId, monthlyRecordWindow, planIds, type BillingInterval, type PlanId,
} from "@/lib/plans";
import { currencyLabel } from "@/lib/profile-options";

const CURRENCY_KEY = "ev-billing-currency";

export const Route = createFileRoute("/_authenticated/billing")({
  validateSearch: (search: Record<string, unknown>): { reference?: string } => {
    const ref = search["reference"] ?? search["trxref"];
    return typeof ref === "string" && /^[A-Za-z0-9.=_-]{4,100}$/.test(ref) ? { reference: ref } : {};
  },
  head: () => ({
    meta: [
      { title: "Plan & billing — EVENORA" },
      { name: "description", content: "Your EVENORA plan, renewal date and payment history." },
      { property: "og:title", content: "Plan & billing — EVENORA" },
      { property: "og:description", content: "Your EVENORA plan, renewal date and payment history." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Billing,
});

const dateText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—");

function Billing() {
  const { user } = Route.useRouteContext();
  const { reference } = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const startCheckout = useServerFn(startCheckoutFn);
  const verifyCheckout = useServerFn(verifyCheckoutFn);
  const cancelSubscription = useServerFn(cancelSubscriptionFn);
  const currencyOverview = useServerFn(currencyOverviewFn);

  const [interval, setIntervalChoice] = useState<BillingInterval>("monthly");
  const [currencyChoice, setCurrencyChoice] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");

  const entitlement = useQuery(entitlementQuery(user.id));
  const mode = useQuery(paymentModeQuery);
  const owner = useQuery(isOwnerQuery(user.id));
  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: async () => {
      const { data, error } = await supabase.from("plans").select("plan, name, tagline, record_limit, sort_order").order("sort_order");
      if (error) throw error;
      return data;
    },
  });
  // Exchange rates, the currencies a payment service has confirmed, and a suggestion from location.
  const overview = useQuery({
    queryKey: ["currency_overview"],
    queryFn: async () => {
      let region: string | undefined;
      try {
        region = new Intl.Locale(navigator.language).maximize().region;
      } catch {
        region = undefined;
      }
      const result = await currencyOverview({ data: region ? { region } : {} });
      if (!result.ok) throw new Error(result.message);
      return result;
    },
    staleTime: 10 * 60_000,
  });
  const prices = useQuery({
    queryKey: ["plan_prices"],
    enabled: !overview.isPending,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("plan_prices")
        .select("plan, currency, billing_interval, amount_subunits")
        .eq("active", true)
        .limit(500);
      if (error) throw error;
      return data;
    },
  });
  const payments = useQuery({
    queryKey: ["payments", user.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payments")
        .select("id, created_at, paid_at, plan, billing_interval, currency, amount_subunits, status, mode, kind")
        .eq("user_id", user.id)
        .neq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
  const ent = entitlement.data ?? null;
  const current = effectivePlan(ent);
  const recordCount = useQuery({
    queryKey: ["life_items_count", user.id, current],
    queryFn: async () => {
      let request = supabase.from("life_items").select("id", { count: "exact", head: true });
      if (current === "free") {
        const { start, end } = monthlyRecordWindow();
        request = request.gte("created_at", start).lt("created_at", end);
      }
      const { count, error } = await request;
      if (error) throw error;
      return count ?? 0;
    },
  });

  // Returning from Paystack: ask the server to confirm with Paystack. The address alone proves nothing.
  const checked = useRef<string | null>(null);
  useEffect(() => {
    if (!reference || checked.current === reference) return;
    checked.current = reference;
    void (async () => {
      setNote("Checking your payment with Paystack…");
      try {
        const result = await verifyCheckout({ data: { reference } });
        if (!result.ok) setNote(result.message);
        else if (result.state === "paid" && result.mode === "live") setNote("Payment confirmed. Your plan is active.");
        else if (result.state === "paid") setNote("Test payment confirmed. No money was taken, and your account stays on Free.");
        else if (result.state === "failed") setNote("That payment didn't go through. You haven't been charged.");
        else if (result.state === "pending") setNote("Paystack hasn't confirmed this payment yet. Your plan updates as soon as it does.");
        else setNote("We couldn't find that payment.");
      } catch {
        setNote("We couldn't check that payment. Please refresh in a moment.");
      }
      await queryClient.invalidateQueries({ queryKey: ["entitlement", user.id] });
      await queryClient.invalidateQueries({ queryKey: ["payments", user.id] });
      await navigate({ to: "/billing", search: {}, replace: true });
    })();
  }, [reference, verifyCheckout, queryClient, navigate, user.id]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_KEY);
      if (saved && /^[A-Z]{3}$/.test(saved)) setCurrencyChoice(saved);
    } catch {
      // storage unavailable: fall back to the suggestion
    }
  }, []);
  function pickCurrency(code: string) {
    setCurrencyChoice(code);
    try {
      window.localStorage.setItem(CURRENCY_KEY, code);
    } catch {
      // not remembered, still applied
    }
  }

  const paymentMode = mode.data ?? "off";
  const isOwner = owner.data === true;
  const checkoutOpen = canStartCheckout(paymentMode, isOwner);
  const hasTestSubscription = ent !== null && ent.plan !== "free" && ent.mode === "test" && ent.status === "active";
  const subscribedPlan: PlanId = hasTestSubscription && isPlanId(ent.plan) ? ent.plan : current;

  const base = overview.data?.base ?? "NGN";
  const rates = overview.data?.rates;
  const chargeable = overview.data?.chargeable ?? [];
  const suggested = overview.data?.suggested ?? null;
  const currencies = useMemo(
    () =>
      [...new Set([...Object.keys(rates ?? {}), base])]
        .map((code) => ({ code, label: currencyLabel(code) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [rates, base],
  );
  const known = (code: string | null) => code !== null && currencies.some((c) => c.code === code);
  // The person's own pick wins; otherwise their local currency; otherwise the base currency.
  const currency = known(currencyChoice) && currencyChoice ? currencyChoice : known(suggested) && suggested ? suggested : base;
  // Charged only in a currency a payment service has confirmed. Null until one is confirmed.
  const chargeCurrency = chargeCurrencyFor(currency, chargeable, ["USD", base]);
  const priceCurrency = chargeCurrency ?? base;
  const isEstimate = currency !== priceCurrency;
  const priceFor = (plan: string) =>
    (prices.data ?? []).find((p) => p.plan === plan && p.currency === priceCurrency && p.billing_interval === interval);
  const shown = (amountSubunits: number) => {
    const from = rates?.[priceCurrency];
    const to = rates?.[currency];
    if (!isEstimate || !from || !to) return formatMoney(amountSubunits, priceCurrency);
    return `≈ ${formatMoney(convertSubunits(amountSubunits, from, to), currency)}`;
  };
  const planName = (id: string) => (plans.data ?? []).find((p) => p.plan === id)?.name ?? id;
  const freeLimit = (plans.data ?? []).find((p) => p.plan === current)?.record_limit ?? null;

  async function choose(plan: "plus" | "family" | "pro") {
    setBusy(plan);
    setNote("");
    try {
      if (!chargeCurrency) {
        setNote("Payments aren't open in any currency yet.");
        setBusy("");
        return;
      }
      const result = await startCheckout({
        data: { plan, interval, currency: chargeCurrency, displayCurrency: currency, origin: window.location.origin },
      });
      if (result.ok) {
        window.location.assign(result.url);
        return;
      }
      setNote(result.message);
    } catch {
      setNote("We couldn't start the payment. Please try again.");
    }
    setBusy("");
  }

  async function cancel() {
    if (!window.confirm("Stop your plan from renewing? You keep it until the end of the period you've paid for.")) return;
    setBusy("cancel");
    setNote("");
    try {
      const result = await cancelSubscription();
      setNote(result.ok ? "Your plan won't renew. You keep it until the end of the paid period." : result.message);
    } catch {
      setNote("We couldn't cancel just now. Please try again.");
    }
    await queryClient.invalidateQueries({ queryKey: ["entitlement", user.id] });
    setBusy("");
  }

  const canCancel = ent !== null && ent.plan !== "free" && (ent.status === "active" || ent.status === "past_due");

  return (
    <AppShell crumb="Plan & billing" activePage="billing">
      <div className="ev-welcome-row">
        <div>
          <p className="ev-eyebrow">YOUR PLAN</p>
          <h1>Plan &amp; billing</h1>
          <p className="ev-muted">See your plan, change it, and review your payments.</p>
        </div>
      </div>

      <div className="ev-page-stack">
        {note && (
          <div className="ev-notice ev-inline-notice" style={{ margin: 0 }}>
            <span>{note}</span>
            <button onClick={() => setNote("")} aria-label="Dismiss">
              ×
            </button>
          </div>
        )}

        {paymentMode === "off" && (
          <div className="ev-banner">
            <b>Paid plans aren't open yet</b>
            Everyone is on the Free plan for now. Nothing can be charged until payments open.
          </div>
        )}
        {paymentMode === "test" && isOwner && (
          <div className="ev-banner ev-test">
            <b>Test Mode</b>
            Payments go through Paystack's test environment. No real money moves, and a test payment never unlocks a paid plan. Only owners can see and use this.
          </div>
        )}
        {paymentMode === "test" && !isOwner && (
          <div className="ev-banner">
            <b>Paid plans aren't open yet</b>
            Everyone is on the Free plan for now. Nothing can be charged until payments open.
          </div>
        )}

        <section className="ev-panel">
          <div className="ev-row ev-row-between">
            <div>
              <h2>{planName(current)} plan</h2>
              <p className="ev-muted">
                {current === "free"
                  ? freeLimit
                    ? `Up to ${freeLimit} records per month.`
                    : "The essentials."
                  : "Unlimited records."}
              </p>
            </div>
            <span className={`ev-badge ${current !== "free" ? "ev-live" : hasTestSubscription ? "ev-test" : ""}`}>
              {current !== "free" ? "Live" : hasTestSubscription ? "Test Mode" : "Free"}
            </span>
          </div>

          {hasTestSubscription && (
            <p className="ev-notice">
              You have a test subscription to {planName(ent.plan)}. It exists only to check the payment flow: no money was taken and your account stays on Free.
            </p>
          )}
          {ent && ent.mode === "live" && ent.status === "past_due" && (
            <div className="ev-banner ev-problem" style={{ marginTop: 14 }}>
              <b>Your last payment didn't go through</b>
              {current !== "free"
                ? `You keep ${planName(ent.plan)} until ${dateText(ent.current_period_end)}. Choose a plan below to pay again.`
                : "Your account is back on Free. Choose a plan below to subscribe again."}
            </div>
          )}
          {ent && ent.mode === "live" && ent.plan !== "free" && current === "free" && ent.status !== "past_due" && (
            <p className="ev-notice">Your {planName(ent.plan)} plan has ended. Your account is on Free; your records are all still here.</p>
          )}

          <div className="ev-kv">
            <div>
              <small>{current === "free" ? "Records this month" : "Records"}</small>
              <b>
                {recordCount.data ?? "…"}
                {freeLimit ? ` of ${freeLimit}` : ""}
              </b>
            </div>
            {ent && ent.plan !== "free" && (current !== "free" || hasTestSubscription) && (
              <>
                <div>
                  <small>Price</small>
                  <b>
                    {ent.amount_subunits && ent.currency ? formatMoney(ent.amount_subunits, ent.currency) : "—"}
                    {ent.billing_interval === "yearly" ? " / year" : " / month"}
                  </b>
                </div>
                <div>
                  <small>{ent.status === "active" ? "Renews on" : "Ends on"}</small>
                  <b>{dateText(ent.current_period_end)}</b>
                </div>
              </>
            )}
          </div>
          {canCancel && (
            <div className="ev-row" style={{ marginTop: 16 }}>
              <button className="ev-secondary" onClick={() => void cancel()} disabled={busy === "cancel"}>
                Cancel plan
              </button>
            </div>
          )}
        </section>

        <section className="ev-panel">
          <div className="ev-panel-head">
            <div>
              <h2>Plans</h2>
              <p className="ev-muted">Changing plan starts the new one today and stops the old one from renewing.</p>
            </div>
            <div className="ev-row">
              {currencies.length > 1 && (
                <select className="ev-select" style={{ maxWidth: 220 }} value={currency} onChange={(e) => pickCurrency(e.target.value)} aria-label="Currency">
                  {currencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              )}
              <div className="ev-segment" role="group" aria-label="Billing period">
                <button className={interval === "monthly" ? "ev-active" : ""} onClick={() => setIntervalChoice("monthly")}>
                  Monthly
                </button>
                <button className={interval === "yearly" ? "ev-active" : ""} onClick={() => setIntervalChoice("yearly")}>
                  Yearly
                </button>
              </div>
            </div>
          </div>

          {suggested && suggested !== currency && (
            <p className="ev-notice">
              It looks like your local currency is {currencyLabel(suggested)}.{" "}
              <button className="ev-inline-link" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => pickCurrency(suggested)}>
                Show prices in {suggested}
              </button>
            </p>
          )}
          {isEstimate && chargeCurrency && (
            <p className="ev-notice">
              We can't take payments in {currency} yet. Prices in {currency} are estimates at today's exchange rate; you are charged the exact {chargeCurrency} price shown on each plan, and your bank converts it.
            </p>
          )}
          {!chargeCurrency && currency !== base && (
            <p className="ev-notice">
              Prices in {currency} are estimates at today's exchange rate. The currency you are charged in is confirmed when payments open.
            </p>
          )}

          <div className="ev-plan-grid" style={{ marginTop: 12 }}>
            {(plans.data ?? []).map((plan) => {
              const price = priceFor(plan.plan);
              const isCurrent =
                plan.plan === subscribedPlan && (plan.plan === "free" || ent?.billing_interval === interval);
              const rank = (id: string) => planIds.indexOf(isPlanId(id) ? id : "free");
              return (
                <div key={plan.plan} className={`ev-plan-card ${isCurrent ? "ev-current" : ""}`}>
                  <h3>{plan.name}</h3>
                  <div className="ev-plan-price">
                    {plan.plan === "free" ? (
                      <>
                        {formatMoney(0, currency)} <small>forever</small>
                      </>
                    ) : price ? (
                      <>
                        {shown(price.amount_subunits)} <small>/ {interval === "yearly" ? "year" : "month"}</small>
                      </>
                    ) : (
                      <small>{prices.isPending ? "…" : `Not available in ${priceCurrency}`}</small>
                    )}
                  </div>
                  {plan.plan !== "free" && price && isEstimate && (
                    <p className="ev-tiny" style={{ margin: 0 }}>
                      {chargeCurrency ? "Charged as " : "Estimated from "}
                      {formatMoney(price.amount_subunits, priceCurrency)}
                    </p>
                  )}
                  <p className="ev-muted">
                    {plan.tagline} {plan.record_limit ? `Up to ${plan.record_limit} records per month.` : ""}
                  </p>
                  {plan.plan === "free" ? (
                    canCancel && current !== "free" ? (
                      <button className="ev-secondary" onClick={() => void cancel()} disabled={busy === "cancel"}>
                        Downgrade to Free
                      </button>
                    ) : (
                      <button className="ev-secondary" disabled>
                        {subscribedPlan === "free" ? "Current plan" : "Included"}
                      </button>
                    )
                  ) : isCurrent ? (
                    <button className="ev-secondary" disabled>
                      Current plan
                    </button>
                  ) : (
                    <button
                      className="ev-primary"
                      disabled={!checkoutOpen || !chargeCurrency || !price || busy !== ""}
                      onClick={() => {
                        if (plan.plan === "plus" || plan.plan === "family" || plan.plan === "pro") void choose(plan.plan);
                      }}
                    >
                      {!checkoutOpen || !chargeCurrency
                        ? "Opening soon"
                        : subscribedPlan === "free"
                          ? `Choose ${plan.name}`
                          : rank(plan.plan) > rank(subscribedPlan)
                            ? "Upgrade"
                            : rank(plan.plan) < rank(subscribedPlan)
                              ? "Downgrade"
                              : `Switch to ${interval}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="ev-tiny">
            Payments are handled by Paystack. EVENORA never sees or stores your card details.
          </p>
        </section>

        <section className="ev-panel">
          <h2>Payment history</h2>
          {(payments.data ?? []).length === 0 ? (
            <p className="ev-muted">No payments yet.</p>
          ) : (
            <div className="ev-table-wrap">
              <table className="ev-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Plan</th>
                    <th className="ev-num">Amount</th>
                    <th>Status</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {(payments.data ?? []).map((p) => (
                    <tr key={p.id}>
                      <td>{dateText(p.paid_at ?? p.created_at)}</td>
                      <td>
                        {planName(p.plan)} · {p.billing_interval}
                        {p.kind === "renewal" ? " · renewal" : ""}
                      </td>
                      <td className="ev-num">{formatMoney(p.amount_subunits, p.currency)}</td>
                      <td>{p.status === "paid" ? "Paid" : "Failed"}</td>
                      <td>
                        <span className={`ev-badge ${p.mode === "live" ? "ev-live" : p.mode === "test" ? "ev-test" : "ev-off"}`}>
                          {p.mode === "live" ? "Live" : p.mode === "test" ? "Test" : "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
