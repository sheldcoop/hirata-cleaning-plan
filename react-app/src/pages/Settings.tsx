/**
 * Settings, Admins only (was js/views/settings.js): Cleaning tools, PM tools, Magazines, Users,
 * One-off cleaning, General. Changes for Power Apps: users carry their Microsoft email and Admins
 * need no PIN; General has Download / Load the plan as a JSON file (moving from the shared drive).
 */
import { useEffect, useState } from "react";
import type { PlanVersion } from "../repositories/repository";
import { sections, usePlan } from "../App";
import { rules, store } from "../store/hcp";
import { ConfirmStep, download, errorText, Field, Modal, useToast } from "../ui/kit";
import { ToolPanel, useDialogOpen } from "./Board";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const TABS: Array<[string, string]> = [["tools", "Cleaning tools"], ["pmtools", "PM tools"], ["mags", "Magazines"], ["users", "Users"], ["oneoff", "One-off cleaning"], ["general", "General"]];

export function SettingsPage() {
  const { plan } = usePlan();
  const shown = sections(plan);
  const tabs = TABS.filter(([k]) => (k !== "pmtools" || shown.pm) && (k !== "mags" || shown.magazines));
  const [pick, setTab] = useState("tools");
  const tab = tabs.some(([k]) => k === pick) ? pick : "tools";
  const [showArchived, setShowArchived] = useState(false);
  const [open, setOpen] = useState<React.ReactNode>(null);
  const close = () => setOpen(null);
  const ctx = { showArchived, setShowArchived, setOpen, close };
  return <>
    <h2>Settings</h2>
    <div className="tabs" role="tablist">{tabs.map(([k, l]) => <button key={k} type="button" className={`tab ${tab === k ? "active" : ""}`} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div className="tab-body">
      {tab === "tools" ? <ToolsTab {...ctx} /> : null}
      {tab === "pmtools" ? <PmToolsTab {...ctx} /> : null}
      {tab === "mags" ? <MagsTab {...ctx} /> : null}
      {tab === "users" ? <UsersTab {...ctx} /> : null}
      {tab === "oneoff" ? <OneOffTab /> : null}
      {tab === "general" ? <GeneralTab {...ctx} /> : null}
    </div>
    {open}
  </>;
}
type Ctx = { showArchived: boolean; setShowArchived: (v: boolean) => void; setOpen: (n: React.ReactNode) => void; close: () => void };

function nextDate(toolId: string) {
  const R = rules();
  const t = (store().current().tasks as Any[]).filter((x) => x.tool_id === toolId && x.status === "open").sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0];
  return t ? `${R.dayName(t.due_date).slice(0, 3)} ${R.longDate(t.due_date)}` : "–";
}

/** A confirm-only dialog (archive, restore, add from the Excel). */
function ConfirmDialog({ title, question, yesLabel, danger, onYes, onClose }: { title: string; question: string; yesLabel: string; danger?: boolean; onYes: () => Promise<unknown>; onClose: () => void }) {
  useDialogOpen();
  return <Modal title={title} onClose={onClose}><ConfirmStep question={question} yesLabel={yesLabel} danger={danger} onBack={onClose} onYes={onYes} /></Modal>;
}

function ArchiveToggle({ c }: { c: Ctx }) {
  return <label className="toggle"><input type="checkbox" checked={c.showArchived} onChange={(e) => c.setShowArchived(e.target.checked)} /> Show archived</label>;
}

function useArchiveTool(c: Ctx) {
  const { refresh } = usePlan();
  const toast = useToast();
  return (t: Any) => c.setOpen(<ConfirmDialog title={`${t.archived ? "Restore" : "Archive"} ${t.name}`} danger={!t.archived} yesLabel={t.archived ? "Yes, restore" : "Yes, archive"} onClose={c.close}
    question={t.archived ? `Restore ${t.name}? It comes back with its schedule.` : `Archive ${t.name}? It disappears from the board. Its history is kept and it can be restored.`}
    onYes={async () => { await store().archiveTool(t.id, !t.archived); c.close(); toast(`${t.name}${t.archived ? " restored." : " archived."}`); refresh(); }} />);
}

/* ------------------------------------------------------------------ cleaning tools */

function ToolsTab(c: Ctx) {
  const { plan } = usePlan();
  const R = rules();
  const archive = useArchiveTool(c);
  const list = (plan.tools as Any[]).filter((t) => !R.isPm(t) && (c.showArchived || !t.archived)).sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <div className="row-bar"><button type="button" className="btn" onClick={() => c.setOpen(<ToolForm onClose={c.close} />)}>+ Add tool</button><ArchiveToggle c={c} /></div>
    <div className="grid-wrap"><table className="list"><thead><tr>{["Tool", "Schedule", "Next cleaning", "Tool owner", "MNT owner", "Status", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list.length ? list.map((t) => <tr key={t.id} className={t.archived ? "is-archived" : ""}>
        <td className="strong">{t.name}</td><td>{R.describeSchedule(t)}</td><td>{t.archived ? "–" : nextDate(t.id)}</td><td>{t.tool_owner || "–"}</td><td>{t.mnt_owner || "–"}</td>
        <td>{t.archived ? <span className="pill s-projected">Archived</span> : <span className={`pill ${t.status === "down" ? "s-down" : "s-upcoming"}`}>{t.status === "down" ? "Down" : "Active"}</span>}</td>
        <td className="row-actions"><button type="button" className="btn small ghost" onClick={() => c.setOpen(<ToolForm tool={t} onClose={c.close} />)}>Edit</button>
          {!t.archived ? <button type="button" className="btn small ghost" onClick={() => c.setOpen(<ToolPanel toolId={t.id} onClose={c.close} />)}>{t.status === "down" ? "Reactivate" : "Tool down"}</button> : null}
          <button type="button" className="btn small ghost" onClick={() => archive(t)}>{t.archived ? "Restore" : "Archive"}</button></td></tr>)
        : <tr><td colSpan={7} className="empty">No tools.</td></tr>}</tbody></table></div>
  </>;
}

function ToolForm({ tool, onClose }: { tool?: Any; onClose: () => void }) {
  useDialogOpen();
  const { refresh } = usePlan();
  const toast = useToast();
  const R = rules();
  const isNew = !tool;
  const t = tool || { name: "", tool_owner: "", mnt_owner: "", schedule_type: "weeks", interval: 2, weekday: 2, month_day: 1, start_date: R.today() };
  const [v, setV] = useState({ name: t.name, tool_owner: t.tool_owner || "", mnt_owner: t.mnt_owner || "", schedule_type: t.schedule_type, interval: String(t.interval), weekday: String(t.weekday || 2), month_day: String(t.month_day || 1), start_date: t.start_date });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof v>) => setV((o) => ({ ...o, ...p }));
  const values = () => ({ id: isNew ? undefined : t.id, name: v.name, tool_owner: v.tool_owner, mnt_owner: v.mnt_owner, schedule_type: v.schedule_type, interval: parseInt(v.interval, 10), weekday: parseInt(v.weekday, 10), month_day: parseInt(v.month_day, 10), start_date: v.start_date });
  const x = values();
  const probe = { schedule_type: x.schedule_type, interval: x.interval, weekday: x.schedule_type === "weeks" ? x.weekday : null, month_day: x.schedule_type === "months" ? x.month_day : null, start_date: x.start_date };
  const err = R.validateSchedule(probe);
  const preview = err || `${R.describeSchedule(probe)}. Next cleanings: ${R.previewDates(probe, isNew ? x.start_date : R.maxDate(x.start_date, R.today()), 5).map((d: string) => `${R.dayName(d).slice(0, 3)} ${R.shortDate(d)}`).join(", ")}`;
  return <Modal title={isNew ? "Add tool" : `Edit ${t.name}`} onClose={onClose} wide>
    <div className="form-grid">
      <Field label="Tool name"><input maxLength={40} placeholder="e.g. LAC901" value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Tool owner"><input maxLength={80} value={v.tool_owner} onChange={(e) => set({ tool_owner: e.target.value })} /></Field>
      <Field label="MNT owner"><input maxLength={80} value={v.mnt_owner} onChange={(e) => set({ mnt_owner: e.target.value })} /></Field>
      <Field label="Repeat in"><select value={v.schedule_type} onChange={(e) => set({ schedule_type: e.target.value })}><option value="weeks">Weeks</option><option value="months">Months</option></select></Field>
      <Field label="Every" hint="weeks or months"><input type="number" min={1} max={52} step={1} className="num" value={v.interval} onChange={(e) => set({ interval: e.target.value })} /></Field>
      {v.schedule_type === "weeks" ? <Field label="On weekday"><select value={v.weekday} onChange={(e) => set({ weekday: e.target.value })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{R.DAY_NAMES[n]}</option>)}</select></Field>
        : <Field label="On day of month" hint="29–31: last day in shorter months. Weekend → next Monday."><input type="number" min={1} max={31} step={1} className="num" value={v.month_day} onChange={(e) => set({ month_day: e.target.value })} /></Field>}
      <Field label="Start date" hint={isNew ? "The first cleaning is the first schedule date on or after this." : "Changing the schedule moves the open cleaning to the new pattern."}><input type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value })} /></Field>
    </div>
    <p className={`preview ${err ? "bad" : ""}`}>{preview}</p>
    {msg ? <p className="form-error">{msg}</p> : null}
    <div className="actions"><button type="button" className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const saved = await store().saveTool(values()); onClose(); toast(`${saved.name}${isNew ? " added." : " saved."}`); refresh(); }
      catch (e) { setMsg(errorText(e)); setBusy(false); }
    }}>{isNew ? "Add tool" : "Save changes"}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
  </Modal>;
}

/* ------------------------------------------------------------------ PM tools */

function PmToolsTab(c: Ctx) {
  const { plan, refresh } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const archive = useArchiveTool(c);
  const all = (plan.tools as Any[]).filter((t) => R.isPm(t));
  const list = all.filter((t) => c.showArchived || !t.archived).sort(R.byPosThenName);
  const missing = (S.SEED_PM as Any[]).filter((s) => !all.some((t) => t.name.toUpperCase() === s[0])).length;
  return <>
    <div className="row-bar"><button type="button" className="btn" onClick={() => c.setOpen(<PmToolForm onClose={c.close} />)}>+ Add PM tool</button>
      {missing ? <button type="button" className="btn secondary" onClick={() => c.setOpen(<ConfirmDialog title="Add PM tools from the Excel" yesLabel="Yes, add" onClose={c.close}
        question={`Add the ${missing} PM tools from the PM Excel (WW47) that are not in the list yet? Existing PM tools are not changed.`}
        onYes={async () => { const added = await S.addPmTools(); c.close(); toast(`${added.length} PM tools added.`); refresh(); }} />)}>Add PM tools from the Excel ({missing})</button> : null}
      <ArchiveToggle c={c} /></div>
    <p className="muted">The PM plan tab. Only Admins mark PMs done. A tool without a start date is listed but gets no PM until you set one.</p>
    <div className="grid-wrap"><table className="list"><thead><tr>{["Tool", "MNT owner", "Schedule", "Next PM", "Status", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list.length ? list.map((t: Any) => {
        const st = t.archived ? ["s-projected", "Archived"] : t.status === "planned" ? ["s-overdue", "Not installed"] : t.status === "down" ? ["s-down", "Down"] : ["s-upcoming", "Active"];
        return <tr key={t.id} className={t.archived ? "is-archived" : ""}><td className="strong">{t.name}</td><td>{t.mnt_owner || "–"}</td><td>{R.describeAny(t)}</td><td>{t.archived ? "–" : nextDate(t.id)}</td>
          <td><span className={`pill ${st[0]}`}>{st[1]}</span></td>
          <td className="row-actions"><button type="button" className="btn small ghost" onClick={() => c.setOpen(<PmToolForm tool={t} onClose={c.close} />)}>Edit</button>
            <button type="button" className="btn small ghost" onClick={() => archive(t)}>{t.archived ? "Restore" : "Archive"}</button></td></tr>;
      }) : <tr><td colSpan={6} className="empty">No PM tools yet.</td></tr>}</tbody></table></div>
    <p className="hint">Set a PM tool down or back up from the PM plan tab (click the tool name).</p>
  </>;
}

function PmToolForm({ tool, onClose }: { tool?: Any; onClose: () => void }) {
  useDialogOpen();
  const { refresh } = usePlan();
  const toast = useToast();
  const R = rules();
  const isNew = !tool;
  const t = tool || { name: "", mnt_owner: "", schedule_type: "weeks", interval: 4, weekday: 4, month_day: 1, start_date: "", status: "active" };
  const [v, setV] = useState({ name: t.name, mnt_owner: t.mnt_owner || "", planned: t.status === "planned", schedule_type: t.schedule_type, interval: String(t.interval || 4), weekday: String(t.weekday || 4), month_day: String(t.month_day || 1), start_date: t.start_date || "" });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof v>) => setV((o) => ({ ...o, ...p }));
  const values = () => ({ id: isNew ? undefined : t.id, kind: "pm", name: v.name, tool_owner: "", mnt_owner: v.mnt_owner, planned: v.planned, schedule_type: v.schedule_type, interval: parseInt(v.interval, 10), weekday: parseInt(v.weekday, 10), month_day: parseInt(v.month_day, 10), start_date: v.start_date });
  const x = values(), none = x.schedule_type === "none";
  let preview = "", bad = false;
  if (x.planned) preview = "Not installed: no PM until it is installed.";
  else if (none) preview = "No PM for this tool.";
  else if (!x.start_date) preview = "No start date yet: the tool is listed but gets no PM.";
  else {
    const probe = { schedule_type: x.schedule_type, interval: x.interval, weekday: x.schedule_type === "weeks" ? x.weekday : null, month_day: x.schedule_type === "months" ? x.month_day : null, start_date: x.start_date };
    const e = R.validateSchedule(probe);
    bad = !!e;
    preview = e || `${R.describeSchedule(probe)}. Next PMs: ${R.previewDates(probe, R.maxDate(x.start_date, R.today()), 5).map((d: string) => `${R.dayName(d).slice(0, 3)} ${R.shortDate(d)}`).join(", ")}`;
  }
  return <Modal title={isNew ? "Add PM tool" : `Edit ${t.name}`} onClose={onClose} wide>
    <div className="form-grid">
      <Field label="Tool name"><input maxLength={40} placeholder="e.g. QVM901" value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="MNT owner"><input maxLength={80} value={v.mnt_owner} onChange={(e) => set({ mnt_owner: e.target.value })} /></Field>
      <Field label="Schedule"><select value={v.schedule_type} onChange={(e) => set({ schedule_type: e.target.value })}><option value="none">No PM</option><option value="weeks">Weeks</option><option value="months">Months</option></select></Field>
      {!none ? <Field label="Every" hint="weeks or months"><input type="number" min={1} max={52} step={1} className="num" value={v.interval} onChange={(e) => set({ interval: e.target.value })} /></Field> : null}
      {v.schedule_type === "weeks" ? <Field label="On weekday"><select value={v.weekday} onChange={(e) => set({ weekday: e.target.value })}>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{R.DAY_NAMES[n]}</option>)}</select></Field> : null}
      {v.schedule_type === "months" ? <Field label="On day of month" hint="29–31: last day in shorter months. Weekend → next Monday."><input type="number" min={1} max={31} step={1} className="num" value={v.month_day} onChange={(e) => set({ month_day: e.target.value })} /></Field> : null}
      {!none ? <Field label="Start date" hint="First PM on or after this date. Empty = no PM yet."><input type="date" value={v.start_date} onChange={(e) => set({ start_date: e.target.value })} /></Field> : null}
      <label className="toggle"><input type="checkbox" checked={v.planned} onChange={(e) => set({ planned: e.target.checked })} /> Not installed yet (red row, no PM)</label>
    </div>
    <p className={`preview ${bad ? "bad" : ""}`}>{preview}</p>
    {msg ? <p className="form-error">{msg}</p> : null}
    <div className="actions"><button type="button" className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const saved = await store().saveTool(values()); onClose(); toast(`${saved.name}${isNew ? " added." : " saved."}`); refresh(); }
      catch (e) { setMsg(errorText(e)); setBusy(false); }
    }}>{isNew ? "Add PM tool" : "Save changes"}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
  </Modal>;
}

/* ------------------------------------------------------------------ magazines */

function MagsTab(c: Ctx) {
  const { refresh } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const allMags: Any[] = S.magazines(true);
  const list = allMags.filter((m) => c.showArchived || !m.archived);
  const missing = (S.SEED_MAGAZINES as Any[]).filter((s) => !allMags.some((m) => m.sn === s[0])).length;
  const [weeks, setWeeks] = useState(String(S.magCheckWeeks()));
  const [wmsg, setWmsg] = useState("");
  return <>
    <div className="row-bar"><button type="button" className="btn" onClick={() => c.setOpen(<MagForm onClose={c.close} />)}>+ Add magazine</button>
      {missing ? <button type="button" className="btn secondary" onClick={() => c.setOpen(<ConfirmDialog title="Add magazines from the Excel" yesLabel="Yes, add" onClose={c.close}
        question={`Add the ${missing} magazines from "RnD_Magazines_checking_16-11-26" with their check of 16 Nov 2026? Existing magazines are not changed.`}
        onYes={async () => { const a = await S.addMagazines(); c.close(); toast(`${a.length} magazines added.`); refresh(); }} />)}>Add magazines from the Excel ({missing})</button> : null}
      <ArchiveToggle c={c} /></div>
    <div className="inline-setting"><span>Check each magazine every</span><input type="number" min={0} max={52} step={1} className="num" value={weeks} onChange={(e) => setWeeks(e.target.value)} aria-label="Weeks between checks" />
      <span>weeks (0 = no reminder)</span><button type="button" className="btn small" onClick={() => S.setMagCheckWeeks(weeks).then((w: number) => { toast(w ? `Magazines are due for a check after ${w} weeks.` : "Check reminder off."); refresh(); }, (e: unknown) => setWmsg(errorText(e)))}>Save</button>
      <span className="muted">{wmsg}</span></div>
    <div className="grid-wrap"><table className="list"><thead><tr>{["S/N", "CR type", "Status", "Last check", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list.length ? list.map((m) => <tr key={m.id} className={m.archived ? "is-archived" : ""}><td className="strong">{m.sn}</td><td>{m.cr_type || "–"}</td>
        <td>{m.archived ? "Archived" : S.MAG_STATUS[m.status]}</td><td>{m.last_check ? `${R.longDate(m.last_check)} · ${m.last_by_name}` : "never"}</td>
        <td className="row-actions"><button type="button" className="btn small ghost" onClick={() => c.setOpen(<MagForm mag={m} onClose={c.close} />)}>Edit</button>
          <button type="button" className="btn small ghost" onClick={() => c.setOpen(<ConfirmDialog title={`${m.archived ? "Restore" : "Archive"} ${m.sn}`} danger={!m.archived} yesLabel={m.archived ? "Yes, restore" : "Yes, archive"} onClose={c.close}
            question={m.archived ? `Restore magazine ${m.sn}?` : `Archive magazine ${m.sn}? It disappears from the list; its history is kept.`}
            onYes={async () => { await S.archiveMagazine(m.id, !m.archived); c.close(); toast(`${m.sn}${m.archived ? " restored." : " archived."}`); refresh(); }} />)}>{m.archived ? "Restore" : "Archive"}</button></td></tr>)
        : <tr><td colSpan={5} className="empty">No magazines.</td></tr>}</tbody></table></div>
  </>;
}

function MagForm({ mag, onClose }: { mag?: Any; onClose: () => void }) {
  useDialogOpen();
  const { refresh } = usePlan();
  const toast = useToast();
  const [sn, setSn] = useState(mag?.sn || "");
  const [cr, setCr] = useState(mag?.cr_type || "");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return <Modal title={mag ? `Edit ${mag.sn}` : "Add magazine"} onClose={onClose}>
    <div className="form-grid"><Field label="S/N"><input maxLength={30} placeholder="e.g. M70351" value={sn} onChange={(e) => setSn(e.target.value)} /></Field>
      <Field label="CR type"><input maxLength={20} placeholder="e.g. CR100K" list="cr-types" value={cr} onChange={(e) => setCr(e.target.value)} /></Field>
      <datalist id="cr-types"><option value="CR100" /><option value="CR100K" /></datalist></div>
    {msg ? <p className="form-error">{msg}</p> : null}
    <div className="actions"><button type="button" className="btn" disabled={busy} onClick={async () => {
      setBusy(true);
      try { const saved = await store().saveMagazine({ id: mag?.id, sn, cr_type: cr }); onClose(); toast(`${saved.sn} saved.`); refresh(); }
      catch (e) { setMsg(errorText(e)); setBusy(false); }
    }}>{mag ? "Save" : "Add magazine"}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
  </Modal>;
}

/* ------------------------------------------------------------------ users */

function UsersTab(c: Ctx) {
  const { plan, user } = usePlan();
  const list = (plan.users as Any[]).slice().sort((a, b) => a.name.localeCompare(b.name));
  return <>
    <div className="row-bar"><button type="button" className="btn" onClick={() => c.setOpen(<UserForm onClose={c.close} />)}>+ Add user</button></div>
    <p className="muted">People sign in with their Microsoft account; the email links the sign-in to a user here. Active users complete and postpone cleanings; Admins also manage settings, PMs and tools down. There is no PIN.</p>
    <div className="grid-wrap"><table className="list"><thead><tr>{["Name", "Email", "Role", "Status", "Short ID", ""].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{list.map((u) => <tr key={u.id} className={u.active ? "" : "is-archived"}>
        <td className="strong">{u.name}{u.email && u.email === user.email.toLowerCase() ? " (you)" : ""}</td><td className="mono">{u.email || <span className="muted">not linked</span>}</td>
        <td>{u.role === "admin" ? "Admin" : "Operator"}</td><td>{u.active ? "Active" : "Inactive"}</td><td className="mono muted">{u.operator_id}</td>
        <td className="row-actions"><button type="button" className="btn small ghost" onClick={() => c.setOpen(<UserForm user={u} onClose={c.close} />)}>Edit</button></td></tr>)}</tbody></table></div>
  </>;
}

function UserForm({ user, onClose }: { user?: Any; onClose: () => void }) {
  useDialogOpen();
  const { refresh } = usePlan();
  const toast = useToast();
  const u = user || { operator_id: "", name: "", role: "operator", active: true, email: "" };
  const [v, setV] = useState({ name: u.name, email: u.email || "", role: u.role, active: u.active !== false, operator_id: u.operator_id });
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof v>) => setV((o) => ({ ...o, ...p }));
  return <Modal title={user ? `Edit ${u.name}` : "Add user"} onClose={onClose}>
    <div className="form-grid">
      <Field label="Name" hint="As it should appear in the list, e.g. Marco Trummer."><input maxLength={80} value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <Field label="Microsoft account email" hint="The address the person signs in with, e.g. name@ats.net."><input type="email" maxLength={120} value={v.email} onChange={(e) => set({ email: e.target.value })} /></Field>
      <Field label="Role"><select value={v.role} onChange={(e) => set({ role: e.target.value })}><option value="operator">Operator</option><option value="admin">Admin</option></select></Field>
      <Field label="Short ID (optional)" hint="Filled in automatically; used in exports."><input maxLength={20} placeholder="automatic" className="mono" value={v.operator_id} onChange={(e) => set({ operator_id: e.target.value })} /></Field>
      <label className="toggle"><input type="checkbox" checked={v.active} onChange={(e) => set({ active: e.target.checked })} /> Active (can complete and postpone)</label>
    </div>
    {msg ? <p className="form-error">{msg}</p> : null}
    <div className="actions"><button type="button" className="btn" disabled={busy} onClick={async () => {
      if (v.email.trim() && !/^[^@\s]+@[^@\s]+$/.test(v.email.trim())) return setMsg("Enter a valid email, or leave it empty.");
      setBusy(true);
      try { const saved = await store().saveUser({ id: user?.id, operator_id: v.operator_id, name: v.name, role: v.role, active: v.active, email: v.email, pin: "", no_pin_needed: true }); onClose(); toast(`${saved.name} saved.`); refresh(); }
      catch (e) { setMsg(errorText(e)); setBusy(false); }
    }}>{user ? "Save" : "Add user"}</button><button type="button" className="btn ghost" onClick={onClose}>Cancel</button></div>
  </Modal>;
}

/* ------------------------------------------------------------------ one-off */

function OneOffTab() {
  const { plan, refresh } = usePlan();
  const toast = useToast();
  const R = rules();
  const list = (plan.tools as Any[]).filter((t) => !t.archived && !R.isPm(t)).sort((a, b) => a.name.localeCompare(b.name));
  const [tool, setTool] = useState(list[0]?.id ?? "");
  const [date, setDate] = useState<string>(R.toWorkingDay(R.today()));
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const t = list.find((x) => x.id === tool);
  return <>
    <p className="muted">A single extra cleaning outside the tool&apos;s schedule. It does not change the schedule.</p>
    {confirm && t ? <ConfirmStep question={`Add a one-off cleaning of ${t.name} on ${R.dayName(date)} ${R.longDate(date)}?`} yesLabel="Yes, add" onBack={() => setConfirm(false)}
      onYes={async () => { await store().addOneOff(t.id, date, note); setConfirm(false); setNote(""); toast("One-off cleaning added."); refresh(); }} />
      : <><div className="form-grid">
        <Field label="Tool"><select value={tool} onChange={(e) => setTool(e.target.value)}>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Date" hint="Monday to Friday."><input type="date" min={R.today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Note"><input maxLength={200} placeholder="Optional note, e.g. extra cleaning after service" value={note} onChange={(e) => setNote(e.target.value)} /></Field></div>
        {msg ? <p className="form-error">{msg}</p> : null}
        <div className="actions"><button type="button" className="btn" disabled={!list.length} onClick={() => { if (!R.isDate(date) || R.isWeekend(date) || date < R.today()) return setMsg("Choose a working day, today or later."); setMsg(null); setConfirm(true); }}>Add one-off cleaning</button></div></>}
  </>;
}

/* ------------------------------------------------------------------ general */

function GeneralTab(c: Ctx) {
  const { plan, refresh, replaceAll, repository } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const [url, setUrl] = useState(plan.settings?.teams_webhook_url || "");
  const [theme, setTheme] = useState(plan.settings?.theme_default === "teal" ? "teal" : "white");
  const [msg, setMsg] = useState<string | null>(null);
  const shown = sections(plan);
  const setSection = (key: "show_pm" | "show_magazines", on: boolean) =>
    S.saveSettings({ teams_webhook_url: plan.settings?.teams_webhook_url || "", theme_default: plan.settings?.theme_default || "white", [key]: on })
      .then(() => { toast(`${key === "show_pm" ? "PM plan" : "Magazines"} ${on ? "shown" : "hidden"} for everyone.`); refresh(); }, (e: unknown) => toast(errorText(e), "error"));
  return <>
    <section className="card">
      <h3>Sections</h3>
      <p className="muted">For now the app shows only the cleaning plan. Switch a section on to show it to everyone again (its page, its Settings tab and its part in History and Analytics). Nothing is deleted while a section is hidden.</p>
      <div className="check-row">
        <label><input type="checkbox" checked={shown.pm} onChange={(e) => setSection("show_pm", e.target.checked)} /> Show the PM plan</label>
        <label><input type="checkbox" checked={shown.magazines} onChange={(e) => setSection("show_magazines", e.target.checked)} /> Show Magazines</label>
      </div>
    </section>
    <section className="card">
      <h3>Teams reminder</h3>
      <p className="muted">Once per working day, the first person who opens the app sends &quot;due today and overdue&quot; to this Teams channel. Create the URL in Teams: channel → Workflows → &quot;Post to a channel when a webhook request is received&quot;. Inside Power Apps this call can be blocked by the company network rules: use &quot;Send test message&quot; to check.</p>
      <Field label="Teams webhook URL"><input type="url" className="wide" placeholder="https://… (empty = off)" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
      <Field label="Default theme" hint="Each person can still switch with the button in the top bar."><select value={theme} onChange={(e) => setTheme(e.target.value)}><option value="white">Light</option><option value="teal">Dark (graphite)</option></select></Field>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions">
        <button type="button" className="btn" onClick={() => S.saveSettings({ teams_webhook_url: url, theme_default: theme }).then(() => { toast("Settings saved."); refresh(); }, (e: unknown) => setMsg(errorText(e)))}>Save</button>
        <button type="button" className="btn ghost" disabled={!plan.settings?.teams_webhook_url} onClick={() => {
          const s = R.dailySummary(S.current(), R.today());
          fetch(plan.settings.teams_webhook_url, { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(S.teamsPayload(s, R.today())) })
            .then(() => toast("Test message sent. Check the Teams channel."), () => toast("Could not reach Teams. Check the webhook URL and the network.", "error"));
        }}>Send test message</button>
      </div>
    </section>
    <section className="card">
      <h3>Data</h3>
      <dl className="facts">
        <dt>Last saved</dt><dd>{String(plan.saved_at || "").replace("T", " ")}{plan.saved_by ? ` by ${plan.saved_by}` : ""}</dd>
        <dt>Revision</dt><dd>{plan.revision}</dd>
        <dt>Contents</dt><dd>{(plan.tools as Any[]).filter((t) => !R.isPm(t)).length} cleaning tools, {plan.users.length} users, {plan.tasks.length} cleanings, {plan.history.length} history entries
          {!shown.pm || !shown.magazines ? <span className="muted"> (kept but hidden: {[!shown.pm ? `${(plan.tools as Any[]).filter((t) => R.isPm(t)).length} PM tools` : "", !shown.magazines ? `${(plan.magazines || []).length} magazines` : ""].filter(Boolean).join(", ")})</span> : null}</dd>
      </dl>
      <p className="muted">{repository.versions ? "The last 10 saves are kept (Earlier versions, below). " : ""}Download a copy here for your own backup, or to move the plan.</p>
      <div className="actions">
        <button type="button" className="btn ghost" onClick={() => download(`hirata_data_${R.today()}.json`, JSON.stringify(S.current(), null, 1), "application/json")}>Download the plan (JSON)</button>
        <label className="btn ghost">Load a plan file (replaces everything)…<input type="file" accept=".json,application/json" hidden onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const next = JSON.parse(String(reader.result));
              if (!next || !Array.isArray(next.tools) || !Array.isArray(next.tasks)) throw new Error("This is not a Hirata plan file (hirata_data.json).");
              c.setOpen(<ConfirmDialog title="Replace the whole plan?" danger yesLabel="Yes, replace everything" onClose={c.close}
                question={`The file has ${next.tools.length} tools, ${next.users?.length ?? 0} users, ${next.tasks.length} cleanings and ${next.history?.length ?? 0} history entries. Everything stored now is replaced.`}
                onYes={async () => { await replaceAll(next); c.close(); toast("Plan loaded from the file."); }} />);
            } catch (ex) { toast(errorText(ex), "error"); }
          };
          reader.readAsText(file);
          e.target.value = "";
        }} /></label>
        <button type="button" className="btn ghost" onClick={() => S.addStandardOperators().then((added: string[]) => { toast(added.length ? `Added ${added.join(", ")}.` : "All standard operators are already in the list."); refresh(); }, (e: unknown) => toast(errorText(e), "error"))}>
          Add missing standard operators ({S.SEED_OPERATORS.length} names)</button>
      </div>
    </section>
    <VersionsSection c={c} />
  </>;
}

/** JSON mode keeps the last 10 saves; an Admin can put one of them back (as a new save). */
function VersionsSection({ c }: { c: Ctx }) {
  const { plan, repository, replaceAll } = usePlan();
  const toast = useToast();
  const [list, setList] = useState<PlanVersion[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!repository.versions) return;
    repository.versions().then(setList, (e) => setErr(errorText(e)));
  }, [repository, plan.revision]);
  if (!repository.versions || !repository.loadVersion) return null;
  const older = (list ?? []).filter((v) => v.revision !== plan.revision);
  return <section className="card">
    <h3>Earlier versions</h3>
    <p className="muted">The last 10 saves are kept. Restoring one puts it back as a new save; the current plan stays in this list, so you can undo the restore.</p>
    {err ? <p className="form-error">{err}</p> : null}
    {list === null && !err ? <p className="muted">Loading…</p> : null}
    {list && !older.length ? <p className="muted">No earlier versions yet.</p> : null}
    {older.length ? <table className="list compact"><thead><tr><th>Revision</th><th>Saved</th><th>By</th><th></th></tr></thead><tbody>
      {older.map((v) => <tr key={v.revision}><td>{v.revision}</td><td>{String(v.saved_at || "").replace("T", " ").slice(0, 16)}</td><td>{v.saved_by || ""}</td>
        <td><button type="button" className="btn ghost small" onClick={() => c.setOpen(<ConfirmDialog title={`Restore revision ${v.revision}?`} danger yesLabel="Yes, restore"
          onClose={c.close} question={`The plan goes back to how it was on ${String(v.saved_at || "").replace("T", " ").slice(0, 16)}. Changes made after that are replaced (they stay in this list).`}
          onYes={async () => { const old = await repository.loadVersion!(v.revision); if (!old) throw new Error("That version is no longer there."); await replaceAll(old); c.close(); toast(`Revision ${v.revision} restored.`); }} />)}>Restore</button></td></tr>)}
    </tbody></table> : null}
  </section>;
}
