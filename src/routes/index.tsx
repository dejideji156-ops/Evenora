import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Brand } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";

const description = "EVENORA helps you organise everyday responsibilities and follow through.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "EVENORA — Your life, organised" },
      { name: "description", content: description },
      { property: "og:title", content: "EVENORA — Your life, organised" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signup" | "login" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  // Already signed in? Go straight to the workspace.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) void navigate({ to: "/app", search: { section: "Today" }, replace: true });
    });
  }, [navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        setMessage(error ? error.message : "If that address has an account, a reset link is on its way.");
        return;
      }
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error) setMessage(error.message);
        else if (data.session) await navigate({ to: "/app", search: { section: "Today" } });
        else setMessage("Check your email for a verification link, then sign in.");
        return;
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMessage(error.message);
      else await navigate({ to: "/app", search: { section: "Today" } });
    } finally {
      setBusy(false);
    }
  }

  function switchMode(next: Mode) {
    setMode(next);
    setMessage("");
  }

  return (
    <main className="ev-auth-wrap">
      <div className="ev-auth-card">
        <Brand />
        <p className="ev-eyebrow">YOUR LIFE, ORGANISED</p>
        <h1>
          {mode === "signup"
            ? "Make room for what matters."
            : mode === "login"
              ? "Welcome back."
              : "Reset your password."}
        </h1>
        <p className="ev-muted">
          {mode === "forgot"
            ? "Enter your email address and we'll send you a link to choose a new password."
            : "One calm place for the responsibilities, plans and details of everyday life."}
        </p>
        <form onSubmit={submit} className="ev-stack">
          <label>
            Email address
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </label>
          {mode !== "forgot" && (
            <label>
              Password
              <input
                type="password"
                required
                minLength={8}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </label>
          )}
          <button className="ev-primary ev-full" type="submit" disabled={busy}>
            {mode === "signup" ? "Create account" : mode === "login" ? "Sign in" : "Send reset link"}
          </button>
        </form>
        <div className="ev-link-row">
          <button
            type="button"
            className="ev-text-button"
            onClick={() => switchMode(mode === "signup" ? "login" : "signup")}
          >
            {mode === "signup" ? "Already have an account? Sign in" : "New to EVENORA? Create an account"}
          </button>
          {mode === "login" && (
            <button type="button" className="ev-text-button" onClick={() => switchMode("forgot")}>
              Forgot password?
            </button>
          )}
        </div>
        {message && <p className="ev-notice">{message}</p>}
        <p className="ev-tiny">
          By continuing, you agree to the service terms and privacy policy configured by the owner.
        </p>
      </div>
    </main>
  );
}
