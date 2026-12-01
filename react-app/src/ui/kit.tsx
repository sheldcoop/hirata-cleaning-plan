/** Small UI kit with the same markup and classes as the original js/ui.js and js/icons.js. */
import { Component, createContext, useCallback, useContext, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import "../legacy/icons.js";

const iconFn = () => (window as unknown as { HCP: { icon(name: string, size?: number): SVGElement } }).HCP.icon;

/** Inline SVG icon (static, trusted markup from icons.js). */
export function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return <span className="icon-wrap" style={{ display: "inline-flex" }} dangerouslySetInnerHTML={{ __html: iconFn()(name, size).outerHTML }} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span className="label">{label}</span>{children}{hint ? <span className="hint">{hint}</span> : null}</label>;
}

/** Modal like ui.modal: Esc, backdrop and × close it. */
export function Modal({ title, onClose, wide, children }: { title: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const first = box.current?.querySelector<HTMLElement>("input, select, textarea, button.btn");
    const t = setTimeout(() => first?.focus(), 30);
    return () => { document.removeEventListener("keydown", onKey); clearTimeout(t); };
  }, [onClose]);
  return <div className="backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={box} className={`modal ${wide ? "wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" title="Close (Esc)" onClick={onClose}><Icon name="plus" size={20} /></button></div>
      <div className="modal-body">{children}</div>
    </div>
  </div>;
}

/** "Are you sure?" step: Yes runs onYes (a Promise) with the buttons disabled; an error shows under the question. */
export function ConfirmStep({ question, yesLabel, onYes, onBack, danger }: { question: string; yesLabel: string; onYes: () => Promise<unknown>; onBack: () => void; danger?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return <>
    <p className="confirm-q">{question}</p>
    {error ? <p className="form-error">{error}</p> : null}
    <div className="actions">
      <button type="button" autoFocus className={`btn ${danger ? "danger" : ""}`} disabled={busy} onClick={async () => {
        setBusy(true); setError(null);
        try { await onYes(); } catch (e) { setError(errorText(e)); setBusy(false); }
      }}>{busy ? "Saving…" : yesLabel}</button>
      <button type="button" className="btn ghost" disabled={busy} onClick={onBack}>Back</button>
    </div>
  </>;
}

export function errorText(e: unknown): string {
  if (!e) return "Something went wrong.";
  const x = e as { code?: string; message?: string };
  if (x.code) return String(x.message);
  return x.message ? (/^(Data was changed|These SharePoint lists|SharePoint )/.test(x.message) ? x.message : `Something went wrong: ${x.message}`) : `Something went wrong: ${e}`;
}

/* ------------------------------------------------------------------ toasts */

type ToastItem = { id: number; msg: string; kind: string; ms: number; action?: { label: string; icon?: string; fn: () => void } };
const ToastCtx = createContext<(msg: string, kind?: "ok" | "error", opts?: { ms?: number; action?: ToastItem["action"] }) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const remove = useCallback((id: number) => setItems((l) => l.filter((t) => t.id !== id)), []);
  const push = useCallback((msg: string, kind: "ok" | "error" = "ok", opts?: { ms?: number; action?: ToastItem["action"] }) => {
    const id = ++seq.current;
    const ms = opts?.ms ?? (kind === "error" ? 6000 : 3500);
    setItems((l) => [...l, { id, msg, kind, ms, action: opts?.action }]);
    setTimeout(() => remove(id), ms);
  }, [remove]);
  return <ToastCtx.Provider value={push}>{children}
    <div className="toasts" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast ${t.kind}`} role="status">
      <span className="toast-msg">{t.msg}</span>
      {t.action ? <><button type="button" className="toast-action" onClick={() => { remove(t.id); t.action!.fn(); }}><Icon name={t.action.icon || "undo"} size={14} />{t.action.label}</button>
        <span className="toast-bar" style={{ animationDuration: `${t.ms}ms` }} /></> : null}
    </div>)}</div>
  </ToastCtx.Provider>;
}

/* ------------------------------------------------------------------ download */

export function download(name: string, text: string | Blob, type = "text/csv;charset=utf-8") {
  const blob = text instanceof Blob ? text : new Blob([text], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/* ------------------------------------------------------------------ error boundary */

/** A crash in one page shows a message instead of a blank app; the tabs keep working. */
export class PageErrorBoundary extends Component<{ page: string; children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error(`Hirata: the ${this.props.page} page failed`, error, info.componentStack); }
  componentDidUpdate(prev: { page: string }) { if (prev.page !== this.props.page && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="center-card"><h2>This page hit a problem</h2>
      <p>Nothing was saved by the failed step. Reload to try again; if it happens again, tell the Admin what you clicked.</p>
      <p className="muted mono">{this.state.error.message}</p>
      <div className="actions"><button type="button" className="btn" onClick={() => window.location.reload()}>Reload</button>
        <button type="button" className="btn ghost" onClick={() => this.setState({ error: null })}>Try this page again</button></div></div>;
  }
}
