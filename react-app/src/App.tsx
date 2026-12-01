/**
 * App shell (was js/app.js): top bar with the tabs, theme switch, first run ("Create new plan"),
 * refresh every minute and on focus (R18), and the daily Teams message.
 * Sign-in comes from Power Apps: the signed-in person acts on the board; Admins are users with the
 * Admin role (matched by email), so there is no Admin login or PIN any more.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Plan, PlanRepository } from "./repositories/repository";
import { adminFor, findPlanUser, needsAdminSetup, type CurrentUser, type PlanUser } from "./identity/current-user";
import { attachRepository, hcpConfig, rules, store } from "./store/hcp";
import { errorText, Icon, PageErrorBoundary, ToastHost, useToast } from "./ui/kit";
import { BoardPage } from "./pages/Board";
import { PmPage } from "./pages/Pm";
import { MagazinesPage } from "./pages/Magazines";
import { HistoryPage } from "./pages/History";
import { AnalyticsPage } from "./pages/Analytics";
import { SettingsPage } from "./pages/Settings";

const VIEWS: Array<[string, string]> = [["board", "Cleaning"], ["pm", "PM plan"], ["magazines", "Magazines"], ["history", "History"], ["analytics", "Analytics"], ["settings", "Settings"]];
const REFRESH_MS = 60000;

/** PM plan and Magazines are hidden until an Admin switches them on in Settings → General. */
export function sections(plan: Plan | null | undefined) {
  return { pm: !!plan?.settings?.show_pm, magazines: !!plan?.settings?.show_magazines };
}
const visibleViews = (plan: Plan | null | undefined) => {
  const s = sections(plan);
  return VIEWS.filter(([k]) => (k !== "pm" || s.pm) && (k !== "magazines" || s.magazines));
};

export interface PlanApi {
  plan: Plan;
  user: CurrentUser;
  /** The plan user who acts on the board (the signed-in person), or null when they are not in the list. */
  actor: PlanUser | null;
  admin: PlanUser | null;
  /** Re-read the plan (another PC may have saved) and redraw. */
  reload(): Promise<void>;
  /** Redraw from what the store holds now (after an action it already saved). */
  refresh(): void;
  /** While a dialog is open the minute refresh waits. */
  setDialogOpen(open: boolean): void;
  /** Replaces the whole plan (loading a hirata_data.json); Admins only, asked for confirmation first. */
  replaceAll(next: Plan): Promise<void>;
  /** Where the plan is stored (Settings uses it for "Restore an earlier version" in JSON mode). */
  repository: PlanRepository;
}
const PlanCtx = createContext<PlanApi | null>(null);
export const usePlan = () => { const c = useContext(PlanCtx); if (!c) throw new Error("usePlan outside the app"); return c; };

const readLS = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const writeLS = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } };

export function App(props: { appName: string; repository: PlanRepository; currentUser: CurrentUser }) {
  return <ToastHost><Shell {...props} /></ToastHost>;
}

function Shell({ repository, currentUser }: { appName: string; repository: PlanRepository; currentUser: CurrentUser }) {
  const toast = useToast();
  const [plan, setPlan] = useState<Plan | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState(() => routeOf(window.location.hash));
  const [themeChoice, setThemeChoice] = useState<string | null>(() => readLS(`${hcpConfig().local_prefix}theme`));
  const dialogOpen = useRef(0);
  const lastRevision = useRef<number | null>(null);
  const lastDay = useRef<string>(rules().today());

  /** Admin rights follow the sign-in: give the store the admin session when this person is an Admin. */
  const syncAdmin = useCallback((p: Plan | null) => {
    const a = adminFor(currentUser, p);
    if (a) store().resumeAdmin(a.id); else store().adminLogout();
  }, [currentUser]);

  const reload = useCallback(async () => {
    try {
      const p = await store().load();
      syncAdmin(p);
      lastRevision.current = p?.revision ?? null;
      setPlan(p ? { ...p } : null);
      setError(null);
    } catch (e) { setError(errorText(e)); }
  }, [syncAdmin]);

  useEffect(() => { attachRepository(repository); void reload().then(() => sendDaily()); }, [repository]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onHash = () => setView(routeOf(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // R18: refresh every minute and when the window gets focus (not while a dialog is open)
  useEffect(() => {
    const tick = async () => {
      if (dialogOpen.current > 0 || document.hidden || !store().current()) return;
      const dayChanged = rules().today() !== lastDay.current;
      lastDay.current = rules().today();
      try {
        const p = await store().load();
        if (p && (p.revision !== lastRevision.current || dayChanged)) { syncAdmin(p); lastRevision.current = p.revision; setPlan({ ...p }); }
        if (dayChanged) sendDaily();
      } catch { /* SharePoint briefly unreachable: try again next time */ }
    };
    const t = setInterval(tick, REFRESH_MS);
    window.addEventListener("focus", tick);
    return () => { clearInterval(t); window.removeEventListener("focus", tick); };
  }, [syncAdmin]);

  const theme = themeChoice || plan?.settings?.theme_default || "white";
  useEffect(() => { document.documentElement.setAttribute("data-theme", theme); }, [theme]);

  const api = useMemo<PlanApi | null>(() => plan ? {
    plan, user: currentUser, repository,
    actor: findPlanUser(currentUser, plan) ?? (currentUser.source === "local" ? adminFor(currentUser, plan) : null),
    admin: store().currentAdmin(),
    reload,
    refresh: () => { const p = store().current(); syncAdmin(p); lastRevision.current = p?.revision ?? null; setPlan(p ? { ...p } : null); },
    setDialogOpen: (open: boolean) => { dialogOpen.current = Math.max(0, dialogOpen.current + (open ? 1 : -1)); },
    replaceAll: async (next: Plan) => {
      if (!store().currentAdmin()) throw new Error("Only an Admin can replace the plan.");
      const cur = await store().load();   // also tells the repository which revision is current
      await repository.save({ ...next, revision: (cur?.revision ?? 0) + 1, saved_at: new Date().toISOString(), saved_by: "admin" });
      await reload();
    },
  } : null, [plan, currentUser, reload, syncAdmin, repository]);

  function sendDaily() {
    store().maybeSendDaily((url: string, payload: unknown) =>
      fetch(url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(payload) }).then(() => true))
      .catch(() => { /* never block the board for a reminder */ });
  }

  const toggleTheme = () => { const next = theme === "teal" ? "white" : "teal"; setThemeChoice(next); writeLS(`${hcpConfig().local_prefix}theme`, next); };
  const admin = api?.admin ?? null;
  // a hidden section's address (e.g. an old #pm bookmark) opens the board
  const shownView = visibleViews(plan).some(([k]) => k === view) ? view : "board";

  return <>
    <header className="topbar">
      <a className="brand" href="#board"><span className="logo"><Icon name="logo" size={26} /></span>
        <span className="brand-text">Hirata Cleaning Plan<span className="brand-sub">Loader tool cleaning</span></span><span className="version">v{hcpConfig().version}-pa</span></a>
      <div className="topbar-right">
        {plan ? <nav className="nav">{visibleViews(plan).map(([k, l]) => <a key={k} href={`#${k}`} className={shownView === k ? "active" : ""}>{l}</a>)}</nav> : null}
        {plan ? <span className="admin-chip" title={currentUser.email}><Icon name="user" size={14} />{admin ? `Admin: ${admin.name}` : api?.actor ? api.actor.name : currentUser.name}</span> : null}
        <button type="button" className="theme-btn" title={`Switch to ${theme === "teal" ? "Light" : "Dark"} theme`} aria-label="Switch theme" onClick={toggleTheme}>
          <Icon name={theme === "teal" ? "sun" : "moon"} size={15} />{theme === "teal" ? " Light" : " Dark"}</button>
      </div>
    </header>
    <main id="main">
      {plan === undefined && !error ? <p className="muted">Starting…</p> : null}
      {error ? <div className="center-card"><h2>Hirata Cleaning Plan</h2><p className="form-error">{error}</p><button type="button" className="btn" onClick={() => void reload()}>Try again</button></div> : null}
      {plan === null && !error ? <FirstRun user={currentUser} onCreated={async () => { await reload(); toast("Plan created with the 12 cleaning tools."); window.location.hash = "#settings"; }} /> : null}
      {api ? <PlanCtx.Provider value={api}>
        {needsAdminSetup(api.plan) && currentUser.source === "power-apps" ? <div className="card setup-banner" role="status">
          <b>First-time setup.</b> No Admin has an email yet, so everyone signed in counts as Admin. Open Settings → Users, add your email ({currentUser.email}) to your user (role Admin), then add the others with their email.</div> : null}
        {!api.actor ? <div className="card setup-banner" role="status">You are signed in as {currentUser.name} ({currentUser.email}), who is not in the list of people. Ask an Admin to add you with this email in Settings → Users. Until then you can look but not complete or postpone.</div> : null}
        <PageErrorBoundary page={shownView}><Page view={shownView} /></PageErrorBoundary>
      </PlanCtx.Provider> : null}
    </main>
  </>;
}

function routeOf(hash: string) {
  const k = (hash || "#board").slice(1).split("/")[0];
  return VIEWS.some(([v]) => v === k) ? k : "board";
}

function Page({ view }: { view: string }) {
  const { admin } = usePlan();
  switch (view) {
    case "pm": return <PmPage />;
    case "magazines": return <MagazinesPage />;
    case "history": return <HistoryPage />;
    case "analytics": return <AnalyticsPage />;
    case "settings": return admin ? <SettingsPage /> : <div className="center-card"><h2>Settings</h2><p>Settings are for Admins. An Admin gives you the Admin role in Settings → Users (with your Microsoft email).</p></div>;
    default: return <BoardPage />;
  }
}

/** First run: the storage has no plan yet. */
function FirstRun({ user, onCreated }: { user: CurrentUser; onCreated: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return <div className="center-card">
    <h2>Create a new cleaning plan</h2>
    <p>There is no plan yet. This creates it with the 12 loader tools, the 6 operators and the first Admin (Khurana). The PM tools and the 35 magazines are set up too, but stay hidden until an Admin shows them in Settings → General.</p>
    {user.source === "power-apps" ? <p className="muted">You ({user.email}) are linked to the first Admin, so you can manage it right away.</p> : null}
    <p className="muted">If your team already has a plan, the app is connected to the wrong place: ask whoever set it up.</p>
    {msg ? <p className="form-error">{msg}</p> : null}
    <button type="button" className="btn big" disabled={busy} onClick={async () => {
      setBusy(true); setMsg(null);
      try {
        const d = await store().createPlan(null);
        if (user.source === "power-apps") {
          const first = d.users.find((u: PlanUser) => u.role === "admin");
          store().resumeAdmin(first.id);
          await store().saveUser({ ...first, email: user.email, no_pin_needed: true });
        }
        await onCreated();
      } catch (e) { setMsg(errorText(e)); setBusy(false); }
    }}>Create new plan</button>
  </div>;
}
