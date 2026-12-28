import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { AdvertisingReadiness } from "@/components/AdvertisingReadiness";
import { supabase } from "@/integrations/supabase/client";
import { paymentModeQuery } from "@/lib/account-queries";
import { checkCurrenciesFn, paystackStatusFn, recalculatePricesFn } from "@/lib/billing.functions";
import { formatMoney, type PaymentMode } from "@/lib/plans";

export const Route = createFileRoute("/_authenticated/owner")({
  // Hides the page from non-owners. The data itself is protected in the database: the figures
  // function and the payments list refuse anyone who is not an owner.
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.rpc("has_role", { _user_id: context.user.id, _role: "admin" });
    if (data !== true) throw redirect({ to: "/app", search: { section: "Today" } });
  },
  head: () => ({
    meta: [
      { title: "Owner dashboard — EVENORA" },
      { name: "description", content: "Subscribers, recurring revenue and payments for EVENORA." },
      { property: "og:title", content: "Owner dashboard — EVENORA" },
      { property: "og:description", content: "Subscribers, recurring revenue and payments for EVENORA." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OwnerDashboard,
});

const metricsSchema = z.object({
  active_subscribers: z.number(),
  by_plan: z.record(z.string(), z.number()),
  recurring: z.array(z.object({ currency: z.string(), subscribers: z.number(), mrr_subunits: z.number(), arr_subunits: z.number() })),
  cancelled_total: z.number(),
  cancelled_30d: z.number(),
  past_due: z.number(),
  expired: z.number(),
  failed_payments: z.number(),
  test_subscriptions: z.number(),
  test_payments: z.number(),
  revenue: z.array(
    z.object({ currency: z.string(), payments: z.number(), gross_subunits: z.number(), fees_subunits: z.number(), net_subunits: z.number() }),
  ),
});

const modes: { id: PaymentMode; label: string; help: string }[] = [
  { id: "off", label: "Off", help: "Paid plans are shown but nobody can pay. Everyone is on Free." },
  { id: "test", label: "Test Mode", help: "Only owners can try a checkout, using Paystack's test environment. Test payments never unlock a paid plan." },
  { id: "live", label: "Live", help: "Everyone can subscribe with real money. Use only once Paystack has approved your business and your live key is connected." },
];

function OwnerDashboard() {
  const queryClient = useQueryClient();
  const paystackStatus = useServerFn(paystackStatusFn);
  const [showTest, setShowTest] = useState(false);
  const [note, setNote] = useState("");
  const checkCurrencies = useServerFn(checkCurrenciesFn);
  const recalculatePrices = useServerFn(recalculatePricesFn);
  const [currencyNote, setCurrencyNote] = useState("");
  const [currencyBusy, setCurrencyBusy] = useState(false);
  const providerCurrencies = useQuery({
    queryKey: ["provider_currencies"],
    queryFn: async () => {
      const { data, error } = await supabase.from("provider_currencies").select("provider, currency, status, checked_at").order("currency").limit(500);
      if (error) throw error;
      return data;
    },
  });
  const rateInfo = useQuery({
    queryKey: ["fx_rates_info"],
    queryFn: async () => {
      const { data, count, error } = await supabase.from("fx_rates").select("fetched_at", { count: "exact" }).order("fetched_at", { ascending: false }).limit(1);
      if (error) throw error;
      return { count: count ?? 0, updatedAt: data[0]?.fetched_at ?? null };
    },
  });

  async function runCurrencyCheck() {
    if (!window.confirm("Ask Paystack which currencies your business can charge? This leaves one unpaid, abandoned transaction per currency in your Paystack account. Nobody is charged.")) return;
    setCurrencyBusy(true);
    setCurrencyNote("");
    try {
      const result = await checkCurrencies();
      setCurrencyNote(
        result.ok
          ? `Paystack confirmed ${result.available.length} currenc${result.available.length === 1 ? "y" : "ies"}${result.available.length ? ` (${result.available.join(", ")})` : ""} and refused ${result.rejected.length}.`
          : result.message,
      );
    } catch {
      setCurrencyNote("We couldn't check currencies just now.");
    }
    await queryClient.invalidateQueries({ queryKey: ["provider_currencies"] });
    await queryClient.invalidateQueries({ queryKey: ["fx_rates_info"] });
    setCurrencyBusy(false);
  }

  async function runRecalculate() {
    if (!window.confirm("Recalculate converted prices from today's exchange rates? New subscribers pay the new prices; existing subscribers keep theirs. Prices you set yourself don't change.")) return;
    setCurrencyBusy(true);
    setCurrencyNote("");
    try {
      const result = await recalculatePrices();
      setCurrencyNote(result.ok ? `${result.changed} converted price${result.changed === 1 ? "" : "s"} updated.` : result.message);
    } catch {
      setCurrencyNote("We couldn't recalculate prices just now.");
    }
    await queryClient.invalidateQueries({ queryKey: ["fx_rates_info"] });
    setCurrencyBusy(false);
  }

  const mode = useQuery(paymentModeQuery);
  const connection = useQuery({ queryKey: ["paystack_status"], queryFn: () => paystackStatus() });
  const metrics = useQuery({
    queryKey: ["owner_metrics"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("owner_metrics");
      if (error) throw error;
      return metricsSchema.parse(data);
    },
  });
  const payments = useQuery({
    queryKey: ["owner_payments", showTest],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("payments")
        .select("id, reference, created_at, paid_at, plan, billing_interval, currency, amount_subunits, fees_subunits, status, mode, kind")
        .in("status", ["paid", "failed"])
        .eq("mode", showTest ? "test" : "live")
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  async function setMode(next: PaymentMode) {
    if (next === "live" && !window.confirm("Open real payments to everyone? Only do this once Paystack has approved your business and the live key is connected.")) return;
    setNote("");
    const { error } = await supabase.from("billing_settings").update({ payment_mode: next, updated_at: new Date().toISOString() }).eq("id", true);
    setNote(error ? "We couldn't change the payment mode." : "Payment mode updated.");
    await queryClient.invalidateQueries({ queryKey: ["payment_mode"] });
  }

  const m = metrics.data;
  const current = mode.data ?? "off";
  const connected = connection.data?.connected === true;

  return (
    <AppShell crumb="Owner dashboard" activePage="owner">
      <div className="ev-welcome-row">
        <div>
          <p className="ev-eyebrow">BUSINESS OWNER</p>
          <h1>Owner dashboard</h1>
          <p className="ev-muted">Subscribers, recurring revenue and payments. All revenue figures count live payments only.</p>
        </div>
      </div>

      <div className="ev-page-stack">
        <AdvertisingReadiness />
        {metrics.error && <div className="ev-banner ev-problem">We couldn't load the figures. Please refresh.</div>}

        <section className="ev-panel">
          <div className="ev-row ev-row-between">
            <div>
              <h2>Payments</h2>
              <p className="ev-muted">{modes.find((x) => x.id === current)?.help}</p>
            </div>
            <span className={`ev-badge ${current === "live" ? "ev-live" : current === "test" ? "ev-test" : "ev-off"}`}>
              {modes.find((x) => x.id === current)?.label}
            </span>
          </div>
          <div className="ev-row" style={{ marginTop: 14 }}>
            <div className="ev-segment" role="group" aria-label="Payment mode">
              {modes.map((x) => (
                <button key={x.id} className={current === x.id ? "ev-active" : ""} onClick={() => void setMode(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
            <span className={`ev-badge ${connected ? "ev-live" : "ev-off"}`}>
              {connection.isPending ? "Checking Paystack…" : connected ? "Paystack connected" : "Paystack not connected"}
            </span>
          </div>
          {!connected && !connection.isPending && current !== "off" && (
            <p className="ev-notice">Paystack isn't connected yet, so checkouts can't start in this mode.</p>
          )}
          {note && <p className="ev-notice">{note}</p>}
        </section>

        <section className="ev-panel">
          <h2>Currencies</h2>
          <p className="ev-muted">
            Customers can view prices in any currency. They are only ever charged in a currency your payment service has confirmed for your business; every other currency is shown as an estimate.
          </p>
          <div className="ev-kv">
            <div>
              <small>Currencies customers can view</small>
              <b>{rateInfo.data ? rateInfo.data.count : "…"}</b>
            </div>
            <div>
              <small>Exchange rates updated</small>
              <b>{rateInfo.data?.updatedAt ? new Date(rateInfo.data.updatedAt).toLocaleDateString(undefined, { dateStyle: "medium" }) : "Not yet"}</b>
            </div>
            <div>
              <small>Currencies you can charge</small>
              <b>{(providerCurrencies.data ?? []).filter((c) => c.status === "available").length}</b>
            </div>
          </div>
          {(providerCurrencies.data ?? []).length > 0 ? (
            <div className="ev-table-wrap">
              <table className="ev-table">
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th>Payment service</th>
                    <th>Status</th>
                    <th>Checked</th>
                  </tr>
                </thead>
                <tbody>
                  {(providerCurrencies.data ?? []).map((c) => (
                    <tr key={`${c.provider}-${c.currency}`}>
                      <td>{c.currency}</td>
                      <td style={{ textTransform: "capitalize" }}>{c.provider}</td>
                      <td>
                        <span className={`ev-badge ${c.status === "available" ? "ev-live" : "ev-off"}`}>
                          {c.status === "available" ? "Chargeable" : c.status === "rejected" ? "Not enabled on your account" : "Not confirmed"}
                        </span>
                      </td>
                      <td>{new Date(c.checked_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ev-notice">No currency has been confirmed yet, so nothing can be charged. Connect Paystack, then check its currencies.</p>
          )}
          <div className="ev-row" style={{ marginTop: 14 }}>
            <button className="ev-secondary" disabled={!connected || currencyBusy} onClick={() => void runCurrencyCheck()}>
              Check Paystack currencies
            </button>
            <button className="ev-secondary" disabled={currencyBusy} onClick={() => void runRecalculate()}>
              Recalculate converted prices
            </button>
          </div>
          {currencyNote && <p className="ev-notice">{currencyNote}</p>}
        </section>

        <div className="ev-summary-grid" style={{ marginBottom: 0 }}>
          <Stat label="Active subscribers" value={m ? String(m.active_subscribers) : "…"} />
          <Stat label="Cancellations (30 days)" value={m ? String(m.cancelled_30d) : "…"} />
          <Stat label="Payment problems" value={m ? String(m.past_due) : "…"} />
        </div>

        <section className="ev-panel">
          <h2>Recurring revenue</h2>
          <p className="ev-muted">Yearly plans count as one twelfth per month. Reported per currency, never mixed.</p>
          {m && m.recurring.length > 0 ? (
            <div className="ev-table-wrap">
              <table className="ev-table">
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th className="ev-num">Subscribers</th>
                    <th className="ev-num">Monthly (MRR)</th>
                    <th className="ev-num">Annual (ARR)</th>
                  </tr>
                </thead>
                <tbody>
                  {m.recurring.map((r) => (
                    <tr key={r.currency}>
                      <td>{r.currency}</td>
                      <td className="ev-num">{r.subscribers}</td>
                      <td className="ev-num">{formatMoney(r.mrr_subunits, r.currency)}</td>
                      <td className="ev-num">{formatMoney(r.arr_subunits, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ev-notice">No live subscribers yet.</p>
          )}
          {m && (
            <div className="ev-kv">
              {Object.entries(m.by_plan).map(([plan, n]) => (
                <div key={plan}>
                  <small style={{ textTransform: "capitalize" }}>{plan}</small>
                  <b>{n}</b>
                </div>
              ))}
              <div>
                <small>Cancelled (all time)</small>
                <b>{m.cancelled_total}</b>
              </div>
              <div>
                <small>Expired</small>
                <b>{m.expired}</b>
              </div>
              <div>
                <small>Failed payments</small>
                <b>{m.failed_payments}</b>
              </div>
            </div>
          )}
        </section>

        <section className="ev-panel">
          <h2>Revenue received</h2>
          <p className="ev-muted">Gross is what customers paid. Fees are what Paystack reported for each payment. Net is an estimate: gross minus those fees.</p>
          {m && m.revenue.length > 0 ? (
            <div className="ev-table-wrap">
              <table className="ev-table">
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th className="ev-num">Payments</th>
                    <th className="ev-num">Gross</th>
                    <th className="ev-num">Fees</th>
                    <th className="ev-num">Estimated net</th>
                  </tr>
                </thead>
                <tbody>
                  {m.revenue.map((r) => (
                    <tr key={r.currency}>
                      <td>{r.currency}</td>
                      <td className="ev-num">{r.payments}</td>
                      <td className="ev-num">{formatMoney(r.gross_subunits, r.currency)}</td>
                      <td className="ev-num">{formatMoney(r.fees_subunits, r.currency)}</td>
                      <td className="ev-num">{formatMoney(r.net_subunits, r.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="ev-notice">No live payments yet.</p>
          )}
          {m && (m.test_payments > 0 || m.test_subscriptions > 0) && (
            <p className="ev-tiny">
              Test activity, not counted above: {m.test_payments} test payment{m.test_payments === 1 ? "" : "s"}, {m.test_subscriptions} test subscription{m.test_subscriptions === 1 ? "" : "s"}.
            </p>
          )}
        </section>

        <section className="ev-panel">
          <div className="ev-panel-head">
            <div>
              <h2>Payment history</h2>
              <p className="ev-muted">The latest 100 payments. Customers are shown by payment reference only.</p>
            </div>
            <div className="ev-segment" role="group" aria-label="Payments shown">
              <button className={!showTest ? "ev-active" : ""} onClick={() => setShowTest(false)}>
                Live
              </button>
              <button className={showTest ? "ev-active" : ""} onClick={() => setShowTest(true)}>
                Test
              </button>
            </div>
          </div>
          {(payments.data ?? []).length === 0 ? (
            <p className="ev-muted">No {showTest ? "test" : "live"} payments yet.</p>
          ) : (
            <div className="ev-table-wrap">
              <table className="ev-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Reference</th>
                    <th>Plan</th>
                    <th className="ev-num">Amount</th>
                    <th className="ev-num">Fee</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(payments.data ?? []).map((p) => (
                    <tr key={p.id}>
                      <td>{new Date(p.paid_at ?? p.created_at).toLocaleDateString(undefined, { dateStyle: "medium" })}</td>
                      <td>{p.reference}</td>
                      <td style={{ textTransform: "capitalize" }}>
                        {p.plan} · {p.billing_interval}
                        {p.kind === "renewal" ? " · renewal" : ""}
                      </td>
                      <td className="ev-num">{formatMoney(p.amount_subunits, p.currency)}</td>
                      <td className="ev-num">{p.fees_subunits === null ? "—" : formatMoney(p.fees_subunits, p.currency)}</td>
                      <td>{p.status === "paid" ? "Paid" : "Failed"}</td>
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="ev-summary-card">
      <div>
        <strong>{value}</strong>
        <small>{label}</small>
      </div>
    </div>
  );
}
