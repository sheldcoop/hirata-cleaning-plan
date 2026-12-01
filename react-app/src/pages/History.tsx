/** History (was js/views/history.js): every action with filters and Export CSV. */
import { useState } from "react";
import { sections, usePlan } from "../App";
import { rules, store } from "../store/hcp";
import { download, Field, Icon } from "../ui/kit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const PAGE = 300;
const EMPTY = { type: "", toolId: "", action: "", from: "", to: "" };

export function HistoryPage() {
  const { plan } = usePlan();
  const R = rules(), S = store();
  const [f, setF] = useState(EMPTY);
  const set = (patch: Partial<typeof EMPTY>) => setF((o) => ({ ...o, ...patch }));
  const shown = sections(plan);
  const typeShown = (t?: string) => (t !== "PM" || shown.pm) && (t !== "Magazine" || shown.magazines);
  const hideTypes = [...(shown.pm ? [] : ["PM"]), ...(shown.magazines ? [] : ["Magazine"])];
  const rows: Any[] = S.history({ ...f, hide_types: hideTypes });
  const tools = (plan.tools as Any[]).filter((t) => shown.pm || !R.isPm(t)).filter((t) => f.type !== "Magazine" && (!f.type || (f.type === "PM") === R.isPm(t)))
    .slice().sort((a, b) => a.name.localeCompare(b.name) || (R.isPm(a) ? 1 : -1));
  return <>
    <h2>History</h2>
    <div className="filters">
      <Field label="Type"><select value={f.type} onChange={(e) => set({ type: e.target.value, toolId: "" })}>{[["", "Everything"], ["Cleaning", "Cleaning"], ["PM", "PM"], ["Magazine", "Magazines"]].filter(([v]) => !v || typeShown(v)).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
      <Field label="Tool"><select value={f.toolId} onChange={(e) => set({ toolId: e.target.value })}><option value="">All tools</option>
        {tools.map((t) => <option key={t.id} value={t.id}>{t.name}{R.isPm(t) ? " (PM)" : ""}{t.archived ? " (archived)" : ""}</option>)}</select></Field>
      <Field label="Action"><select value={f.action} onChange={(e) => set({ action: e.target.value })}><option value="">All actions</option>
        {Object.keys(S.ACTION_LABELS).map((k) => <option key={k} value={k}>{S.ACTION_LABELS[k]}</option>)}</select></Field>
      <Field label="From"><input type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></Field>
      <Field label="To"><input type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></Field>
      <div className="filter-actions"><button type="button" className="btn ghost" onClick={() => setF(EMPTY)}>Clear</button>
        <button type="button" className="btn" disabled={!rows.length} onClick={() => download(`hirata-history-${R.today()}.csv`, S.historyCsv({ ...f, hide_types: hideTypes }))}><Icon name="download" size={15} /> Export CSV</button></div>
    </div>
    <p className="muted">One row per action. For one row per cleaning (planned, done, days late, who) and the Excel workbook, see <a href="#analytics">Analytics</a>.</p>
    <p className="muted">{rows.length} entries{rows.length > PAGE ? ` (showing the newest ${PAGE}; Export CSV has all)` : ""}</p>
    <div className="grid-wrap"><table className="list">
      <thead><tr>{["Date", "Time", "Type", "Tool", "Action", "Who", "Dates", "Reason / comment"].map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{rows.length ? rows.slice(0, PAGE).map((r, i) => {
        const dates = r.old_date && r.new_date ? `${R.shortDate(r.old_date)} → ${R.shortDate(r.new_date)}` : r.old_date ? R.shortDate(r.old_date) : r.new_date ? R.shortDate(r.new_date) : "";
        return <tr key={i}><td>{R.longDate(r.date)}</td><td>{r.time}</td>
          <td>{r.type ? <span className={`type-tag ${r.type === "PM" ? "is-pm" : r.type === "Magazine" ? "is-mag" : ""}`}>{r.type}</span> : "–"}</td>
          <td className="strong">{r.tool || "–"}</td><td><span className={`act a-${r.action}`}>{r.action_label}</span></td>
          <td>{r.who || "–"}</td><td>{dates}</td><td className="wrap">{[r.reason, r.comment].filter(Boolean).join(" · ")}</td></tr>;
      }) : <tr><td colSpan={8} className="empty">No history for these filters.</td></tr>}</tbody>
    </table></div>
  </>;
}
