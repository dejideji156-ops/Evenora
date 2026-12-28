import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Brand } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Choose a new password — EVENORA" },
      { name: "description", content: "Set a new password for your EVENORA account." },
      { property: "og:title", content: "Choose a new password — EVENORA" },
      { property: "og:description", content: "Set a new password for your EVENORA account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [ready, setReady] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // The emailed link signs the visitor in with a short-lived recovery session.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    void supabase.auth.getSession().then(({ data: s }) => {
      if (s.session) setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setMessage(error.message);
    else await navigate({ to: "/app", search: { section: "Today" }, replace: true });
  }

  return (
    <main className="ev-auth-wrap">
      <div className="ev-auth-card">
        <Brand />
        <p className="ev-eyebrow">ACCOUNT SECURITY</p>
        <h1>Choose a new password.</h1>
        {ready ? (
          <form onSubmit={submit} className="ev-stack">
            <label>
              New password
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </label>
            <button className="ev-primary ev-full" type="submit" disabled={busy}>
              Save password
            </button>
          </form>
        ) : (
          <p className="ev-muted">
            Open this page from the reset link in your email. If the link has expired, request a new one.
          </p>
        )}
        {message && <p className="ev-notice">{message}</p>}
        <Link to="/" className="ev-text-button" style={{ textAlign: "center" }}>
          Back to sign in
        </Link>
      </div>
    </main>
  );
}
