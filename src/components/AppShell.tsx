import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useRouteContext } from "@tanstack/react-router";
import {
  AlertTriangle, BarChart3, Briefcase, CalendarDays, Car, Check, ChevronRight, CreditCard, FileText,
  GraduationCap, Home, LogOut, Plane, Repeat, Settings2, ShieldCheck, ShoppingCart, Target,
  Users, Wallet, Wrench,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Brand } from "@/components/Brand";
import { supabase } from "@/integrations/supabase/client";
import { isOwnerQuery, profileQuery } from "@/lib/account-queries";
import { sections, type Section } from "@/lib/sections";
import { listenForAndroidBackButton } from "@/lib/native-android";

const sectionIcons: Record<string, ReactNode> = {
  Today: <CalendarDays />, Tasks: <Check />, Bills: <Wallet />, Subscriptions: <Repeat />,
  Repairs: <Wrench />, Documents: <FileText />, Home: <Home />, Warranties: <ShieldCheck />,
  Vehicles: <Car />, Appointments: <CalendarDays />, Education: <GraduationCap />,
  Work: <Briefcase />, Shopping: <ShoppingCart />, Travel: <Plane />, Goals: <Target />,
  Contacts: <Users />, Emergency: <AlertTriangle />,
};

type AccountPage = "billing" | "settings" | "owner";

/** The sidebar and top bar shared by every signed-in page. */
export function AppShell({
  crumb,
  activeSection,
  activePage,
  children,
}: {
  crumb: string;
  activeSection?: Section;
  activePage?: AccountPage;
  children: ReactNode;
}) {
  const { user } = useRouteContext({ from: "/_authenticated" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const profile = useQuery(profileQuery(user.id));
  const owner = useQuery(isOwnerQuery(user.id));
  const email = user.email ?? "";

  useEffect(() => listenForAndroidBackButton(), []);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/", replace: true });
  }

  return (
    <div className="ev-app-shell">
      <aside className="ev-sidebar">
        <Brand />
        <div className="ev-nav-label">WORKSPACE</div>
        {sections.map((s) => (
          <Link
            key={s}
            to="/app"
            search={{ section: s }}
            aria-label={s}
            title={s}
            className={`ev-nav-item ${activeSection === s ? "ev-active" : ""}`}
          >
            {sectionIcons[s] ?? <FileText />}
            {s}
          </Link>
        ))}
        <div className="ev-sidebar-bottom">
          <div className="ev-nav-label">ACCOUNT</div>
          <Link to="/billing" aria-label="Plan and billing" title="Plan and billing" className={`ev-nav-item ${activePage === "billing" ? "ev-active" : ""}`}>
            <CreditCard /> Plan &amp; billing
          </Link>
          <Link to="/settings" aria-label="Settings" title="Settings" className={`ev-nav-item ${activePage === "settings" ? "ev-active" : ""}`}>
            <Settings2 /> Settings
          </Link>
          {owner.data === true && (
            <Link to="/owner" aria-label="Owner dashboard" title="Owner dashboard" className={`ev-nav-item ${activePage === "owner" ? "ev-active" : ""}`}>
              <BarChart3 /> Owner dashboard
            </Link>
          )}
          <div className="ev-profile-chip">
            <div className="ev-avatar">{(email || "E").charAt(0).toUpperCase()}</div>
            <div>
              <b>{profile.data?.preferred_name || "Your account"}</b>
              <small>{email}</small>
            </div>
          </div>
          <button className="ev-nav-item" onClick={() => void signOut()} aria-label="Sign out">
            <LogOut /> Sign out
          </button>
        </div>
      </aside>

      <main className="ev-main">
        <header className="ev-topbar">
          <div className="ev-mobile-brand">
            <Brand />
          </div>
          <div className="ev-crumb">
            Workspace <ChevronRight size={14} /> <b>{crumb}</b>
          </div>
          <div className="ev-top-actions">
            <span className="ev-sync">
              <span /> Cloud account
            </span>
            <Link to="/settings" className="ev-icon-button" aria-label="Settings">
              <Settings2 />
            </Link>
          </div>
        </header>
        <div className="ev-content">{children}</div>
      </main>
    </div>
  );
}
