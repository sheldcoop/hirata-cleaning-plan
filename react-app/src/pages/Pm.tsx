/**
 * PM plan tab (was js/views/pm.js): weekly grid of the PM tools. Everyone can see it; only Admins mark
 * PMs done, postpone or move them and set tools down (from / until). Red row = not installed yet;
 * "Down" on every working day a tool is down.
 */
import { useEffect, useState } from "react";
import { usePlan } from "../App";
import { rules, store } from "../store/hcp";
import { ConfirmStep, Field, Icon, Modal, useToast } from "../ui/kit";
import { useDialogOpen } from "./Board";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const LABEL: Record<string, [string, string]> = {
  done: ["check", "Done"], overdue: ["exclaim", "Overdue"], today: ["bell", "Today"], postponed: ["skip", "Postponed"],
  upcoming: ["wrench", "PM"], down: ["power", "Tool down"], projected: ["calDots", "Next PM"],
};
const STATUS_TEXT: Record<string, string> = { done: "Done", overdue: "Overdue", today: "Due today", postponed: "Postponed", upcoming: "Planned", down: "Tool down" };
function Med({ st, size = 24 }: { st: string; size?: number }) {
  return <span className={`med m-${st}`} style={{ width: size, height: size }}><Icon name={LABEL[st]?.[0] ?? "circle"} size={Math.round(size * 0.6)} /></span>;
}
const dd = (d: string) => `${rules().dayName(d).slice(0, 3)} ${rules().shortDate(d)}`;

type Open = { kind: "task"; taskId: string; moveTo?: string } | { kind: "tool"; toolId: string } | null;

export function PmPage() {
  const { plan, admin } = usePlan();
  const R = rules(), S = store();
  const [week, setWeek] = useState<string>(R.today());
  const [open, setOpen] = useState<Open>(null);
  const [drag, setDrag] = useState<{ toolId: string; taskId: string; date: string } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  void plan;
  const today = R.today();
  const b = S.board(week, "pm");
  const c = { planned: 0, done: 0, today: 0, overdue: 0, down: 0, notInstalled: 0 };
  for (const r of b.rows) {
    if (r.tool.status === "planned") c.notInstalled++;
    if (R.downOn(r.tool, today)) c.down++;
    for (const items of r.cells) for (const it of items) {
      if (it.carried || it.kind === "projected") continue;
      c.planned++;
      if (it.status === "done") c.done++; else if (it.status === "today") c.today++;
    }
  }
  const d0 = S.current();
  c.overdue = d0.tasks.filter((t: Any) => { const tool = d0.tools.find((x: Any) => x.id === t.tool_id); return tool && !tool.archived && R.isPm(tool) && R.taskStatus(t, tool, today) === "overdue"; }).length;
  const tile = (key: string, label: string, value: number, sub: string) => <div className={`tile t-${key} ${value ? "" : "zero"}`}>
    <span className="tile-ico">{key === "planned-tool" ? <span className="med m-notinst" style={{ width: 38, height: 38 }}><Icon name="plus" size={22} /></span> : <Med st={key} size={38} />}</span>
    <span className="tile-num">{value}</span><span className="tile-label">{label}</span>{sub ? <span className="tile-sub">{sub}</span> : null}</div>;

  return <>
    <div className="board-bar">
      <div className="week-nav">
        <button type="button" className="btn ghost square" title="Previous week" aria-label="Previous week" onClick={() => setWeek(R.addDays(b.monday, -7))}><Icon name="left" size={18} /></button>
        <div className="week-title"><div className="week-kicker">PM plan · {b.isThisWeek ? "this week" : b.monday < R.mondayOf(today) ? "past week" : "coming week"}</div>
          <h2 className="week-label"><span className="wk">Week {R.isoWeek(b.monday)}</span><span className="sep"> · </span>{R.shortDate(b.days[0])} – {R.longDate(b.days[4])}</h2></div>
        <button type="button" className="btn ghost square" title="Next week" aria-label="Next week" onClick={() => setWeek(R.addDays(b.monday, 7))}><Icon name="right" size={18} /></button>
        <button type="button" className="btn ghost" disabled={b.isThisWeek} onClick={() => setWeek(R.today())}><Icon name="calendar" size={15} /> Today</button>
      </div>
      <div className="bar-right"><button type="button" className="btn ghost" title="Print this week" onClick={() => window.print()}><Icon name="printer" size={15} /> Print</button></div>
    </div>
    <div className="summary even">
      {tile("today", "Due today", b.isThisWeek ? c.today : 0, b.isThisWeek ? dd(today) : "not this week")}
      {tile("overdue", "Overdue", c.overdue, c.overdue ? "needs action" : "all on time")}
      {tile("done", "Done", c.done, `of ${c.planned} this week`)}
      {tile("down", "Tools down", c.down, c.down ? "no PM while down" : "all running")}
      {tile("planned-tool", "Not installed", c.notInstalled, "to be bought")}
    </div>
    <div className="grid-wrap"><table className={`grid pm-grid ${drag ? "dragging" : ""}`}>
      <thead><tr><th className="tool-col">Tool · MNT owner</th>{b.days.map((d: string) => <th key={d} className={d === today ? "is-today" : d < today ? "is-past" : ""}>
        <span className="dname">{R.dayName(d).slice(0, 3)}</span> <span className="dnum">{R.shortDate(d)}</span>{d === today ? <span className="today-pill">Today</span> : null}</th>)}</tr></thead>
      <tbody>{b.rows.length ? b.rows.map((r: Any) => {
        const t = r.tool, planned = t.status === "planned", downNow = R.downOn(t, today);
        const badge = planned ? <span className="badge notinst">NOT INSTALLED</span>
          : downNow ? <span className="badge down" title={t.down_reason || ""}>DOWN</span>
          : t.status === "down" ? <span className="badge down soft" title={`Down from ${R.longDate(t.down_from)}`}>DOWN {R.shortDate(t.down_from)}</span>
          : <span className="dot dot-ok" title="Active" />;
        return <tr key={t.id} className={`${planned ? "is-planned" : downNow ? "is-down" : ""} ${drag?.toolId === t.id ? "drag-row" : ""}`}>
          <th className="tool-col" scope="row"><div className="tool-meta"><div className="tool-top"><button type="button" className="tool-name" title="Tool details" onClick={() => setOpen({ kind: "tool", toolId: t.id })}>{t.name}</button>{badge}</div>
            <div className="sched">{t.mnt_owner ? `${t.mnt_owner} · ` : ""}{R.describeAny(t)}</div></div></th>
          {r.cells.map((items: Any[], i: number) => {
            const d = b.days[i], key = `${t.id}|${d}`, dday = r.downDays[i];
            const ok = drag && drag.toolId === t.id && d !== drag.date && d >= today && !dday;
            return <td key={d} className={`${d === today ? "is-today" : d < today ? "is-past" : ""} ${dday ? "is-dday" : ""} ${over === key ? "drop-ok" : ""}`} data-tool={t.id} data-date={d}
              onDragOver={(e) => { if (ok) { e.preventDefault(); setOver(key); } }} onDragLeave={() => setOver((o) => (o === key ? null : o))}
              onDrop={(e) => { if (!ok) return; e.preventDefault(); const id = drag!.taskId; setDrag(null); setOver(null); setOpen({ kind: "task", taskId: id, moveTo: d }); }}>
              {dday ? <span className="dbox big" title={`Down${t.down_reason ? `: ${t.down_reason}` : ""}`}><Icon name="power" size={14} /> Down</span> : null}
              {items.map((it: Any, k: number) => {
                if (it.kind === "projected") return <span key={k} className="chip s-projected" title="Next PM from the schedule"><Med st="projected" size={22} /><span className="chip-text"><span className="chip-main">Next PM</span></span></span>;
                const task = it.task;
                let main = it.status === "upcoming" ? "PM" : LABEL[it.status][1], sub = "";
                if (it.carried) { main = "Overdue"; sub = `since ${dd(it.date)}`; }
                else if (it.status === "done") sub = `done ${String(task.completed_at).slice(11, 16)}`;
                else if (task.postpone_count > 0 && task.due_date !== task.pattern_date) sub = `from ${dd(task.pattern_date)}`;
                const canDrag = !!admin && task.status === "open" && !R.downOn(t, R.today());
                return <button key={k} type="button" className={`chip s-${it.status}`} title={canDrag ? "Click to open · drag to another day" : "Open PM"} draggable={canDrag}
                  onDragStart={(e) => { if (!canDrag) return; try { e.dataTransfer.setData("text/plain", task.id); e.dataTransfer.effectAllowed = "move"; } catch { /* */ } setDrag({ toolId: t.id, taskId: task.id, date: task.due_date }); }}
                  onDragEnd={() => { setDrag(null); setOver(null); }} onClick={() => setOpen({ kind: "task", taskId: task.id })}>
                  <Med st={it.status} size={26} /><span className="chip-text"><span className="chip-main">{main}</span>{sub ? <span className="chip-sub">{sub}</span> : null}</span>
                  {task.completion_comment && it.status === "done" ? <span className="tag" title={task.completion_comment}><Icon name="message" size={13} /></span> : null}</button>;
              })}
            </td>;
          })}
        </tr>;
      }) : <tr><td colSpan={6} className="empty"><Icon name="wrench" size={28} /><div>{admin ? "No PM tools yet. Add them in Settings → PM tools." : "No PM tools yet. An Admin adds them in Settings."}</div></td></tr>}</tbody>
    </table></div>
    <div className="legend">{["upcoming", "today", "overdue", "postponed", "done", "projected"].map((st) => <span key={st} className="legend-item"><Med st={st} size={20} />{LABEL[st][1]}</span>)}
      <span className="legend-item"><span className="dbox"><Icon name="power" size={12} /></span>Down</span><span className="legend-item"><span className="nibox" />Not installed</span></div>
    <p className="hint">{admin ? "Click a PM to mark it done or postpone it, or drag it to another day in its row. Click a tool name to set it down or back up." : "Read only. An Admin marks PMs done and sets tools down."}</p>
    {open?.kind === "task" ? <PmTaskPanel taskId={open.taskId} moveTo={open.moveTo} onClose={() => setOpen(null)} /> : null}
    {open?.kind === "tool" ? <PmToolPanel toolId={open.toolId} onClose={() => setOpen(null)} /> : null}
  </>;
}

function PmTaskPanel({ taskId, moveTo, onClose }: { taskId: string; moveTo?: string; onClose: () => void }) {
  useDialogOpen();
  const { admin, refresh, reload } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const info = S.taskDetails(taskId);
  const [step, setStep] = useState(moveTo && admin && info?.task.status === "open" ? "postpone" : "menu");
  const [f, setF] = useState({ comment: "", date: moveTo || "", reason: "", confirm: false });
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { if (!info) { onClose(); void reload(); } }, [info]);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!info) return null;
  const t = info.task, tool = info.tool;
  const done = (text: string, undoToken?: unknown) => {
    onClose(); refresh();
    toast(text, "ok", undoToken ? { ms: 10000, action: { label: "Undo", fn: () => { S.undo(undoToken).then(() => { toast("Undone."); refresh(); }, (e: Any) => { toast(e.message, "error"); void reload(); }); } } } : undefined);
  };
  const auto = R.nextWorkingDay(R.maxDate(t.due_date, R.today()));
  let area: React.ReactNode;
  if (!admin) area = <p className="muted">Only an Admin can change PMs.</p>;
  else if (step === "menu") area = <div className="actions">{t.status === "open" ? <>
    <button type="button" className="btn" onClick={() => setStep("complete")}><Icon name="check" size={16} /> Done</button>
    <button type="button" className="btn secondary" onClick={() => setStep("postpone")}><Icon name="clock" size={16} /> Postpone</button>
    <button type="button" className="btn ghost" onClick={() => { setStep("edit"); setF({ ...f, date: t.due_date }); }}>Change date</button>
    <button type="button" className="btn ghost danger-text" onClick={() => setStep("delete")}>Delete</button></>
    : <button type="button" className="btn ghost" onClick={() => setStep("reopen")}>Reopen</button>}</div>;
  else if (step === "complete") area = f.confirm
    ? <ConfirmStep question={`Confirm PM done for ${tool.name}?`} yesLabel="Yes, done" onBack={() => setF({ ...f, confirm: false })}
      onYes={async () => { const r = await S.complete(t.id, null, f.comment); done(`${tool.name} PM done.${r.next ? ` Next PM: ${dd(r.next.due_date)}.` : ""}`, r.undo); }} />
    : <><h3>PM done</h3><Field label="Comment"><textarea rows={3} maxLength={1000} placeholder="Anything to note? (optional)" value={f.comment} onChange={(e) => setF({ ...f, comment: e.target.value })} /></Field>
      <div className="actions"><button type="button" className="btn" onClick={() => setF({ ...f, confirm: true })}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else if (step === "postpone") {
    const target = f.date ? R.toWorkingDay(f.date) : auto;
    area = f.confirm
      ? <ConfirmStep question={`Postpone the ${tool.name} PM to ${R.dayName(target)} ${R.longDate(target)}?`} yesLabel="Yes, postpone" onBack={() => setF({ ...f, confirm: false })}
        onYes={async () => { const r = await S.postpone(t.id, null, f.date, f.reason); done(`${tool.name} PM postponed to ${dd(r.task.due_date)}.`, r.undo); }} />
      : <><h3>{moveTo ? `Move PM to ${R.dayName(moveTo)} ${R.shortDate(moveTo)}` : "Postpone PM"}</h3>
        <Field label="New date" hint={`Optional. Empty = next working day (${R.dayName(auto)} ${R.shortDate(auto)}). A weekend date moves to Monday.`}><input type="date" min={R.today()} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <Field label="Reason"><textarea rows={2} maxLength={500} placeholder="Why? (optional)" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
        {msg ? <p className="form-error">{msg}</p> : null}
        <div className="actions"><button type="button" className="btn" onClick={() => { if (f.date && f.date < R.today()) return setMsg("The new date cannot be in the past."); setMsg(null); setF({ ...f, confirm: true }); }}>Continue</button>
          <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  } else if (step === "edit") area = f.confirm
    ? <ConfirmStep question={`Move the ${tool.name} PM to ${R.dayName(f.date)} ${R.longDate(f.date)}?`} yesLabel="Yes, move" onBack={() => setF({ ...f, confirm: false })} onYes={async () => { await S.editTask(t.id, f.date); done("Date changed."); }} />
    : <><h3>Change date</h3><Field label="New date" hint="Monday to Friday only."><input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(f.date) || R.isWeekend(f.date)) return setMsg("Choose a working day."); setMsg(null); setF({ ...f, confirm: true }); }}>Continue</button>
        <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else if (step === "delete") area = <ConfirmStep danger question={`Delete this PM of ${tool.name}? The schedule continues with the next date.`} yesLabel="Yes, delete" onBack={() => setStep("menu")} onYes={async () => { await S.deleteTask(t.id); done("PM deleted."); }} />;
  else area = <ConfirmStep question={`Reopen this PM of ${tool.name}? It becomes open again.`} yesLabel="Yes, reopen" onBack={() => setStep("menu")} onYes={async () => { await S.reopen(t.id); done("PM reopened."); }} />;
  return <Modal title={`${tool.name} · PM · ${R.dayName(t.due_date)} ${R.longDate(t.due_date)}`} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className={`pill s-${info.status}`}><Med st={info.status} size={18} />{STATUS_TEXT[info.status]}</span></dd>
      <dt>Schedule</dt><dd>{R.describeAny(tool)}</dd>
      {t.due_date !== t.pattern_date ? <><dt>Planned for</dt><dd>{R.dayName(t.pattern_date)} {R.longDate(t.pattern_date)}</dd></> : null}
      <dt>MNT owner</dt><dd>{tool.mnt_owner || "–"}</dd>
      {t.status === "completed" ? <><dt>Completed</dt><dd>{info.completed_by}, {R.longDate(t.completed_at.slice(0, 10))} {t.completed_at.slice(11, 16)}</dd></> : null}
      {t.completion_comment ? <><dt>Comment</dt><dd>{t.completion_comment}</dd></> : null}
    </dl>
    {info.events.length ? <details className="events"><summary>History of this PM ({info.events.length})</summary><ul>{info.events.map((e: Any, i: number) =>
      <li key={i}><b>{e.label}</b> · {e.who} · {R.shortDate(e.at.slice(0, 10))} {e.at.slice(11, 16)}{e.new_date ? ` · to ${R.shortDate(e.new_date)}` : ""}{e.reason ? ` · ${e.reason}` : ""}{e.comment ? ` · ${e.comment}` : ""}</li>)}</ul></details> : null}
    <div className="action-area">{area}</div>
  </Modal>;
}

function PmToolPanel({ toolId, onClose }: { toolId: string; onClose: () => void }) {
  useDialogOpen();
  const { admin, refresh } = usePlan();
  const toast = useToast();
  const R = rules(), S = store();
  const today = R.today();
  const tool = S.current().tools.find((x: Any) => x.id === toolId);
  const openTask = tool && S.current().tasks.find((x: Any) => x.tool_id === tool.id && x.status === "open" && !x.is_one_off);
  const [step, setStep] = useState("menu");
  const [f, setF] = useState({ from: R.toWorkingDay(today), until: "", reason: "", date: openTask && openTask.due_date >= today ? openTask.due_date : R.toWorkingDay(today), confirm: false });
  const [msg, setMsg] = useState<string | null>(null);
  if (!tool) return null;
  const hist = S.history({ toolId }).slice(0, 8);
  const close = (text: string) => { toast(text); onClose(); refresh(); };
  const stateText = tool.status === "planned" ? "Not installed" : tool.status === "down" ? "Down" : "Active";
  let area: React.ReactNode;
  if (!admin) area = <p className="muted">Down / Back up: for Admins.</p>;
  else if (tool.status === "planned") area = <p className="muted">Not installed yet. When it is installed, untick "Not installed" in Settings → PM tools.</p>;
  else if (step === "menu") area = <div className="actions">{tool.status === "down"
    ? <button type="button" className="btn" onClick={() => setStep("up")}><Icon name="power" size={16} /> Back up</button>
    : <button type="button" className="btn danger" onClick={() => setStep("down")}><Icon name="ban" size={16} /> Set down</button>}</div>;
  else if (step === "down") area = f.confirm
    ? <ConfirmStep danger question={`Set ${tool.name} down from ${R.longDate(f.from)}${f.until ? ` until ${R.longDate(f.until)}` : ""}?`} yesLabel="Yes, set down" onBack={() => setF({ ...f, confirm: false })}
      onYes={async () => { await S.toolDown(tool.id, f.reason, f.from, f.until); close(`${tool.name} is down.`); }} />
    : <><h3>Set tool down</h3><div className="form-grid">
      <Field label="Down from"><input type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></Field>
      <Field label="Until (optional)" hint="Empty = until you click Back up."><input type="date" value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></Field></div>
      <Field label="Reason"><textarea rows={2} maxLength={500} placeholder="Why is the tool down? e.g. waiting for spare part" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} /></Field>
      <p className="hint">The grid shows Down on every working day of this period. No PM while down.</p>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn danger" onClick={() => {
        if (!R.isDate(f.from)) return setMsg('Choose the "down from" date.');
        if (f.until && f.until < f.from) return setMsg('The "until" date cannot be before the "from" date.');
        setMsg(null); setF({ ...f, confirm: true });
      }}>Continue</button><button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  else if (!R.hasSchedule(tool)) area = <ConfirmStep question={`${tool.name} is back up?`} yesLabel="Yes, back up" onBack={() => setStep("menu")} onYes={async () => { await S.reactivate(tool.id, null); close(`${tool.name} is back up.`); }} />;
  else area = f.confirm
    ? <ConfirmStep question={`${tool.name} back up, next PM on ${R.dayName(f.date)} ${R.longDate(f.date)}?`} yesLabel="Yes, back up" onBack={() => setF({ ...f, confirm: false })} onYes={async () => { await S.reactivate(tool.id, f.date); close(`${tool.name} is back up.`); }} />
    : <><h3>Back up</h3><Field label="Next PM on" hint="A working day, today or later."><input type="date" min={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
      {msg ? <p className="form-error">{msg}</p> : null}
      <div className="actions"><button type="button" className="btn" onClick={() => { if (!R.isDate(f.date) || R.isWeekend(f.date) || f.date < today) return setMsg("Choose a working day, today or later."); setMsg(null); setF({ ...f, confirm: true }); }}>Continue</button>
        <button type="button" className="btn ghost" onClick={() => setStep("menu")}>Cancel</button></div></>;
  return <Modal title={`${tool.name} · PM`} onClose={onClose}>
    <dl className="facts">
      <dt>Status</dt><dd><span className={`pill ${tool.status === "active" ? "s-upcoming" : "s-down"}`}>{stateText}</span></dd>
      {tool.status === "down" ? <><dt>Down</dt><dd>from {R.longDate(tool.down_from || String(tool.down_since).slice(0, 10))}{tool.down_until ? ` until ${R.longDate(tool.down_until)}` : " (no end date)"}{tool.down_reason ? ` – ${tool.down_reason}` : ""}</dd></> : null}
      <dt>Schedule</dt><dd>{R.describeAny(tool)}</dd>
      <dt>MNT owner</dt><dd>{tool.mnt_owner || "–"}</dd>
    </dl>
    {hist.length ? <details className="events"><summary>Recent history</summary><ul>{hist.map((r: Any, i: number) =>
      <li key={i}><b>{r.action_label}</b> · {r.who || "–"} · {R.shortDate(r.date)}{r.reason ? ` · ${r.reason}` : ""}{r.comment ? ` · ${r.comment}` : ""}</li>)}</ul></details> : null}
    <div className="action-area">{area}</div>
  </Modal>;
}
