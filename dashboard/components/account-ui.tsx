"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, ArrowUpRight } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";

/** Both languages sit beside each other; `api` translates known German server copy. */
export function useAccountCopy() {
  const { language } = useLanguage();
  const en = language === "en";
  const locale = en ? "en-GB" : "de-DE";
  return {
    en,
    locale,
    t: (de: string, english: string) => (en ? english : de),
    api: (value: unknown) => (typeof value === "string" ? translateWebsiteText(value, language) : ""),
    number: (value: unknown) =>
      typeof value === "number" && Number.isFinite(value) ? value.toLocaleString(locale) : "–",
    /** Server and browser must render the same day, so whole days use a fixed zone. */
    day: (seconds?: number | null) =>
      seconds
        ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" }).format(new Date(seconds * 1000))
        : "–",
    moment: (seconds?: number | null) =>
      seconds
        ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(seconds * 1000))
        : "–",
  };
}

/** Load once per panel and offer a real retry instead of a dead error line. */
export function useAccountData<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ data: T | null; loading: boolean; failed: boolean }>({ data: null, loading: true, failed: false });
  const [attempt, setAttempt] = useState(0);
  const loader = useRef(load);
  loader.current = load;
  useEffect(() => {
    let active = true;
    setState(old => ({ ...old, loading: true, failed: false }));
    loader.current().then(
      data => { if (active) setState({ data, loading: false, failed: false }); },
      () => { if (active) setState(old => ({ ...old, loading: false, failed: true })); },
    );
    return () => { active = false; };
  }, [key, attempt]);
  const retry = useCallback(() => setAttempt(value => value + 1), []);
  return { ...state, retry };
}

export function Group({ title, note, children, action }: { title?: string; note?: ReactNode; children: ReactNode; action?: ReactNode }) {
  const id = useId();
  return (
    <section className="ct-group" aria-labelledby={title ? id : undefined}>
      {(title || action) && <div className="ct-group-head">{title && <h3 id={id}>{title}</h3>}{action}</div>}
      <div className="ct-card">{children}</div>
      {note && <p className="ct-note">{note}</p>}
    </section>
  );
}

type RowProps = { label: ReactNode; detail?: ReactNode; value?: ReactNode; lead?: ReactNode; children?: ReactNode };

function RowBody({ label, detail, value, lead, children }: RowProps) {
  return <>
    {lead && <span className="ct-lead">{lead}</span>}
    <span className="ct-row-text"><span className="ct-row-label">{label}</span>{detail && <span className="ct-row-detail">{detail}</span>}</span>
    {value !== undefined && <span className="ct-row-value">{value}</span>}
    {children}
  </>;
}

export function Row(props: RowProps) {
  return <div className="ct-row"><RowBody {...props} /></div>;
}

export function LinkRow({ href, external, ...props }: RowProps & { href: string; external?: boolean }) {
  const { t } = useAccountCopy();
  return external
    ? <a className="ct-row" href={href} target="_blank" rel="noopener noreferrer"><RowBody {...props} /><ArrowUpRight className="ct-chevron" size={18} aria-hidden /><span className="ct-sr">{t("(öffnet neuen Tab)", "(opens a new tab)")}</span></a>
    : <Link className="ct-row" href={href}><RowBody {...props} /><ChevronRight className="ct-chevron" size={18} aria-hidden /></Link>;
}

/** A row that unfolds in place. Closed content is inert, not just invisible. */
export function Disclosure({ children, ...props }: RowProps & { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="ct-disclosure" data-open={open}>
      <button type="button" className="ct-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <RowBody {...props} /><ChevronDown className="ct-chevron" size={18} aria-hidden />
      </button>
      <div id={id} className="ct-fold" inert={!open || undefined}><div><div className="ct-fold-body">{children}</div></div></div>
    </div>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange, disabled }: {
  label: string; value: T; disabled?: boolean; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void;
}) {
  const name = useId();
  const index = Math.max(0, options.findIndex(option => option.value === value));
  return (
    <fieldset className="ct-segments" disabled={disabled} style={{ "--count": options.length, "--index": index } as React.CSSProperties}>
      <legend className="ct-sr">{label}</legend>
      <span className="ct-thumb" aria-hidden />
      {options.map(option => (
        <label key={option.value}>
          <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
          <span>{option.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

export type SaveState = "idle" | "saving" | "saved";
export function SaveStatus({ state }: { state: SaveState }) {
  const { t } = useAccountCopy();
  return <span className="ct-save" role="status" data-state={state}>
    {state === "saving" ? t("Wird gespeichert…", "Saving…") : state === "saved" ? <><Check size={16} aria-hidden />{t("Gespeichert", "Saved")}</> : null}
  </span>;
}

export function Loading({ rows = 3 }: { rows?: number }) {
  const { t } = useAccountCopy();
  return <div className="ct-card ct-skeleton" role="status"><span className="ct-sr">{t("Wird geladen…", "Loading…")}</span>
    {Array.from({ length: rows }, (_, index) => <div className="ct-row" key={index} aria-hidden><i /><i /></div>)}
  </div>;
}

export function AccountReadError() {
  const { t } = useAccountCopy();
  return <LoadError onRetry={() => location.reload()}>{t("Die Serverliste konnte nicht geladen werden.", "Could not load your servers.")}</LoadError>;
}

export function LoadError({ children, onRetry }: { children: ReactNode; onRetry: () => void }) {
  const { t } = useAccountCopy();
  return <div className="ct-card ct-problem" role="alert"><p>{children}</p>
    <button type="button" className="ct-button" onClick={onRetry}>{t("Erneut laden", "Try again")}</button></div>;
}

/** Native modal: focus trap, Escape and focus return come from the browser. */
export function AccountDialog({ open, onClose, title, children, busy }: { open: boolean; onClose: () => void; title: string; children: ReactNode; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="ct-dialog" aria-labelledby={id}
      onCancel={event => { if (busy) event.preventDefault(); }}
      onClose={() => { if (open) onClose(); }}
      onClick={event => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <div><h2 id={id}>{title}</h2>{children}</div>
    </dialog>
  );
}
