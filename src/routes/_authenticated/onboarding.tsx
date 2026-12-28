import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Brand } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";
import { currencyChoices } from "@/lib/profile-options";
import { sections } from "@/lib/sections";

export const Route = createFileRoute("/_authenticated/onboarding")({
  head: () => ({
    meta: [
      { title: "Welcome — EVENORA" },
      { name: "description", content: "Set up your EVENORA account in a minute." },
      { property: "og:title", content: "Welcome — EVENORA" },
      { property: "og:description", content: "Set up your EVENORA account in a minute." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Onboarding,
});

const priorityChoices = sections.filter((s) => s !== "Today");

function Onboarding() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [priorities, setPriorities] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  function toggle(p: string) {
    setPriorities((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = await supabase.from("profiles").upsert({
      id: user.id,
      preferred_name: name.trim(),
      country: country.trim() || null,
      currency,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      priorities,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    if (error) {
      setMessage("We couldn't save that. Please try again.");
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
    await navigate({ to: "/app", search: { section: "Today" }, replace: true });
  }

  return (
    <main className="ev-auth-wrap">
      <div className="ev-auth-card">
        <Brand />
        <p className="ev-eyebrow">WELCOME TO EVENORA</p>
        <h1>Let's set up your space.</h1>
        <p className="ev-muted">A few details so EVENORA fits the way you live. You can change them later in Settings.</p>
        <form onSubmit={submit} className="ev-stack">
          <label>
            What should we call you?
            <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your first name" autoComplete="given-name" />
          </label>
          <label>
            Country
            <input maxLength={80} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="e.g. Nigeria" autoComplete="country-name" />
          </label>
          <label>
            Currency
            <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {currencyChoices.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>What matters most right now? (optional)</legend>
            <div className="ev-chips">
              {priorityChoices.map((p) => (
                <button
                  type="button"
                  key={p}
                  className={`ev-chip ${priorities.includes(p) ? "ev-active" : ""}`}
                  aria-pressed={priorities.includes(p)}
                  onClick={() => toggle(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </fieldset>
          <button className="ev-primary ev-full" type="submit" disabled={busy}>
            Continue to EVENORA
          </button>
        </form>
        {message && <p className="ev-notice">{message}</p>}
      </div>
    </main>
  );
}
