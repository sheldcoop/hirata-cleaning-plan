/**
 * Analytics (was js/views/analytics.js): Cleaning / PM / Magazines tabs with KPIs and charts for a
 * period, plus the Excel workbook and CSV reports. All figures come from the legacy analytics.js.
 */
import { useState } from "react";
import { sections, usePlan } from "../App";
import { analytics, rules, store, xlsx } from "../store/hcp";
import { download, Icon } from "../ui/kit";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const WORD: Record<string, [string, string, string]> = { cleaning: ["Cleanings", "cleaning", "cleanings"], pm: ["PMs", "PM", "PMs"] };
const PRESETS: Array<[string, string]> = [["weeks4", "Last 4 weeks"], ["quarter", "3 months"], ["year", "12 months"], ["custom", "Custom"]];

export function AnalyticsPage() {
  const { plan } = usePlan();
  const R = rules(), S = store(), A = analytics();
  const [preset, setPreset] = useState("weeks4");
  const [custom, setCustom] = useState<{ from: string; to: string } | null>(null);
  const [tab, setTab] = useState("cleaning");
  const r: { from: string; to: string } = preset === "custom" && custom ? custom : A.period(preset === "weeks4" ? "weeks" : preset, R.today());
  const fname = `hirata-${r.from}_to_${r.to}`;
  const shown = sections(plan);


  const header = (extra: React.ReactNode, note: string) => <div className="an-head">
    <div><h2>Analytics</h2><p className="muted">{R.longDate(r.from)} – {R.longDate(r.to)}{note ? ` · ${note}` : ""}</p></div>
    <div className="an-controls"><div className="segmented">{PRESETS.map(([k, l]) => <button key={k} type="button" className={preset === k ? "on" : ""} onClick={() => { setPreset(k); if (k === "custom" && !custom) setCustom(r); }}>{l}</button>)}</div>
      {preset === "custom" ? <span className="range"><input type="date" value={r.from} onChange={(e) => { setPreset("custom"); setCustom({ from: e.target.value, to: r.to }); }} /> – <input type="date" value={r.to} onChange={(e) => { setPreset("custom"); setCustom({ from: r.from, to: e.target.value }); }} /></span> : null}</div>
    <div className="an-downloads"><button type="button" className="btn" onClick={() => download(`${fname}.xlsx`, S.workbook(r.from, r.to, { pm: !shown.pm, magazines: !shown.magazines }), xlsx().MIME)}><Icon name="download" size={15} /> Excel workbook (.xlsx)</button>{extra}</div>
  </div>;
  const tabList = [["cleaning", "Cleaning"], ["pm", "PM plan"], ["mags", "Magazines"]].filter(([k]) => (k !== "pm" || shown.pm) && (k !== "mags" || shown.magazines));
  if (!tabList.some(([k]) => k === tab)) setTab("cleaning");
  const tabs = tabList.length < 2 ? null : <div className="tabs an-tabs" role="tablist">{tabList.map(([k, l]) =>
    <button key={k} type="button" className={`tab ${tab === k ? "active" : ""}`} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>;

  if (tab === "mags") {
    const st = A.magStats(S.current(), r.from, r.to, R.today(), S.magCheckWeeks()), k = st.kpi;
    return <>
      {header(<button type="button" className="btn ghost" onClick={() => download(`${fname}-magazine-checks.csv`, S.magCsv(r.from, r.to))}><Icon name="download" size={15} /> Magazine checks (CSV)</button>, `${k.magazines} magazines`)}
      {tabs}
      <div className="an-kpis">
        <Kpi label="Checks in period" value={k.checks} sub={`${k.checkedMags} of ${k.magazines} magazines`} icon="check" />
        <Kpi label="Cleaned" value={k.cleaned} sub={k.checks ? `${Math.round((100 * k.cleaned) / k.checks)}% of checks` : "–"} icon="sparkle" />
        <RingKpi label="Checked" p={k.magazines ? Math.round((100 * k.checkedMags) / k.magazines) : null} sub="of all magazines in the period" />
        <Kpi label="Repairs reported" value={k.reported} sub={`${k.repaired} repaired in period`} icon="wrench" tone={k.reported ? "warn" : ""} />
        <Kpi label="Avg repair time" value={k.avgRepairDays == null ? "–" : `${k.avgRepairDays} d`} sub="from report to repair done" icon="clock" />
        <Kpi label="Open repairs" value={k.openRepairs} sub={`${k.dueNow} magazines due for a check`} icon="exclaim" tone={k.openRepairs ? "bad" : ""} />
      </div>
      <div className="an-grid">
        <Card title="Checks per week" sub="Cleaned vs checked only"><WeekChart weeks={st.byWeek} labels={["Cleaned", "Checked only"]} aria="Magazine checks per week" /></Card>
        <Card title="Open repairs" sub="Longest open first">{st.openRepairs.length ? <table className="list compact"><thead><tr>{["Magazine", "Since", "Days", "Problem"].map((c) => <th key={c}>{c}</th>)}</tr></thead>
          <tbody>{st.openRepairs.map((o: Any, i: number) => <tr key={i}><td className="strong">{o.sn}</td><td>{o.since ? R.shortDate(o.since) : "–"}</td><td className={o.days > 7 ? "bad-text" : ""}>{o.days == null ? "–" : o.days}</td><td className="wrap">{o.note || "–"}</td></tr>)}</tbody></table>
          : <p className="muted">No open repairs.</p>}</Card>
        <Card title="Checks per person" sub="Checks and repairs done in the period"><Bars items={st.byPerson.map((p: Any) => ({ label: p.who, value: p.checks + p.repairs, text: String(p.checks + p.repairs), note: `${p.checks} checks, ${p.repairs} repairs`, tone: "blue" }))} empty="No checks in this period." /></Card>
        <Card title="Most repairs" sub="Magazines reported for repair most often"><Bars items={st.byMagazine.map((m: Any) => ({ label: m.sn, value: m.count, text: String(m.count), tone: "warn" }))} empty="No repairs reported in this period." /></Card>
      </div>
    </>;
  }

  const W = WORD[tab];
  const st = A.stats(S.current(), r.from, r.to, R.today(), tab), k = st.kpi;
  const head = header(<button type="button" className="btn ghost" onClick={() => download(`${fname}-${W[1].toLowerCase()}-report.csv`, S.reportCsv(r.from, r.to, tab))}>
    <Icon name="download" size={15} /> {W[1].charAt(0).toUpperCase() + W[1].slice(1)} report (CSV)</button>, '"on time" = done on or before the planned day');
  const kpis = <div className="an-kpis">
    <Kpi label={`${W[0]} in period`} value={k.planned} sub="planned or done" icon="calendar" />
    <Kpi label="Done" value={k.done} sub={k.planned ? `${Math.round((100 * k.done) / k.planned)}% of planned` : "–"} icon="check" />
    <RingKpi label="On time" p={k.onTimePct} />
    <Kpi label="Avg days late" value={k.avgLate == null ? "–" : k.avgLate} sub={`per done ${W[1]}`} icon="clock" />
    <Kpi label="Postponements" value={k.postponements} sub="in period" icon="skip" />
    <Kpi label="Overdue now" value={k.overdueNow} sub={k.overdueNow ? "needs action" : "all on track"} icon="exclaim" tone={k.overdueNow ? "bad" : ""} />
  </div>;
  if (!st.rows.length) return <>{head}{tabs}{kpis}<div className="card empty-card"><Icon name="calendar" size={30} /><p>No {W[2]} in this period yet. Charts appear once {W[2]} are done or postponed.</p></div></>;
  const tone = (p: number) => (p >= 90 ? "good" : p >= 70 ? "warn" : "bad");
  return <>
    {head}{tabs}{kpis}
    <div className="an-grid">
      <Card title="Done per week" sub="On time vs late, by the week it was done"><WeekChart weeks={st.byWeek} /></Card>
      <Card title="On-time rate per tool" sub="Done on or before the planned day"><Bars max={100} items={st.byTool.filter((t: Any) => t.done).map((t: Any) => ({ label: t.tool, value: t.onTimePct, text: `${t.onTimePct}%`, note: `${t.done} done`, tone: tone(t.onTimePct) }))} empty="Nothing done yet." /></Card>
      <Card title="Top postpone reasons" sub="Every postponement counts once"><Bars items={st.topReasons.map((x: Any) => ({ label: x.reason, value: x.count, text: String(x.count), tone: "warn" }))} empty="No postponements in this period." /></Card>
      {tab === "pm"
        ? <Card title="Overdue and postponed per tool" sub="Open PMs past their day, and postponements"><Bars items={st.byTool.filter((t: Any) => t.overdue || t.postponed).map((t: Any) => ({ label: t.tool, value: t.overdue + t.postponed, text: String(t.overdue + t.postponed), note: `${t.overdue} overdue, ${t.postponed} postponed`, tone: t.overdue ? "bad" : "warn" }))} empty="No overdue or postponed PMs." /></Card>
        : <Card title="Cleanings per operator" sub="Completed in the period"><Bars items={st.byOperator.map((o: Any) => ({ label: o.who, value: o.done, text: String(o.done), note: `${o.onTime} on time`, tone: "blue" }))} empty="No completed cleanings yet." /></Card>}
    </div>
    <div className="card"><h3>Per tool</h3><div className="grid-wrap flat"><table className="list">
      <thead><tr>{["Tool", W[0], "Done", "On time %", "Avg days late", "Times postponed", "Overdue now"].map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{st.byTool.map((t: Any, i: number) => <tr key={i}><td className="strong">{t.tool}</td><td>{t.total}</td><td>{t.done}</td>
        <td>{t.onTimePct == null ? "–" : <span className={`pct ${tone(t.onTimePct)}`}>{t.onTimePct}%</span>}</td>
        <td>{t.avgLate == null ? "–" : t.avgLate}</td><td>{t.postponed}</td><td className={t.overdue ? "bad-text" : ""}>{t.overdue}</td></tr>)}</tbody>
    </table></div></div>
  </>;
}

function Kpi({ label, value, sub, icon, tone }: { label: string; value: string | number; sub: string; icon: string; tone?: string }) {
  return <div className={`an-kpi ${tone || ""}`}><span className="an-ico"><Icon name={icon} size={18} /></span><div><div className="tile-label">{label}</div><div className="an-num">{value}</div><div className="tile-sub">{sub}</div></div></div>;
}
function RingKpi({ label, p, sub }: { label: string; p: number | null; sub?: string }) {
  return <div className="an-kpi"><div className="ring" style={{ ["--p" as string]: p || 0 }}><span>{p == null ? "–" : `${p}%`}</span></div>
    <div><div className="tile-label">{label}</div><div className="tile-sub">{sub || (p == null ? "nothing done yet" : "of done ones")}</div></div></div>;
}
function Card({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return <section className="card an-card"><h3>{title}</h3><p className="muted small">{sub}</p>{children}</section>;
}
function Bars({ items, max, empty }: { items: Array<{ label: string; value: number; text: string; note?: string; tone?: string }>; max?: number; empty: string }) {
  if (!items.length) return <p className="muted">{empty}</p>;
  const m = max || Math.max(...items.map((i) => i.value)) || 1;
  return <div className="bars">{items.map((i, k) => <div key={k} className="bar-row" title={`${i.label}: ${i.text}${i.note ? ` (${i.note})` : ""}`}>
    <span className="bar-label">{i.label}</span><span className="bar-track"><span className={`bar-fill ${i.tone || "blue"}`} style={{ width: `${Math.max(2, Math.round((100 * i.value) / m))}%` }} /></span>
    <span className="bar-val"><b>{i.text}</b>{i.note ? <small> {i.note}</small> : null}</span></div>)}</div>;
}
/** Stacked columns per week (SVG), as in the original. */
function WeekChart({ weeks, labels = ["On time", "Late"], aria = "Done per week" }: { weeks: Array<{ week: number; onTime: number; late: number }>; labels?: string[]; aria?: string }) {
  const W = 560, H = 200, pad = 26, n = weeks.length || 1;
  const max = Math.max(1, ...weeks.map((w) => w.onTime + w.late));
  const bw = Math.min(38, ((W - pad * 2) / n) * 0.6), step = (W - pad * 2) / n, base = H - 24, top = 12, scale = (base - top) / max;
  return <div><svg viewBox={`0 0 ${W} ${H}`} className="week-chart" role="img" aria-label={aria}>
    {[0, 0.5, 1].map((f) => { const y = base - f * (base - top); return <g key={f}><line x1={pad} x2={W - 6} y1={y} y2={y} className="gridline" /><text x={pad - 6} y={y + 4} className="axis" textAnchor="end">{Math.round(f * max)}</text></g>; })}
    {weeks.map((w, i) => {
      const x = pad + i * step + (step - bw) / 2, hOn = w.onTime * scale, hLate = w.late * scale;
      return <g key={i}>
        {hOn ? <rect x={x} y={base - hOn} width={bw} height={hOn} rx={3} className="col-ontime"><title>{w.onTime} {labels[0].toLowerCase()}</title></rect> : null}
        {hLate ? <rect x={x} y={base - hOn - hLate} width={bw} height={hLate} rx={3} className="col-late"><title>{w.late} {labels[1].toLowerCase()}</title></rect> : null}
        {w.onTime + w.late ? <text x={x + bw / 2} y={base - hOn - hLate - 4} className="col-num" textAnchor="middle">{w.onTime + w.late}</text> : null}
        <text x={x + bw / 2} y={H - 8} className="axis" textAnchor="middle">W{w.week}</text></g>;
    })}
  </svg><div className="chart-legend"><span className="sw ontime" />{labels[0]}<span className="sw late" />{labels[1]}</div></div>;
}
