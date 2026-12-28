import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { deleteMyAccountFn, exportMyDataFn } from "@/lib/account.functions";
import { profileQuery } from "@/lib/account-queries";
import { currencyChoices } from "@/lib/profile-options";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — EVENORA" },
      { name: "description", content: "Your EVENORA profile, password, data export and account." },
      { property: "og:title", content: "Settings — EVENORA" },
      { property: "og:description", content: "Your EVENORA profile, password, data export and account." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Settings,
});

function Settings() {
  const { user } = Route.useRouteContext();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const profile = useQuery(profileQuery(user.id));
  const exportData = useServerFn(exportMyDataFn);
  const deleteAccount = useServerFn(deleteMyAccountFn);

  const [name, setName] = useState("");
  const [country, setCountry] = useState("");
  const [currency, setCurrency] = useState("NGN");
  const [profileNote, setProfileNote] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordNote, setPasswordNote] = useState("");

  const [dataNote, setDataNote] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [deleteNote, setDeleteNote] = useState("");
  const [busy, setBusy] = useState("");

  useEffect(() => {
    if (!profile.data) return;
    setName(profile.data.preferred_name ?? "");
    setCountry(profile.data.country ?? "");
    setCurrency(profile.data.currency ?? "NGN");
  }, [profile.data]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setBusy("profile");
    const { error } = await supabase
      .from("profiles")
      .update({ preferred_name: name.trim(), country: country.trim() || null, currency, updated_at: new Date().toISOString() })
      .eq("id", user.id);
    setBusy("");
    setProfileNote(error ? "We couldn't save your profile. Please try again." : "Profile saved.");
    if (!error) await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setBusy("password");
    const { error } = await supabase.auth.updateUser({ password: newPassword, current_password: currentPassword });
    setBusy("");
    if (error) setPasswordNote(error.message);
    else {
      setCurrentPassword("");
      setNewPassword("");
      setPasswordNote("Password changed.");
    }
  }

  async function signOutEverywhere() {
    setBusy("sessions");
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut({ scope: "global" });
    await navigate({ to: "/", replace: true });
  }

  async function downloadData() {
    setBusy("export");
    setDataNote("");
    try {
      const data = await exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `evenora-data-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setDataNote("Your data has been downloaded.");
    } catch {
      setDataNote("We couldn't prepare your data. Please try again.");
    }
    setBusy("");
  }

  async function removeAccount(e: FormEvent) {
    e.preventDefault();
    if (confirmText !== "DELETE") return;
    setBusy("delete");
    setDeleteNote("");
    try {
      const result = await deleteAccount({ data: { confirm: "DELETE" } });
      if (!result.ok) {
        setDeleteNote(result.message);
        setBusy("");
        return;
      }
      await queryClient.cancelQueries();
      queryClient.clear();
      await supabase.auth.signOut({ scope: "local" });
      await navigate({ to: "/", replace: true });
    } catch {
      setDeleteNote("We couldn't finish deleting your account. Please try again.");
      setBusy("");
    }
  }

  return (
    <AppShell crumb="Settings" activePage="settings">
      <div className="ev-welcome-row">
        <div>
          <p className="ev-eyebrow">YOUR ACCOUNT</p>
          <h1>Settings</h1>
          <p className="ev-muted">Your profile, sign-in and data.</p>
        </div>
      </div>

      <div className="ev-page-stack">
        <section className="ev-panel">
          <h2>Profile</h2>
          <p className="ev-muted">Signed in as {user.email}</p>
          <form onSubmit={saveProfile} className="ev-stack ev-form-narrow">
            <label>
              Name
              <input required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label>
              Country
              <input maxLength={80} value={country} onChange={(e) => setCountry(e.target.value)} />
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
            <div>
              <button className="ev-primary" type="submit" disabled={busy === "profile"}>
                Save profile
              </button>
            </div>
          </form>
          {profileNote && <p className="ev-notice">{profileNote}</p>}
        </section>

        <section className="ev-panel">
          <h2>Password and devices</h2>
          <p className="ev-muted">You stay signed in on each device until you sign out.</p>
          <form onSubmit={changePassword} className="ev-stack ev-form-narrow">
            <label>
              Current password
              <input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
            </label>
            <label>
              New password
              <input type="password" required minLength={8} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" />
            </label>
            <div className="ev-row">
              <button className="ev-primary" type="submit" disabled={busy === "password"}>
                Change password
              </button>
              <button className="ev-secondary" type="button" onClick={() => void signOutEverywhere()} disabled={busy === "sessions"}>
                Sign out of all devices
              </button>
            </div>
          </form>
          {passwordNote && <p className="ev-notice">{passwordNote}</p>}
        </section>

        <section className="ev-panel">
          <h2>Your data</h2>
          <p className="ev-muted">Download a copy of everything EVENORA stores about you: profile, records, reminders, document details, plan and payments.</p>
          <div className="ev-row" style={{ marginTop: 14 }}>
            <button className="ev-secondary" onClick={() => void downloadData()} disabled={busy === "export"}>
              Download my data
            </button>
          </div>
          {dataNote && <p className="ev-notice">{dataNote}</p>}
        </section>

        <section className="ev-panel">
          <h2>Delete account</h2>
          <p className="ev-muted">
            This permanently removes your sign-in, profile, records, reminders and uploaded documents, and stops any paid plan from renewing. It cannot be undone.
          </p>
          <form onSubmit={removeAccount} className="ev-stack ev-form-narrow">
            <label>
              Type DELETE to confirm
              <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoComplete="off" />
            </label>
            <div>
              <button className="ev-danger" type="submit" disabled={confirmText !== "DELETE" || busy === "delete"}>
                Delete my account
              </button>
            </div>
          </form>
          {deleteNote && <p className="ev-notice">{deleteNote}</p>}
        </section>
      </div>
    </AppShell>
  );
}
