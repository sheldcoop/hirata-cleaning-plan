/**
 * The weekly cleaning grid (was js/views/board.js): tools x Monday-Friday, summary strip, the cleaning
 * panel (Complete / Postpone; Admin: change date, delete, reopen), the next-cycle panel (Admin: move,
 * skip, restore) and the tool panel (Admin: tool down / reactivate). Drag a cleaning to another day of
 * its row to postpone or move it. All rules come from the legacy store.
 */
import { useEffect, useState } from "react";
import { usePlan } from "../App";
import { rules, store } from "../store/hcp";
import { ConfirmStep, Field, Icon, Modal, useToast } from "../ui/kit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const ONLY_KEY = "hcp_only_due";
export const LABEL: Record<string, [string, string]> = {
  done: ["check", "Done"], overdue: ["exclaim", "Overdue"], today: ["bell", "Today"], postponed: ["skip", "Postponed"],
  upcoming: ["calendar", "Scheduled"], down: ["power", "Tool down"], projected: ["calDots", "Next cycle"], skipped: ["ban", "Skipped"],
};
const STATUS_TEXT: Record<string, string> = { done: "Done", overdue: "Overdue", today: "Today", postponed: "Postponed", upcoming: "Scheduled", down: "Tool down" };

/** Round status badge (medallion). */
export function Med({ st, size = 24 }: { st: string; size?: number }) {
  return <span className={`med m-${st}`} style={{ width: size, height: size }}><Icon name={LABEL[st]?.[0] ?? "circle"} size={Math.round(size * 0.6)} /></span>;
}
/** Coloured tool badge with the tool letters (hue from the name). */
export function Avatar({ name }: { name: string }) {
  let h = 0; for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
  return <span className="avatar" style={{ ["--h" as string]: h }}>{name.replace(/\d+$/, "").slice(0, 3)}</span>;
}
/** Tell the shell a dialog is open (the minute refresh waits meanwhile). */
export function useDialogOpen() {
  const { setDialogOpen } = usePlan();
  useEffect(() => { setDialogOpen(true); return () => setDialogOpen(false); }, [setDialogOpen]);
}
const readLS = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

type Open = { kind: "task"; taskId: string; moveTo?: string } | { kind: "cycle"; tool: Any; item: Any; moveTo?: string } | { kind: "tool"; toolId: string } | null;

export function BoardPage() {
  const { plan, admin } = usePlan();
  const R = rules(), S = store();
  const [week, setWeek] = useState<string>(R.today());
  const [only, setOnly] = useState(() => readLS(ONLY_KEY) === "1");
  const [focus, setFocus] = useState("");
  const [open, setOpen] = useState<Open>(null);
  const [drag, setDrag] = useState<{ kind: "task" | "cycle"; toolId: string; date: string; taskId?: string; item?: Any } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  void plan;   // redraw when the plan changes
  const today = R.today();
  const b = S.board(week);

  // summary strip
  const c = { planned: 0, done: 0, today: 0, overdue: 0, postponed: 0, down: 0, overdueAll: 0 };
  for (const r of b.rows) {
    if (r.tool.status === "down") c.down++;
    for (const items of r.cells) for (const it of items) {
      if (it.carried || it.skipped) continue;
      c.planned++;
      if (it.status === "done") c.done++; else if (it.status === "today") c.today++; else if (it.status === "overdue") c.overdue++; else if (it.status === "postponed") c.postponed++;
    }
  }
  c.overdueAll = S.current().tasks.filter((t: Any) => {
    const tool = S.current().tools.find((x: Any) => x.id === t.tool_id);
    return tool && !tool.archived && !R.isPm(tool) && R.taskStatus(t, tool, today) === "overdue";
  }).length;
  const pct = c.planned ? Math.round((100 * c.done) / c.planned) : 0;
  const tile = (key: string, label: string, value: number, sub: string) =>
    <button type="button" className={`tile t-${key} ${focus === key ? "on" : ""} ${value ? "" : "zero"}`} title="Highlight on the board" onClick={() => setFocus(focus === key ? "" : key)}>
      <span className="tile-ico"><Med st={key} size={38} /></span><span className="tile-num">{value}</span><span className="tile-label">{label}</span>{sub ? <span className="tile-sub">{sub}</span> : null}</button>;

  const rows = b.rows.filter((r: Any) => !only || r.hasItems);
  const canDrop = (toolId: string, d: string) => drag && toolId === drag.toolId && d !== drag.date && d >= today;

  return <>
    <div className="board-bar">
      <div className="week-nav">
        <button type="button" className="btn ghost square" title="Previous week" aria-label="Previous week" onClick={() => setWeek(R.addDays(b.monday, -7))}><Icon name="left" size={18} /></button>
        <div className="week-title">
          <div className="week-kicker">{b.isThisWeek ? "This week" : b.monday < R.mondayOf(today) ? "Past week" : "Coming week"}</div>
          <h2 className="week-label"><span className="wk">Week {R.isoWeek(b.monday)}</span><span className="sep"> · </span>{R.shortDate(b.days[0])} – {R.longDate(b.days[4])}</h2>
        </div>
        <button type="button" className="btn ghost square" title="Next week" aria-label="Next week" onClick={() => setWeek(R.addDays(b.monday, 7))}><Icon name="right" size={18} /></button>
        <button type="button" className="btn ghost" disabled={b.isThisWeek} onClick={() => setWeek(R.today())}><Icon name="calendar" size={15} /> Today</button>
      </div>
      <div className="bar-right">
        <label className="toggle"><input type="checkbox" checked={only} onChange={(e) => { setOnly(e.target.checked); try { localStorage.setItem(ONLY_KEY, e.target.checked ? "1" : "0"); } catch { /* */ } }} /> Only tools with something this week</label>
        <button type="button" className="btn ghost" title="Print this week" onClick={() => window.print()}><Icon name="printer" size={15} /> Print</button>
      </div>
    </div>

    <div className="summary">
      <div className="progress-card"><div className="ring" style={{ ["--p" as string]: pct }}><span>{pct}%</span></div>
        <div><div className="tile-label">Week progress</div><div className="progress-text">{c.done} of {c.planned} cleanings done</div></div></div>
      {tile("today", "Today", b.isThisWeek ? c.today : 0, b.isThisWeek ? `${R.dayName(today).slice(0, 3)} ${R.shortDate(today)}` : "not this week")}
      {tile("overdue", "Overdue", c.overdueAll, c.overdueAll ? "needs action" : "all on time")}
      {tile("postponed", "Postponed", c.postponed, "this week")}
      {tile("done", "Done", c.done, "this week")}
      {tile("down", "Tools down", c.down, c.down ? "cleanings paused" : "all running")}
    </div>

    <div className="grid-wrap"><table className={`grid ${focus ? `focus focus-${focus}` : ""} ${drag ? "dragging" : ""}`}>
      <thead><tr><th className="tool-col">Tool</th>{b.days.map((d: string) => <th key={d} className={d === today ? "is-today" : d < today ? "is-past" : ""}>
        <span className="dname">{R.dayName(d).slice(0, 3)}</span> <span className="dnum">{R.shortDate(d)}</span>{d === today ? <span className="today-pill">Today</span> : null}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.map((r: Any) => {
        const t = r.tool;
        return <tr key={t.id} className={`${t.status === "down" ? "is-down" : ""} ${drag?.toolId === t.id ? "drag-row" : ""}`}>
          <th className="tool-col" scope="row"><div className="tool-line"><Avatar name={t.name} /><div className="tool-meta">
            <div className="tool-top"><button type="button" className="tool-name" title="Tool details" onClick={() => setOpen({ kind: "tool", toolId: t.id })}>{t.name}</button>
              {t.status === "down" ? <span className="badge down" title={t.down_reason || ""}>DOWN</span> : <span className="dot dot-ok" title="Active" />}</div>
            <div className="sched">{R.describeSchedule(t)}</div></div></div></th>
          {r.cells.map((items: Any[], i: number) => {
            const d = b.days[i];
            const key = `${t.id}|${d}`;
            return <td key={d} className={`${d === today ? "is-today" : d < today ? "is-past" : ""} ${over === key ? "drop-ok" : ""}`} data-tool={t.id} data-date={d}
              onDragOver={(e) => { if (canDrop(t.id, d)) { e.preventDefault(); setOver(key); } }}
              onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => {
                if (!canDrop(t.id, d)) return;
                e.preventDefault();
                const info = drag!; setDrag(null); setOver(null);
                if (info.kind === "task") setOpen({ kind: "task", taskId: info.taskId!, moveTo: d });
                else setOpen({ kind: "cycle", tool: t, item: info.item, moveTo: d });
              }}>
              {items.map((it: Any, k: number) => <Chip key={k} it={it} tool={t} isAdmin={!!admin}
                onOpen={() => it.kind === "projected" ? setOpen({ kind: "cycle", tool: t, item: it }) : setOpen({ kind: "task", taskId: it.task.id })}
                onDragStart={(info) => setDrag(info)} onDragEnd={() => { setDrag(null); setOver(null); }} />)}
            </td>;
          })}
        </tr>;
      }) : <tr><td colSpan={6} className="empty"><Icon name="calendar" size={28} /><div>{b.rows.length ? "Nothing planned this week." : "No tools yet. An Admin adds tools in Settings."}</div></td></tr>}</tbody>
    </table></div>

    <div className="legend">{["upcoming", "today", "overdue", "postponed", "done", "down", "projected"].map((st) => <span key={st} className="legend-item"><Med st={st} size={20} />{LABEL[st][1]}</span>)}</div>
    <p className="hint dnd-hint">Tip: drag a cleaning to another day in its row to postpone or move it.{admin ? " Admins can also drag or click a next cycle to move or skip it." : ""}</p>

    {open?.kind === "task" ? <TaskPanel taskId={open.taskId} moveTo={open.moveTo} onClose={() => setOpen(null)} /> : null}
    {open?.kind === "cycle" ? <CyclePanel tool={open.tool} it={open.item} moveTo={open.moveTo} onClose={() => setOpen(null)} /> : null}
    {open?.kind === "tool" ? <ToolPanel toolId={open.toolId} onClose={() => setOpen(null)} /> : null}
  </>;
}

function Chip({ it, tool, isAdmin, onOpen, onDragStart, onDragEnd }: { it: Any; tool: Any; isAdmin: boolean; onOpen: () => void; onDragStart: (i: Any) => void; onDragEnd: () => void }) {
  const R = rules(), S = store();
  if (it.kind === "projected") {
    const st = it.skipped ? "skipped" : "projected";
    const sub = it.skipped ? "not cleaned this cycle" : it.moved ? `moved from ${R.dayName(it.pattern).slice(0, 3)} ${R.shortDate(it.pattern)}` : "";
    const body = <><Med st={st} size={22} /><span className="chip-text"><span className="chip-main">{LABEL[st][1]}</span>{sub ? <span className="chip-sub">{sub}</span> : null}</span></>;
    const cls = `chip s-${st} ${it.moved ? "is-moved" : ""}`;
    if (!isAdmin) return <span className={cls} title="Comes from the schedule. An Admin can move or skip it.">{body}</span>;
    const canDrag = !it.skipped;
    return <button type="button" className={`${cls} admin`} title={`Admin: click to move or skip${canDrag ? " · drag to another day" : ""}`} draggable={canDrag}
      onDragStart={(e) => { if (!canDrag) return; try { e.dataTransfer.setData("text/plain", tool.id); e.dataTransfer.effectAllowed = "move"; } catch { /* */ } onDragStart({ kind: "cycle", toolId: tool.id, date: it.date, item: it }); }}
      onDragEnd={onDragEnd} onClick={onOpen}>{body}</button>;
  }
  const t = it.task;
  let main = LABEL[it.status][1], sub = "";
  if (it.carried) { main = "Overdue"; sub = `since ${R.dayName(it.date).slice(0, 3)} ${R.shortDate(it.date)}`; }
  else if (it.status === "done") {
    const u = S.current().users.find((x: Any) => x.id === t.completed_by);
    main = u ? u.name.split(" ")[0] : "Done";
    sub = `done ${String(t.completed_at).slice(11, 16)}`;
  } else if (t.postpone_count > 0 && t.due_date !== t.pattern_date && !t.is_one_off) sub = `from ${R.dayName(t.pattern_date).slice(0, 3)} ${R.shortDate(t.pattern_date)}`;
  const canDrag = t.status === "open" && tool.status !== "down";
  return <button type="button" className={`chip s-${it.status}`} title={it.status === "done" ? "Open details" : "Click to complete or postpone · drag to another day"} draggable={canDrag}
    onDragStart={(e) => { if (!canDrag) return; try { e.dataTransfer.setData("text/plain", tool.id); e.dataTransfer.effectAllowed = "move"; } catch { /* */ } onDragStart({ kind: "task", toolId: tool.id, date: t.due_date, taskId: t.id }); }}
    onDragEnd={onDragEnd} onClick={onOpen}>
    <Med st={it.status} size={26} /><span className="chip-text"><span className="chip-main">{main}</span>{sub ? <span className="chip-sub">{sub}</span> : null}</span>
    {t.is_one_off ? <span className="tag">one-off</span> : null}
    {t.completion_comment && it.status === "done" ? <span className="tag" title={t.completion_comment}><Icon name="message" size={13} /></span> : null}
  </button>;
}

/* ------------------------------------------------------------------ cleaning panel */

export function TaskPanel({ taskId, moveTo, onClose }: { taskId: string; moveTo?: string; onClose: () => void }) {
  useDialogOpen();
  const { actor, admin, refresh, reload } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const info = S.taskDetails(taskId);
  const [step, setStep] = useState<string>(moveTo && info?.task.status === "open" ? "postpone" : "menu");
  const [f, setF] = useState({ comment: "", date: moveTo || "", reason: "", confirm: false });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!info) { onClose(); void reload(); } }, [info]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!info) return null;
  const t = info.task, tool = info.tool;
  const isAdmin = !!admin;
  const title = `${tool.name} · ${R.dayName(t.due_date)} ${R.longDate(t.due_date)}`;

  function done(text: string, undoToken?: unknown) {
    onClose(); refresh();
    toast(text, "ok", undoToken ? { ms: 10000, action: { label: "Undo", fn: () => { S.undo(undoToken).then(() => { toast("Undone."); refresh(); }, (e: Any) => { toast(e.message, "error"); void reload(); }); } } } : undefined);
  }
  /** A conflict (someone else changed it) closes the panel and refreshes, like the original. */
  async function act(p: Promise<Any>): Promise<Any> {
    try { return await p; } catch (e) { const x = e as Any; if (x?.code === "conflict" || /changed by/i.test(String(x?.message))) { toast(String(x.message), "error"); onClose(); await reload(); } throw e; }
  }
  const noActor = <p className="form-error">You are not in the list of people yet. Ask an Admin to add you with your Microsoft email in Settings → Users.</p>;
  const auto = R.nextWorkingDay(R.maxDate(t.due_date, R.today()));

  let area: React.ReactNode = null;
  if (step === "menu") {
    const buttons: React.ReactNode[] = [];
    if (t.status === "open") {
      buttons.push(<button key="c" type="button" className="btn" onClick={() => { setStep("complete"); setF({ ...f, confirm: false }); }}><Icon name="check" size={16} /> Complete</button>);
      buttons.push(<button key="p" type="button" className="btn secondary" onClick={() => { setStep("postpone"); setF({ ...f, confirm: false }); }}><Icon name="clock" size={16} /> Postpone</button>);
    }
    if (isAdmin && t.status === "open") {
      buttons.push(<button key="e" type="button" className="btn ghost" onClick={() => { setStep("edit"); setF({ ...f, date: t.due_date, confirm: false }); }}>Change date</button>);
      buttons.push(<button key="d" type="button" className="btn ghost danger-text" onClick={() => setStep("delete")}>Delete</button>);
    }
    if (isAdmin && t.status === "completed") buttons.push(<button key="r" type="button" className="btn ghost" onClick={() => setStep("reopen")}>Reopen</button>);
    area = <>{!buttons.length ? <p className="muted">Only an Admin can change a completed cleaning.</p> : null}<div className="actions">{buttons}</div></>;
  } else if (step === "complete") {
    area = !actor ? noActor : f.confirm
      ? <ConfirmStep question={`Confirm cleaning completed for ${tool.name} by ${actor.name}?`} yesLabel="Yes, completed" onBack={() => setF({ ...f, confirm: false })}
        onYes={async () => { const r = await act(S.complete(t.id, actor.id, f.comment)); done(`${tool.name} completed.${r.next ? ` Next: ${R.dayName(r.next.due_date).slice(0, 3)} ${R.shortDate(r.next.due_date)}.` : ""}`, r.undo); }} />
      : <><h3>Complete cleaning</h3><Field label="Done by"><input value={actor.name} readOnly /></Field>
        <Field label="Comment"><textarea rows={3} maxLength={1000} placeholder="Any problem? Write it here (optional)" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
        <div className="actions"><button type="button" className="btn" onClick={() => setF({ ...f, confirm: true })}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  } else if (step === "postpone") {
    const target = f.date ? R.toWorkingDay(f.date) : auto;
    area = !actor ? noActor : f.confirm
      ? <ConfirmStep question={`${actor.name}: postpone ${tool.name} to ${R.dayName(target)} ${R.longDate(target)}?${f.date && target !== f.date ? " (the chosen date is a weekend)" : ""}`} yesLabel="Yes, postpone" onBack={() => setF({ ...f, confirm: false })}
        onYes={async () => { const r = await act(S.postpone(t.id, actor.id, f.date, f.reason)); done(`${tool.name} postponed to ${R.dayName(r.task.due_date).slice(0, 3)} ${R.shortDate(r.task.due_date)}.`, r.undo); }} />
      : <><h3>{moveTo ? `Move cleaning to ${R.dayName(moveTo)} ${R.shortDate(moveTo)}` : "Postpone cleaning"}</h3><Field label="Postponed by"><input value={actor.name} readOnly /></Field>
        <Field label="New date" hint={`Optional. Empty = next working day (${R.dayName(auto)} ${R.shortDate(auto)}). A weekend date moves to Monday.`}><input type="date" min={R.today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Reason"><textarea rows={2} maxLength={500} placeholder="Why? (optional), e.g. tool used by PROD" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        {msg ? <p className="form-error">{msg}</p> : null}
        <div className="actions"><button type="button" className="btn" onClick={() => { if (f.date && f.date < R.today()) return setMsg("The new date cannot be in the past."); setMsg(null); setF({ ...f, confirm: true }); }}>Continue</button>
          <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  } else if (step === "edit") {
    area = f.confirm
      ? <ConfirmStep question={`Move ${tool.name} to ${R.dayName(f.date)} ${R.longDate(f.date)}?`} yesLabel="Yes, move" onBack={() => setF({ ...f, confirm: false })} onYes={async () => { await act(S.editTask(t.id, f.date)); done("Date changed."); }} />
      : <><h3>Change date (Admin)</h3><Field label="New date" hint="Monday to Friday only."><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        {msg ? <p className="form-error">{msg}</p> : null}
        <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(f.date) || R.isWeekend(f.date)) return setMsg("Choose a working day."); setMsg(null); setF({ ...f, confirm: true }); }}>Continue</button>
          <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  } else if (step === "delete") {
    area = <ConfirmStep danger question={`Delete this cleaning of ${tool.name}?${t.is_one_off ? "" : " The schedule continues with the next date."}`} yesLabel="Yes, delete" onBack={() => setStep("menu")} onYes={async () => { await act(S.deleteTask(t.id)); done("Cleaning deleted."); }} />;
  } else if (step === "reopen") {
    area = <ConfirmStep question={`Reopen this cleaning of ${tool.name}? It becomes open again.`} yesLabel="Yes, reopen" onBack={() => setStep("menu")} onYes={async () => { await act(S.reopen(t.id)); done("Cleaning reopened."); }} />;
  }

  return <Modal title={title} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className={`pill s-${info.status}`}><Med st={info.status} size={18} />{STATUS_TEXT[info.status]}</span></dd>
      <dt>Schedule</dt><dd>{t.is_one_off ? "One-off cleaning" : R.describeSchedule(tool)}</dd>
      {t.due_date !== t.pattern_date && !t.is_one_off ? <><dt>Planned for</dt><dd>{R.dayName(t.pattern_date)} {R.longDate(t.pattern_date)}</dd></> : null}
      <dt>Tool owner</dt><dd>{tool.tool_owner || "–"}</dd>
      <dt>MNT owner</dt><dd>{tool.mnt_owner || "–"}</dd>
      {tool.status === "down" ? <><dt>Down since</dt><dd>{R.longDate(String(tool.down_since).slice(0, 10))}{tool.down_reason ? ` – ${tool.down_reason}` : ""}</dd></> : null}
      {t.status === "completed" ? <><dt>Completed</dt><dd>{info.completed_by}, {R.longDate(t.completed_at.slice(0, 10))} {t.completed_at.slice(11, 16)}</dd></> : null}
      {t.completion_comment ? <><dt>Comment</dt><dd>{t.completion_comment}</dd></> : null}
    </dl>
    {info.events.length ? <details className="events"><summary>History of this cleaning ({info.events.length})</summary><ul>{info.events.map((e: Any, i: number) =>
      <li key={i}><b>{e.label}</b> · {e.who} · {R.shortDate(e.at.slice(0, 10))} {e.at.slice(11, 16)}{e.new_date ? ` · to ${R.shortDate(e.new_date)}` : ""}{e.reason ? ` · ${e.reason}` : ""}{e.comment ? ` · ${e.comment}` : ""}</li>)}</ul></details> : null}
    <div className="action-area">{area}</div>
  </Modal>;
}

/* ------------------------------------------------------------------ next-cycle panel (Admin) */

function CyclePanel({ tool, it, moveTo, onClose }: { tool: Any; it: Any; moveTo?: string; onClose: () => void }) {
  useDialogOpen();
  const { refresh } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const [step, setStep] = useState(moveTo ? "move" : "menu");
  const [date, setDate] = useState(moveTo || it.date);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const finish = (text: string) => { onClose(); toast(text); refresh(); };
  let area: React.ReactNode;
  if (step === "menu") area = <div className="actions">
    {!it.skipped ? <button type="button" className="btn" onClick={() => setStep("move")}><Icon name="calendar" size={16} /> Move date</button> : null}
    {!it.skipped ? <button type="button" className="btn secondary" onClick={() => setStep("skip")}><Icon name="ban" size={16} /> Skip this cycle</button> : null}
    {it.moved || it.skipped ? <button type="button" className="btn ghost" onClick={() => setStep("restore")}><Icon name="undo" size={16} /> Back to normal date</button> : null}</div>;
  else if (step === "move") area = confirm
    ? <ConfirmStep question={`Move the ${tool.name} cycle of ${R.shortDate(it.pattern)} to ${R.dayName(date)} ${R.longDate(date)}?`} yesLabel="Yes, move" onBack={() => setConfirm(false)}
      onYes={async () => { await S.moveCycle(tool.id, it.nominal, date); finish(`${tool.name} cycle moved to ${R.dayName(date).slice(0, 3)} ${R.shortDate(date)}.`); }} />
    : <><h3>Move this cycle</h3><Field label="New date" hint="Monday to Friday, after the open cleaning."><input type="date" min={R.today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(date) || R.isWeekend(date) || date < R.today()) return setMsg("Choose a working day, today or later."); setMsg(null); setConfirm(true); }}>Continue</button>
        <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else if (step === "skip") area = confirm
    ? <ConfirmStep danger question={`Skip the ${tool.name} cleaning of ${R.dayName(it.pattern).slice(0, 3)} ${R.longDate(it.pattern)}?`} yesLabel="Yes, skip" onBack={() => setConfirm(false)}
      onYes={async () => { await S.skipCycle(tool.id, it.nominal, reason); finish(`${tool.name}: cycle of ${R.shortDate(it.pattern)} skipped.`); }} />
    : <><h3>Skip this cycle</h3><Field label="Reason"><input maxLength={200} placeholder="Why? (optional), e.g. shutdown" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="actions"><button type="button" className="btn danger" onClick={() => setConfirm(true)}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else area = <ConfirmStep question={`Put this ${tool.name} cycle back on its normal date (${R.dayName(it.pattern).slice(0, 3)} ${R.shortDate(it.pattern)})?`} yesLabel="Yes, restore" onBack={() => setStep("menu")}
    onYes={async () => { await S.restoreCycle(tool.id, it.nominal); finish("Cycle back on its normal date."); }} />;
  return <Modal title={`${tool.name} · Next cycle · ${R.dayName(it.date).slice(0, 3)} ${R.longDate(it.date)}`} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className="pill"><Med st={it.skipped ? "skipped" : "projected"} size={18} />{it.skipped ? "Skipped" : it.moved ? "Moved" : "Next cycle"}</span></dd>
      <dt>Normal date</dt><dd>{R.dayName(it.pattern)} {R.longDate(it.pattern)}</dd>
      {it.moved ? <><dt>Moved to</dt><dd>{R.dayName(it.date)} {R.longDate(it.date)}</dd></> : null}
      <dt>Schedule</dt><dd>{R.describeSchedule(tool)}</dd>
    </dl>
    <p className="hint">A future cycle is not open yet. Moving or skipping it changes only this one cycle; the schedule continues as normal.</p>
    <div className="action-area">{area}</div>
  </Modal>;
}

/* ------------------------------------------------------------------ tool panel */

export function ToolPanel({ toolId, onClose }: { toolId: string; onClose: () => void }) {
  useDialogOpen();
  const { admin, refresh } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const tool = S.current().tools.find((x: Any) => x.id === toolId);
  const [step, setStep] = useState("menu");
  const [reason, setReason] = useState("");
  const [date, setDate] = useState<string>(R.toWorkingDay(R.today()));
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  if (!tool) return null;
  const hist = S.history({ toolId }).slice(0, 8);
  const close = (text: string) => { toast(text); onClose(); refresh(); };
  let area: React.ReactNode;
  if (!admin) area = <p className="muted">Tool down / reactivate: for Admins.</p>;
  else if (step === "menu") area = <div className="actions">{tool.status === "down"
    ? <button type="button" className="btn" onClick={() => setStep("up")}>Reactivate tool</button>
    : <button type="button" className="btn danger" onClick={() => setStep("down")}><Icon name="ban" size={16} /> Set tool down</button>}</div>;
  else if (step === "down") area = confirm
    ? <ConfirmStep danger question={`Set ${tool.name} down? Its cleanings pause.`} yesLabel="Yes, set down" onBack={() => setConfirm(false)} onYes={async () => { await S.toolDown(tool.id, reason); close(`${tool.name} is now down.`); }} />
    : <><h3>Set tool down</h3><Field label="Reason"><textarea rows={2} maxLength={500} placeholder="Why is the tool down? e.g. no use allowed, waiting for service" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <p className="hint">Cleanings pause until the tool is reactivated.</p>
      <div className="actions"><button type="button" className="btn danger" onClick={() => setConfirm(true)}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else area = confirm
    ? <ConfirmStep question={`Reactivate ${tool.name} with the next cleaning on ${R.dayName(date)} ${R.longDate(date)}?`} yesLabel="Yes, reactivate" onBack={() => setConfirm(false)} onYes={async () => { await S.reactivate(tool.id, date); close(`${tool.name} is active again.`); }} />
    : <><h3>Reactivate tool</h3><Field label="Next cleaning on" hint="A working day, today or later."><input type="date" min={R.today()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(date) || R.isWeekend(date) || date < R.today()) return setMsg("Choose a working day, today or later."); setMsg(null); setConfirm(true); }}>Continue</button>
        <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  return <Modal title={tool.name} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className={`pill ${tool.status === "down" ? "s-down" : "s-upcoming"}`}>{tool.status === "down" ? "Tool down" : "Active"}</span></dd>
      {tool.status === "down" ? <><dt>Down since</dt><dd>{R.longDate(String(tool.down_since).slice(0, 10))}{tool.down_reason ? ` – ${tool.down_reason}` : ""}</dd></> : null}
      <dt>Schedule</dt><dd>{R.describeSchedule(tool)}</dd>
      <dt>Tool owner</dt><dd>{tool.tool_owner || "–"}</dd>
      <dt>MNT owner</dt><dd>{tool.mnt_owner || "–"}</dd>
    </dl>
    {hist.length ? <details className="events"><summary>Recent history</summary><ul>{hist.map((r: Any, i: number) =>
      <li key={i}><b>{r.action_label}</b> · {r.who || "–"} · {R.shortDate(r.date)}{r.reason ? ` · ${r.reason}` : ""}{r.comment ? ` · ${r.comment}` : ""}</li>)}</ul></details> : null}
    <div className="action-area">{area}</div>
  </Modal>;
}
