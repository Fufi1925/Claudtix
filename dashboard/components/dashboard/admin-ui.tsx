"use client";

/**
 * Das Design-System des Admin-Dashboards.
 *
 * Alle Reiter setzen sich aus diesen Bausteinen zusammen. Farben, Abstände
 * und Bewegung stehen in `admin-workspace.css` als `--adm-*`; hier stehen
 * Aufbau, Bedienung und Barrierefreiheit.
 *
 * Grundsätze:
 *  - Eine Ebene Fläche. Gruppen trennt eine Linie, keine Karte in der Karte.
 *  - Farbe bedeutet Zustand (in Ordnung, Hinweis, Fehler) und sonst nichts.
 *  - Jeder Zustand hat einen Text, jede Symboltaste einen Namen.
 *  - Bedienflächen sind mindestens 44 Pixel hoch.
 */

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Copy, Loader2, RefreshCw, Search, X } from "lucide-react";
import { toast } from "sonner";
import { WebsiteSelect } from "@/components/ui/website-select";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { websiteLocale } from "@/lib/i18n/locale";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "warn" | "bad" | "info" | "idle";
type Icon = React.ElementType;

/* ── Daten laden ──────────────────────────────────────────────────── */

export function errorText(error: unknown, fallback = "Das hat nicht geklappt.") {
  return error instanceof Error && error.message ? error.message : fallback;
}

/**
 * Lädt eine Quelle und behandelt die Fälle, die jeder Reiter braucht:
 * erstes Laden, Aktualisieren, Fehler und überholte Antworten.
 *
 * `load` muss stabil sein (`useCallback`). Ändert sie sich, etwa durch einen
 * anderen Server, verschwinden die alten Daten sofort statt unter dem neuen
 * Namen stehen zu bleiben.
 */
export function useResource<T>(load: (() => Promise<T>) | null) {
  const [state, setState] = useState<{ source: unknown; data: T | null; error: string; at: number | null }>(
    { source: null, data: null, error: "", at: null },
  );
  const [busy, setBusy] = useState(false);
  const run = useRef(0);
  const reload = useCallback(async () => {
    if (!load) return false;
    const id = ++run.current;
    setBusy(true);
    try {
      const data = await load();
      if (id !== run.current) return false;
      setState({ source: load, data, error: "", at: Date.now() });
      return true;
    } catch (error) {
      if (id !== run.current) return false;
      setState((old) => ({
        source: load,
        data: old.source === load ? old.data : null,
        error: errorText(error, "Die Daten sind gerade nicht erreichbar."),
        at: old.source === load ? old.at : null,
      }));
      return false;
    } finally {
      if (id === run.current) setBusy(false);
    }
  }, [load]);
  useEffect(() => {
    void reload();
    return () => { run.current += 1; };
  }, [reload]);
  const current = state.source === load;
  const setData = useCallback((next: T | ((old: T | null) => T | null)) => {
    setState((old) => ({
      source: load,
      error: "",
      at: Date.now(),
      data: typeof next === "function" ? (next as (old: T | null) => T | null)(old.source === load ? old.data : null) : next,
    }));
  }, [load]);
  const data = current ? state.data : null;
  const error = current ? state.error : "";
  return { data, error, at: current ? state.at : null, busy, loading: Boolean(load) && !data && !error, reload, setData };
}

/** Ein Vorgang zur Zeit, mit Rückmeldung. Gibt `true` bei Erfolg zurück. */
export function useAction() {
  const [busy, setBusy] = useState<string | null>(null);
  const running = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const run = useCallback(async (key: string, task: () => Promise<unknown>, success?: string | ((result: any) => string | undefined)) => {
    if (running.current) return false;
    running.current = true;
    setBusy(key);
    try {
      const result = await task();
      const text = typeof success === "function" ? success(result) : success;
      if (text) toast.success(text);
      return true;
    } catch (error) {
      toast.error(errorText(error));
      return false;
    } finally {
      running.current = false;
      if (alive.current) setBusy(null);
    }
  }, []);
  return { busy, run };
}

/* ── Tasten ───────────────────────────────────────────────────────── */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: "default" | "primary" | "danger" | "plain";
  icon?: Icon;
  busy?: boolean;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { tone = "default", icon: Glyph, busy, children, className, disabled, type = "button", ...props }, ref,
) {
  return (
    <button ref={ref} type={type} className={cn("adm-btn", className)} data-tone={tone}
      disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
      {busy ? <Loader2 size={16} className="adm-spin" aria-hidden="true" /> : Glyph ? <Glyph size={16} aria-hidden="true" /> : null}
      {children != null && <span>{children}</span>}
    </button>
  );
});

/** Taste nur mit Symbol. `label` ist Name und Tooltip zugleich. */
export const IconButton = React.forwardRef<HTMLButtonElement, Omit<ButtonProps, "children"> & { label: string; icon: Icon }>(
  function IconButton({ label, icon: Glyph, busy, tone = "plain", className, disabled, type = "button", ...props }, ref) {
    return (
      <button ref={ref} type={type} className={cn("adm-iconbtn", className)} data-tone={tone} data-tip={label}
        aria-label={label} disabled={disabled || busy} aria-busy={busy || undefined} {...props}>
        {busy ? <Loader2 size={17} className="adm-spin" aria-hidden="true" /> : <Glyph size={17} aria-hidden="true" />}
      </button>
    );
  },
);

export async function copyText(value: string, label = "Kopiert.") {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(label);
    return true;
  } catch {
    toast.error("Der Browser hat das Kopieren nicht erlaubt.");
    return false;
  }
}

/**
 * Eine Kennung mit Kopiertaste. Bei einer Discord-ID öffnet der Text selbst
 * die Angaben dazu (`DiscordIdInspector`), sonst kopiert auch er.
 */
export function CopyId({ value, label = "ID kopieren", children }: { value: string; label?: string; children?: React.ReactNode }) {
  const [done, setDone] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const discord = /^\d{17,20}$/.test(value);
  const copy = async (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!await copyText(value)) return;
    setDone(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setDone(false), 1400);
  };
  const icon = done ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />;
  if (!discord) return (
    <button type="button" className="adm-copy" data-tip={label} aria-label={`${label}: ${value}`} data-no-translate onClick={copy}><span>{children ?? value}</span>{icon}</button>
  );
  return (
    <span className="adm-copy" data-no-translate>
      <button type="button" data-discord-entity-id={value}>{children ?? value}</button>
      <button type="button" data-tip={label} aria-label={`${label}: ${value}`} onClick={copy}>{icon}</button>
    </span>
  );
}

/* ── Gliederung ───────────────────────────────────────────────────── */

/** Ein Abschnitt mit Überschrift. `surface` legt den Inhalt auf eine Fläche. */
export function Section({ title, hint, actions, children, surface = true, flush = false, className, id }: {
  title?: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode;
  surface?: boolean; flush?: boolean; className?: string; id?: string;
}) {
  const auto = useId();
  const heading = `${id || auto}-title`;
  return (
    <section id={id} className={cn("adm-section", className)} aria-labelledby={title ? heading : undefined}>
      {(title || actions) && (
        <header className="adm-section-head">
          <div>
            {title && <h2 id={heading}>{title}</h2>}
            {hint && <p>{hint}</p>}
          </div>
          {actions && <div className="adm-actions">{actions}</div>}
        </header>
      )}
      {surface ? <div className="adm-surface" data-flush={flush || undefined}>{children}</div> : children}
    </section>
  );
}

/** Zwei Spalten; auf schmalen Bildschirmen untereinander. */
export function Split({ children, ratio = "even", className }: {
  children: React.ReactNode; ratio?: "even" | "main" | "aside" | "list"; className?: string;
}) {
  return <div className={cn("adm-split", className)} data-ratio={ratio}>{children}</div>;
}

export function Stack({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("adm-stack", className)}>{children}</div>;
}

export function Toolbar({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("adm-toolbar", className)}>{children}</div>;
}

/* ── Kennzahlen ───────────────────────────────────────────────────── */

export type Figure = { label: string; value: React.ReactNode; note?: React.ReactNode; tone?: Tone; onClick?: () => void };

/** Eine Zeile Kennzahlen, getrennt durch Linien. */
export function Figures({ items, className }: { items: Figure[]; className?: string }) {
  const id = useId();
  if (!items.length) return null;
  return (
    <dl className={cn("adm-figures", className)}>
      {items.map((item, index) => (
        <div key={item.label} data-tone={item.tone}>
          <dt id={`${id}-${index}`}>{item.label}</dt>
          <dd>
            {item.onClick
              ? <button type="button" id={`${id}-${index}-b`} aria-labelledby={`${id}-${index} ${id}-${index}-b`} onClick={item.onClick}>{item.value}</button>
              : <span>{item.value}</span>}
            {item.note && <small>{item.note}</small>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Anteil als Balken. Der Wert steht immer zusätzlich als Text daneben. */
export function Meter({ value, max = 100, label, tone }: { value: number; max?: number; label: string; tone?: Tone }) {
  const share = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <span className="adm-meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max}
      aria-valuenow={Math.max(0, Math.min(max, value))} data-tone={tone}>
      <i style={{ transform: `scaleX(${share})` }} />
    </span>
  );
}

/** Punkt mit Text. Die Farbe ergänzt das Wort, sie ersetzt es nicht. */
export function Status({ tone = "idle", children, className }: { tone?: Tone; children: React.ReactNode; className?: string }) {
  return <span className={cn("adm-status", className)} data-tone={tone}><i aria-hidden="true" />{children}</span>;
}

/** Hinweis innerhalb eines Ablaufs. */
export function Notice({ tone = "info", title, children, actions }: {
  tone?: Tone; title?: React.ReactNode; children?: React.ReactNode; actions?: React.ReactNode;
}) {
  return (
    <div className="adm-notice" data-tone={tone} role={tone === "bad" ? "alert" : tone === "ok" ? "status" : undefined}>
      {(tone === "warn" || tone === "bad") && <AlertTriangle size={17} aria-hidden="true" />}
      <div>{title && <strong>{title}</strong>}{children && <div>{children}</div>}</div>
      {actions && <div className="adm-actions">{actions}</div>}
    </div>
  );
}

/* ── Listen und Tabellen ──────────────────────────────────────────── */

export function Rows({ children, label, className }: { children: React.ReactNode; label?: string; className?: string }) {
  return <ul className={cn("adm-rows", className)} aria-label={label}>{children}</ul>;
}

/**
 * Eine Zeile. Mit `onOpen` ist der Textteil eine Taste; Bedienelemente rechts
 * bleiben eigene Tasten und werden nicht ineinander verschachtelt.
 */
export function Row({ lead, title, meta, children, trailing, onOpen, selected, className, muted }: {
  lead?: React.ReactNode; title: React.ReactNode; meta?: React.ReactNode; children?: React.ReactNode;
  trailing?: React.ReactNode; onOpen?: () => void; selected?: boolean; className?: string; muted?: boolean;
}) {
  const body = <>
    {lead && <span className="adm-row-lead">{lead}</span>}
    <span className="adm-row-text"><b>{title}</b>{meta && <small>{meta}</small>}</span>
  </>;
  return (
    <li className={cn("adm-row", className)} data-selected={selected || undefined} data-muted={muted || undefined}>
      <div className="adm-row-main">
        {onOpen
          ? <button type="button" className="adm-row-open" onClick={onOpen} aria-current={selected || undefined}>{body}</button>
          : <div className="adm-row-open">{body}</div>}
        {trailing && <div className="adm-row-trail">{trailing}</div>}
      </div>
      {children && <div className="adm-row-body">{children}</div>}
    </li>
  );
}

export type Column<T> = {
  id: string; label: string; cell: (row: T) => React.ReactNode;
  align?: "end"; hideLabel?: boolean; width?: string; sort?: (row: T) => number | string;
};

/** Tabelle; auf dem Handy wird jede Zeile zu einem Block mit Beschriftungen. */
export function DataTable<T>({ label, columns, rows, rowKey, onOpen, selected, initialSort }: {
  label: string; columns: Column<T>[]; rows: T[]; rowKey: (row: T, index: number) => string;
  onOpen?: (row: T) => void; selected?: string | null; initialSort?: { id: string; down: boolean };
}) {
  const [sort, setSort] = useState(initialSort || null);
  const by = sort && columns.find((column) => column.id === sort.id)?.sort;
  const sorted = by ? [...rows].sort((a, b) => {
    const left = by(a), right = by(b);
    const order = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
    return sort!.down ? -order : order;
  }) : rows;
  return (
    <div className="adm-table-wrap" tabIndex={-1}>
      <table className="adm-table" aria-label={label}>
        <thead><tr>{columns.map((column) => (
          <th key={column.id} scope="col" data-align={column.align} style={{ width: column.width }}
            aria-sort={column.sort ? sort?.id === column.id ? sort.down ? "descending" : "ascending" : "none" : undefined}>
            {column.hideLabel ? <span className="sr-only">{column.label}</span> : column.sort
              ? <button type="button" onClick={() => setSort((old) => ({ id: column.id, down: old?.id === column.id ? !old.down : true }))}>
                {column.label}<i aria-hidden="true">{sort?.id === column.id ? sort.down ? "↓" : "↑" : "↕"}</i>
              </button>
              : column.label}
          </th>
        ))}</tr></thead>
        <tbody>{sorted.map((row, index) => {
          const key = rowKey(row, index);
          return (
            <tr key={key} data-selected={selected === key || undefined}>
              {columns.map((column, position) => (
                <td key={column.id} data-align={column.align} data-label={column.hideLabel ? undefined : column.label}>
                  {position === 0 && onOpen
                    ? <button type="button" className="adm-cell-open" onClick={() => onOpen(row)}>{column.cell(row)}</button>
                    : column.cell(row)}
                </td>
              ))}
            </tr>
          );
        })}</tbody>
      </table>
    </div>
  );
}

/** Paare aus Bezeichnung und Wert. */
export function Facts({ items, className }: { items: Array<[React.ReactNode, React.ReactNode]>; className?: string }) {
  return (
    <dl className={cn("adm-facts", className)}>
      {items.map(([term, value], index) => <div key={index}><dt>{term}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

export function Pager({ page, pages, onPage, busy }: { page: number; pages: number; onPage: (page: number) => void; busy?: boolean }) {
  if (pages <= 1) return null;
  return (
    <nav className="adm-pager" aria-label="Seiten">
      <IconButton icon={ChevronLeft} label="Vorherige Seite" disabled={busy || page <= 1} onClick={() => onPage(page - 1)} />
      <span aria-live="polite">Seite {page} von {pages}</span>
      <IconButton icon={ChevronRight} label="Nächste Seite" disabled={busy || page >= pages} onClick={() => onPage(page + 1)} />
    </nav>
  );
}

export function Avatar({ src, name, size = 32, square }: { src?: string | null; name?: string | null; size?: number; square?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const show = src && failed !== src;
  return (
    <span className="adm-avatar" data-square={square || undefined} style={{ width: size, height: size }} aria-hidden="true" data-no-translate>
      {show
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(src)} />
        : (name || "?").trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}

/* ── Formulare ────────────────────────────────────────────────────── */

export function Field({ label, hint, error, children, className, optional }: {
  label: React.ReactNode; hint?: React.ReactNode; error?: React.ReactNode; className?: string; optional?: boolean;
  children: React.ReactElement<any>;
}) {
  const id = useId();
  const control = (children.props.id as string) || id;
  const about = error || hint ? `${id}-about` : undefined;
  return (
    <div className={cn("adm-field", className)}>
      <label id={`${id}-label`} htmlFor={control}>{label}{optional && <small>optional</small>}</label>
      {React.cloneElement(children, { id: control, "aria-describedby": about, "aria-invalid": error ? true : undefined })}
      {(error || hint) && <p id={about} data-error={Boolean(error) || undefined}>{error || hint}</p>}
    </div>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) { return <input ref={ref} className={cn("adm-input", className)} {...props} />; },
);

export const TextArea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextArea({ className, rows = 4, ...props }, ref) { return <textarea ref={ref} rows={rows} className={cn("adm-input", className)} {...props} />; },
);

export type Choice<T extends string = string> = { value: T; label: string; disabled?: boolean; group?: string };

/** Auswahlliste mit Suche ab neun Einträgen. */
export function Select<T extends string = string>({ value, onChange, options, placeholder, literal, className, ...props }: {
  value: T | ""; onChange: (value: T) => void; options: Choice<T>[]; placeholder?: string; literal?: boolean;
  className?: string; id?: string; disabled?: boolean; "aria-label"?: string; "aria-describedby"?: string;
}) {
  return (
    <WebsiteSelect {...props} value={value} wrapperClassName={cn("adm-select", className)}
      onChange={(event) => onChange(event.target.value as T)}>
      {(placeholder || !options.some((option) => option.value === value)) && <option value="" disabled>{placeholder || "Auswählen"}</option>}
      {[...new Set(options.map((option) => option.group))].map((group) => {
        const list = options.filter((option) => option.group === group).map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled} translate={literal ? "no" : undefined}>{option.label}</option>
        ));
        return group ? <optgroup key={group} label={group}>{list}</optgroup> : list;
      })}
    </WebsiteSelect>
  );
}

export function SearchField({ value, onChange, placeholder, label, className, autoFocus, onSubmit, busy }: {
  value: string; onChange: (value: string) => void; placeholder: string; label?: string; className?: string;
  autoFocus?: boolean; onSubmit?: () => void; busy?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("adm-search", className)} role="search">
      {busy ? <Loader2 size={16} className="adm-spin" aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
      <input ref={input} type="text" inputMode="search" enterKeyHint="search" value={value} placeholder={placeholder}
        aria-label={label || placeholder} autoComplete="off" autoFocus={autoFocus} onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onSubmit) { event.preventDefault(); onSubmit(); }
          if (event.key === "Escape" && value) { event.stopPropagation(); onChange(""); }
        }} />
      {value && <button type="button" aria-label="Suche löschen" onClick={() => { onChange(""); input.current?.focus(); }}><X size={15} aria-hidden="true" /></button>}
    </div>
  );
}

/** Umschalter für wenige, sich ausschließende Ansichten. */
export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T; onChange: (value: T) => void; label: string; className?: string;
  options: Array<{ value: T; label: string; count?: number | null; disabled?: boolean }>;
}) {
  const root = useRef<HTMLDivElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const place = useCallback(() => {
    const active = root.current?.querySelector<HTMLElement>('[aria-checked="true"]');
    if (!thumb.current) return;
    thumb.current.style.opacity = active ? "1" : "0";
    if (!active) return;
    thumb.current.style.width = `${active.offsetWidth}px`;
    thumb.current.style.transform = `translateX(${active.offsetLeft}px)`;
  }, []);
  useLayoutEffect(place);
  useEffect(() => {
    if (!root.current) return;
    const observer = new ResizeObserver(place);
    observer.observe(root.current);
    return () => observer.disconnect();
  }, [place]);
  const move = (event: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const usable = options.filter((option) => !option.disabled);
    const next = usable[(usable.findIndex((option) => option.value === value) + step + usable.length) % usable.length];
    if (!next) return;
    onChange(next.value);
    requestAnimationFrame(() => root.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus());
  };
  return (
    <div ref={root} role="radiogroup" aria-label={label} className={cn("adm-segmented", className)} onKeyDown={move}>
      <span ref={thumb} aria-hidden="true" className="adm-segmented-thumb" />
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={value === option.value} disabled={option.disabled}
          tabIndex={value === option.value ? 0 : -1} onClick={() => onChange(option.value)}>
          <span>{option.label}</span>{option.count != null && <small>{option.count}</small>}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label, disabled, busy, id, ...props }: {
  checked: boolean; onChange: (checked: boolean) => void; label?: string; disabled?: boolean; busy?: boolean;
  id?: string; "aria-describedby"?: string; "aria-labelledby"?: string;
}) {
  return (
    <button type="button" role="switch" id={id} className="adm-toggle" aria-checked={checked} aria-label={label}
      aria-busy={busy || undefined} disabled={disabled || busy} onClick={() => onChange(!checked)} {...props}><i aria-hidden="true" /></button>
  );
}

/** Einstellung in einer Zeile: links Name und Erklärung, rechts Bedienung. */
export function Setting({ title, hint, children, htmlFor }: {
  title: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; htmlFor?: string;
}) {
  return (
    <div className="adm-setting">
      <div>{htmlFor ? <label htmlFor={htmlFor}>{title}</label> : <b>{title}</b>}{hint && <p>{hint}</p>}</div>
      <div>{children}</div>
    </div>
  );
}

/* ── Zustände ─────────────────────────────────────────────────────── */

export function Empty({ title, children, action }: { title: React.ReactNode; children?: React.ReactNode; action?: React.ReactNode }) {
  return <div className="adm-empty"><b>{title}</b>{children && <p>{children}</p>}{action}</div>;
}

export function LoadError({ message, onRetry, busy }: { message?: string; onRetry?: () => void; busy?: boolean }) {
  return (
    <div className="adm-empty" role="alert" data-tone="bad">
      <AlertTriangle size={20} aria-hidden="true" />
      <b>Die Daten konnten nicht geladen werden.</b>
      {message && <p>{message}</p>}
      {onRetry && <Button icon={RefreshCw} busy={busy} onClick={onRetry}>Erneut versuchen</Button>}
    </div>
  );
}

/** Platzhalter in Form der späteren Zeilen, damit nichts springt. */
export function Skeleton({ rows = 5, figures = 0 }: { rows?: number; figures?: number }) {
  return (
    <div className="adm-skeleton" role="status">
      <span className="sr-only">Wird geladen …</span>
      {figures > 0 && <div aria-hidden="true">{Array.from({ length: figures }, (_, i) => <i key={i} />)}</div>}
      {Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true"><i /><i style={{ width: `${62 - (i * 13) % 34}%` }} /></span>)}
    </div>
  );
}

/** Reihenfolge überall gleich: laden, Fehler, leer, Inhalt. */
export function Loaded<T>({ resource, rows, figures, children }: {
  resource: { data: T | null; error: string; loading: boolean; busy: boolean; reload: () => Promise<boolean> };
  rows?: number; figures?: number; children: (data: T) => React.ReactNode;
}) {
  if (resource.data) return <>
    {resource.error && <Notice tone="warn" title="Die Anzeige ist nicht mehr aktuell."
      actions={<Button busy={resource.busy} onClick={() => void resource.reload()}>Erneut versuchen</Button>}>{resource.error}</Notice>}
    {children(resource.data)}
  </>;
  if (resource.error) return <LoadError message={resource.error} busy={resource.busy} onRetry={() => void resource.reload()} />;
  return <Skeleton rows={rows} figures={figures} />;
}

/* ── Dialog ───────────────────────────────────────────────────────── */

export function Dialog({ title, description, onClose, children, footer, size = "medium", busy, role }: {
  title: React.ReactNode; description?: React.ReactNode; onClose: () => void; children?: React.ReactNode;
  footer?: React.ReactNode; size?: "small" | "medium" | "large" | "sheet"; busy?: boolean; role?: "alertdialog";
}) {
  const node = useRef<HTMLDialogElement>(null);
  const pressed = useRef(false);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = node.current;
    if (!dialog) return;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    dialog.querySelector<HTMLElement>("[data-initial-focus]")?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={node} className="adm-dialog" data-size={size} role={role} aria-modal="true" aria-labelledby={`${id}-title`}
      aria-describedby={description ? `${id}-text` : undefined} aria-busy={busy || undefined}
      onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); if (!busy) onClose(); }}
      onPointerDown={(event) => { pressed.current = event.target === event.currentTarget; }}
      onClick={(event) => { if (!busy && pressed.current && event.target === event.currentTarget) onClose(); pressed.current = false; }}>
      <div className="adm-dialog-box">
        <header>
          <div><h2 id={`${id}-title`}>{title}</h2>{description && <p id={`${id}-text`}>{description}</p>}</div>
          <IconButton icon={X} label="Schließen" disabled={busy} onClick={onClose} />
        </header>
        {children && <div className="adm-dialog-body">{children}</div>}
        {footer && <footer>{footer}</footer>}
      </div>
    </dialog>
  );
}

/** Die eine Rückfrage für alles, was sich nicht zurücknehmen lässt. */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel, destructive, onFinish }: {
  title: string; message: string; confirmLabel: string; cancelLabel: string; destructive?: boolean; onFinish: (confirmed: boolean) => void;
}) {
  return (
    <Dialog size="small" role="alertdialog" title={title} description={message} onClose={() => onFinish(false)} footer={<>
      <Button data-initial-focus onClick={() => onFinish(false)}>{cancelLabel}</Button>
      <Button tone={destructive ? "danger" : "primary"} onClick={() => onFinish(true)}>{confirmLabel}</Button>
    </>} />
  );
}

/* ── Tooltip ──────────────────────────────────────────────────────── */

/** Ein einziger Tooltip für alle Elemente mit `data-tip`. */
export function TooltipHost() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let timer: number | undefined;
    let owner: Element | null = null;
    const hide = () => { window.clearTimeout(timer); owner = null; if (box.current) box.current.dataset.open = "false"; };
    const show = (target: Element, wait: number) => {
      if (owner === target) return;
      hide();
      owner = target;
      timer = window.setTimeout(() => {
        const node = box.current, source = target.getAttribute("data-tip") || "";
        const text = target.closest("[data-no-translate]") ? source : translateWebsiteText(source, websiteLocale().startsWith("en") ? "en" : "de");
        if (!node || !text || !target.isConnected) return;
        // Ein modaler Dialog liegt in der obersten Browser-Ebene; der Tooltip muss mit hinein.
        const host = target.closest("dialog[open]") || document.querySelector(".adm");
        if (host && node.parentElement !== host) host.appendChild(node);
        node.textContent = text;
        const rect = target.getBoundingClientRect();
        const width = node.offsetWidth, height = node.offsetHeight;
        const side = target.getAttribute("data-tip-side") === "right";
        const left = side ? rect.right + 8 : rect.left + rect.width / 2 - width / 2;
        const below = rect.bottom + 8 + height < window.innerHeight;
        const top = side ? rect.top + rect.height / 2 - height / 2 : below ? rect.bottom + 6 : rect.top - height - 6;
        node.style.transform = `translate(${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px, ${Math.max(8, top)}px)`;
        node.dataset.open = "true";
      }, wait);
    };
    const over = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const target = (event.target as Element).closest?.("[data-tip]");
      if (target) show(target, 420); else hide();
    };
    const focus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (target.matches?.("[data-tip]:focus-visible")) show(target, 0); else hide();
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") hide(); };
    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("pointerdown", hide);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", key);
    return () => {
      hide();
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("pointerdown", hide);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", key);
    };
  }, []);
  return <div className="adm-tip-home"><div ref={box} className="adm-tip" data-open="false" data-no-translate aria-hidden="true" /></div>;
}

/* ── Liste und Einzelansicht ──────────────────────────────────────── */

export function useWide(query = "(min-width: 1181px)") {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return wide;
}

/** Auf breiten Bildschirmen nebeneinander, sonst öffnet die Einzelansicht als Blatt. */
export function MasterDetail({ list, detail, title, onClose, hint = "Wähle links einen Eintrag." }: {
  list: React.ReactNode; detail: React.ReactNode | null; title: React.ReactNode; onClose: () => void; hint?: string;
}) {
  const wide = useWide();
  if (!wide) return <>{list}{detail && <Dialog size="sheet" title={title} onClose={onClose}>{detail}</Dialog>}</>;
  return (
    <Split ratio="list">
      <div className="adm-stack">{list}</div>
      <section className="adm-surface adm-detail" aria-label={typeof title === "string" ? title : undefined}>
        {detail ? <><h2 className="adm-detail-title">{title}</h2>{detail}</> : <Empty title={hint} />}
      </section>
    </Split>
  );
}
