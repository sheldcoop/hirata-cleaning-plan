/**
 * Magazines tab (was js/views/magazines.js): one row per magazine with its last check, Repair needed
 * flag and a "check due" reminder; a week column; Check / Plan date / Repair done for everyone (the
 * signed-in person), magazines are added or archived by Admins in Settings.
 */
import { useEffect, useState } from "react";
import { usePlan } from "../App";
import { rules, store } from "../store/hcp";
import { ConfirmStep, Field, Icon, Modal, useToast } from "../ui/kit";
import { useDialogOpen } from "./Board";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const PILL: Record<string, [string, string]> = { repair: ["s-overdue", "Repair needed"], never: ["s-projected", "Never checked"], due: ["s-postponed", "Check due"], ok: ["s-done", "OK"] };
const MED: Record<string, [string, string]> = { repair: ["m-overdue", "wrench"], never: ["m-projected", "dashed"], due: ["m-postponed", "clock"], ok: ["m-done", "check"] };
const WK: Record<string, [string, string]> = { done: ["s-done", "check"], overdue: ["s-overdue", "exclaim"], today: ["s-today", "bell"], postponed: ["s-postponed", "skip"], upcoming: ["s-upcoming", "calendar"], projected: ["s-projected", "calDots"] };
const Med = ({ st, px }: { st: string; px: number }) => <span className={`med ${MED[st][0]}`} style={{ width: px, height: px }}><Icon name={MED[st][1]} size={Math.round(px * 0.6)} /></span>;
const dd = (d?: string | null) => (d ? `${rules().dayName(d).slice(0, 3)} ${rules().shortDate(d)}` : "–");
const ago = (d: string | null, today: string) => { if (!d) return ""; const n = rules().diffDays(d, today); return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; };

/** What happens to one magazine in the chosen week. */
function weekItems(row: Any) {
  const R = rules();
  const out: Array<{ status: string; text: string }> = [];
  for (const items of row.cells) for (const it of items) {
    const d = `${R.dayName(it.date).slice(0, 3)} ${R.shortDate(it.date)}`;
    if (it.kind === "done") { const e = it.event; out.push({ status: "done", text: `${e.kind === "repair_done" ? "Repaired " : e.cleaned ? "Cleaned " : "Checked "}${d} · ${String(e.by_name || "").split(" ")[0]}` }); }
    else if (it.kind === "due") out.push({ status: it.status, text: it.carried ? `Overdue since ${d}` : `${it.status === "overdue" ? "Overdue " : it.status === "today" ? "Due today " : it.status === "postponed" ? "Planned " : "Due "}${it.status === "today" ? "" : d}` });
    else out.push({ status: "projected", text: `Next ${d}` });
  }
  return out;
}

export function MagazinesPage() {
  const { plan, admin } = usePlan();
  const R = rules(), S = store();
  const [filter, setFilter] = useState("all");
  const [week, setWeek] = useState<string>(R.today());
  const [onlyWeek, setOnlyWeek] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<{ id: string; start?: string } | null>(null);
  void plan;
  const today = R.today();
  const wb = S.magWeek(week);
  const wkById: Record<string, Array<{ status: string; text: string }>> = {};
  for (const r of wb.rows) wkById[r.mag.id] = weekItems(r);
  const weeks = S.magCheckWeeks();
  const all: Any[] = S.magazines(false);
  const c: Record<string, number> = { repair: 0, due: 0, never: 0, ok: 0 };
  for (const m of all) c[m.status]++;
  const thisWeek = all.filter((m) => m.last_check && m.last_check >= R.mondayOf(today)).length;
  const q = query.trim().toUpperCase();
  const rank: Record<string, number> = { repair: 0, never: 1, due: 2, ok: 3 };
  const list = all.filter((m) => {
    if (filter === "repair" && m.status !== "repair") return false;
    if (filter === "due" && m.status !== "due" && m.status !== "never") return false;
    if (filter === "ok" && m.status !== "ok") return false;
    if (filter === "prod" && !/^yes/i.test(m.prod_use)) return false;
    if (q && `${m.sn} ${m.cr_type} ${m.location} ${m.lot_status}`.toUpperCase().indexOf(q) < 0) return false;
    if (onlyWeek && !(wkById[m.id] || []).length) return false;
    return true;
  }).sort((a, b) => rank[a.status] - rank[b.status]);
  const tile = (key: string, st: string, label: string, value: number, sub: string) =>
    <button type="button" className={`tile ${filter === key ? "on" : ""} ${value ? "" : "zero"}`} title="Show only these" onClick={() => setFilter(filter === key ? "all" : key)}>
      <span className="tile-ico">{st === "all" ? <span className="med m-upcoming" style={{ width: 38, height: 38 }}><Icon name="magazine" size={22} /></span> : <Med st={st} px={38} />}</span>
      <span className="tile-num">{value}</span><span className="tile-label">{label}</span>{sub ? <span className="tile-sub">{sub}</span> : null}</button>;

  return <>
    <div className="board-bar">
      <div className="week-title"><div className="week-kicker">Magazines · cleaning and repair</div>
        <h2 className="week-label"><span className="wk">{all.length} magazines</span><span className="sep"> · </span>{weeks ? `check every ${weeks} week${weeks === 1 ? "" : "s"}` : "no check reminder"}</h2></div>
      <div className="bar-right"><label className="search-wrap"><Icon name="search" size={16} /><input type="search" className="mag-search" placeholder="Search S/N, CR type, location, lot…" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <button type="button" className="btn ghost" title="Print the list" onClick={() => window.print()}><Icon name="printer" size={15} /> Print</button></div>
    </div>
    <div className="summary even">
      {tile("repair", "repair", "Repair needed", c.repair, c.repair ? "waiting for repair" : "none open")}
      {tile("due", "due", "Check due", c.due + c.never, c.never ? `${c.never} never checked` : weeks ? `not checked for ${weeks} weeks` : "reminder off")}
      {tile("ok", "ok", "OK", c.ok, `${thisWeek} checked this week`)}
      {tile("prod", "all", "Production use", all.filter((m) => /^yes/i.test(m.prod_use)).length, 'marked "Yes"')}
    </div>
    <div className="board-bar mag-weekbar">
      <div className="week-nav">
        <button type="button" className="btn ghost square" title="Previous week" aria-label="Previous week" onClick={() => setWeek(R.addDays(wb.monday, -7))}><Icon name="left" size={18} /></button>
        <div className="week-title"><div className="week-kicker">{wb.isThisWeek ? "This week" : wb.monday < R.mondayOf(today) ? "Past week" : "Coming week"}</div>
          <h3 className="week-label small"><span className="wk">Week {R.isoWeek(wb.monday)}</span><span className="sep"> · </span>{R.shortDate(wb.days[0])} – {R.longDate(wb.days[4])}</h3></div>
        <button type="button" className="btn ghost square" title="Next week" aria-label="Next week" onClick={() => setWeek(R.addDays(wb.monday, 7))}><Icon name="right" size={18} /></button>
        <button type="button" className="btn ghost" disabled={wb.isThisWeek} onClick={() => setWeek(R.today())}><Icon name="calendar" size={15} /> This week</button>
      </div>
      <label className="toggle"><input type="checkbox" checked={onlyWeek} onChange={(e) => setOnlyWeek(e.target.checked)} /> Only magazines with something in week {R.isoWeek(wb.monday)}</label>
    </div>
    {filter !== "all" || q ? <p className="muted">{list.length} of {all.length} shown. <button type="button" className="link" onClick={() => { setFilter("all"); setQuery(""); }}>Show all</button></p> : null}
    <div className="grid-wrap"><table className="list mag-list">
      <thead><tr>{["Magazine", "Status", `Week ${R.isoWeek(wb.monday)}`, "Last check", "Lot status", "Location / comment", "Cart", "Prod. use", ""].map((t, i) => <th key={i} className={i === 2 ? "wk-col" : ""}>{t}</th>)}</tr></thead>
      <tbody>{list.length ? list.map((m) => {
        const p = PILL[m.status], wk = wkById[m.id] || [];
        return <tr key={m.id} className={`mag-${m.status}`}>
          <td><button type="button" className="mag-sn" title="Details and history" onClick={() => setOpen({ id: m.id })}><Icon name="magazine" size={18} /><span><b>{m.sn}</b><span className="cr">{m.cr_type || ""}</span></span></button></td>
          <td><span className={`pill ${p[0]}`}><Med st={m.status} px={16} />{p[1]}</span>{m.status === "repair" && m.repair_since ? <div className="sub">since {dd(m.repair_since)}</div> : null}</td>
          <td className="wk-col">{wk.length ? wk.map((x, i) => <span key={i} className={`wk-pill ${WK[x.status][0]}`}><Icon name={WK[x.status][1]} size={13} />{x.text}</span>) : <span className="muted">–</span>}</td>
          <td>{m.last_check ? <><div>{dd(m.last_check)} · {m.last_by_name || "–"}</div><div className="sub">{ago(m.last_check, today)}</div></> : <span className="muted">never</span>}</td>
          <td className="mono">{m.lot_status || "–"}</td><td className="wrap">{m.location || "–"}</td><td>{m.cart || "–"}</td><td>{m.prod_use || "–"}</td>
          <td className="row-actions"><button type="button" className="btn small" onClick={() => setOpen({ id: m.id, start: "check" })}><Icon name="check" size={14} /> Check</button>
            {m.needs_repair ? <button type="button" className="btn small secondary" onClick={() => setOpen({ id: m.id, start: "repair" })}><Icon name="wrench" size={14} /> Repair done</button> : null}</td>
        </tr>;
      }) : <tr><td colSpan={9} className="empty"><Icon name="magazine" size={28} /><div>{all.length ? "No magazines for this filter." : admin ? "No magazines yet. Add them in Settings → Magazines." : "No magazines yet. An Admin adds them in Settings."}</div></td></tr>}</tbody>
    </table></div>
    <p className="hint">Click Check after looking at a magazine (you can tick Cleaned and Repair needed). When a repair is finished, click Repair done. Use the week arrows to see what is due or was done in any week; click a magazine to plan it on another day.</p>
    {open ? <MagPanel magId={open.id} start={open.start} onClose={() => setOpen(null)} /> : null}
  </>;
}

function MagPanel({ magId, start, onClose }: { magId: string; start?: string; onClose: () => void }) {
  useDialogOpen();
  const { actor, refresh, reload } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const m = (S.magazines(false) as Any[]).find((x) => x.id === magId);
  const [step, setStep] = useState(start === "check" ? "check" : start === "repair" && m?.needs_repair ? "repair" : "menu");
  const due = m ? R.magDue(m, S.magCheckWeeks(), R.today()) : null;
  const [f, setF] = useState({ cart: m?.cart || "", prod: m?.prod_use || "", lot: m?.lot_status || "", where: m?.location || "", cleaned: false, repair: !!m?.needs_repair, comment: "", date: due || "", reason: "", confirm: false });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!m) { onClose(); void reload(); } }, [m]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null;
  const events: Any[] = S.magEvents(m.id);
  const p = PILL[m.status];
  const finish = (text: string) => { onClose(); toast(text); refresh(); };
  const act = async (pr: Promise<unknown>) => { try { await pr; } catch (e) { if (/changed by|conflict/i.test(String((e as Any)?.message))) { toast(String((e as Any).message), "error"); onClose(); await reload(); } throw e; } };
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const noActor = <p className="form-error">You are not in the list of people yet. Ask an Admin to add you with your Microsoft email in Settings → Users.</p>;
  const yn = (label: string, key: "cart" | "prod", withX?: boolean) => <Field label={label}><select value={f[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<typeof f>)}>
    {[["", "–"], ["Yes", "Yes"], ...(withX ? [["Yes / X", "Yes / X"]] : []), ["No", "No"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>;
  let area: React.ReactNode;
  if (step === "menu") area = <div className="actions">
    <button type="button" className="btn" onClick={() => setStep("check")}><Icon name="check" size={16} /> Check</button>
    <button type="button" className="btn ghost" onClick={() => setStep("plan")}><Icon name="calendar" size={16} /> Plan date</button>
    {m.needs_repair ? <button type="button" className="btn secondary" onClick={() => setStep("repair")}><Icon name="wrench" size={16} /> Repair done</button> : null}</div>;
  else if (!actor) area = noActor;
  else if (step === "check") area = f.confirm
    ? <ConfirmStep question={`${actor.name}: save the check of ${m.sn}${f.repair ? " (repair needed)" : " (OK)"}?`} yesLabel="Yes, save" onBack={() => set({ confirm: false })}
      onYes={async () => { await act(S.magCheck(m.id, actor.id, { cart: f.cart, prod_use: f.prod, lot_status: f.lot, comment: f.where, cleaned: f.cleaned, repair_needed: f.repair })); finish(`${m.sn} checked${f.repair ? ", repair needed." : "."}`); }} />
    : <><h3>Check magazine {m.sn}</h3><div className="form-grid">
      <Field label="Checked by"><input value={actor.name} readOnly /></Field>
      <Field label="Lot status"><input maxLength={60} placeholder="Lot number / Dummies / Empty" value={f.lot} onChange={(e) => set({ lot: e.target.value })} /></Field>
      {yn("Cart", "cart", true)}{yn("Can production use?", "prod")}</div>
      <Field label="Location / comment" hint="What you found and where it is. If it needs repair, say what is wrong."><input maxLength={200} placeholder="e.g. in Stocker, WIP OVC, shutter loose" value={f.where} onChange={(e) => set({ where: e.target.value })} /></Field>
      <div className="check-row"><label className="toggle"><input type="checkbox" checked={f.cleaned} onChange={(e) => set({ cleaned: e.target.checked })} /> Cleaned</label>
        <label className="toggle danger-text"><input type="checkbox" checked={f.repair} onChange={(e) => set({ repair: e.target.checked })} /> Repair needed</label></div>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn" onClick={() => { if (f.repair && !f.where.trim()) return setMsg("Repair needed: write what is wrong in the comment."); setMsg(null); set({ confirm: true }); }}>Continue</button>
        <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else if (step === "repair") area = f.confirm
    ? <ConfirmStep question={`${actor.name}: repair of ${m.sn} is finished?`} yesLabel="Yes, repaired" onBack={() => set({ confirm: false })} onYes={async () => { await act(S.magRepairDone(m.id, actor.id, f.comment)); finish(`${m.sn} repaired.`); }} />
    : <><h3>Repair done</h3>{m.repair_note ? <p className="muted">Problem: {m.repair_note}</p> : null}
      <Field label="Repaired by"><input value={actor.name} readOnly /></Field>
      <Field label="Comment"><textarea rows={2} maxLength={500} placeholder="What was done? (optional)" value={f.comment} onChange={(e) => set({ comment: e.target.value })} /></Field>
      <div className="actions"><button type="button" className="btn" onClick={() => set({ confirm: true })}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else {
    const target = f.date ? R.toWorkingDay(f.date) : "";
    area = f.confirm
      ? <ConfirmStep question={`${actor.name}: plan ${m.sn} for ${R.dayName(target)} ${R.longDate(target)}?`} yesLabel="Yes, plan" onBack={() => set({ confirm: false })}
        onYes={async () => { await act(S.magPlan(m.id, actor.id, f.date, f.reason)); finish(`${m.sn} planned for ${R.dayName(target).slice(0, 3)} ${R.shortDate(target)}.`); }} />
      : <><h3>Plan the next cleaning of {m.sn}</h3>{due ? <p className="muted">Currently due: {R.dayName(due)} {R.longDate(due)}</p> : null}
        <Field label="Date" hint="A weekend date moves to Monday."><input type="date" min={R.today()} value={f.date} onChange={(e) => set({ date: e.target.value })} /></Field>
        <Field label="Reason"><input maxLength={200} placeholder="Why? (optional)" value={f.reason} onChange={(e) => set({ reason: e.target.value })} /></Field>
        {msg ? <p className="form-error">{msg}</p> : null}
        <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(f.date) || f.date < R.today()) return setMsg("Choose a date, today or later."); setMsg(null); set({ confirm: true }); }}>Continue</button>
          <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  }
  return <Modal title={`Magazine ${m.sn}${m.cr_type ? ` · ${m.cr_type}` : ""}`} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className={`pill ${p[0]}`}><Med st={m.status} px={18} />{p[1]}</span></dd>
      {m.needs_repair ? <><dt>Repair</dt><dd>since {dd(m.repair_since)}{m.repair_note ? ` – ${m.repair_note}` : ""}</dd></> : null}
      <dt>Last check</dt><dd>{m.last_check ? `${dd(m.last_check)} ${m.last_check.slice(0, 4)} · ${m.last_by_name}` : "never"}</dd>
      <dt>Lot status</dt><dd>{m.lot_status || "–"}</dd>
      <dt>Location / comment</dt><dd>{m.location || "–"}</dd>
      <dt>Cart / prod. use</dt><dd>{m.cart || "–"} / {m.prod_use || "–"}</dd>
      {m.cleaned_at ? <><dt>Last cleaned</dt><dd>{dd(m.cleaned_at)}</dd></> : null}
    </dl>
    {events.length ? <details className="events"><summary>History ({events.length})</summary><ul>{events.slice(0, 30).map((e, i) => <li key={i}>{e.kind === "check"
      ? <><b>{e.repair_needed ? "Check · repair needed" : "Check"}</b> · {e.by_name} · {R.shortDate(e.date)} {e.date.slice(0, 4)}{e.cleaned ? " · cleaned" : ""}{e.lot_status ? ` · lot ${e.lot_status}` : ""}{e.comment ? ` · ${e.comment}` : ""}</>
      : <><b>Repair done</b> · {e.by_name} · {R.shortDate(e.date)} {e.date.slice(0, 4)}{e.comment ? ` · ${e.comment}` : ""}</>}</li>)}</ul></details> : null}
    <div className="action-area">{area}</div>
  </Modal>;
}
