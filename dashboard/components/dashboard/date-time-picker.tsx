"use client";

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Clock3 } from "lucide-react";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { cn } from "@/lib/utils";
import styles from "./date-time-picker.module.css";

type Props = {
  label: string;
  className?: string;
} & (
  | { kind: "time"; value: string; onChange: (time: string) => void; allowMidnightEnd?: boolean }
  | { kind: "appointment"; name: string; required: boolean }
);

const pad = (n: number) => String(n).padStart(2, "0");

// These are wall-clock values. Only the server resolves them to an instant in Berlin.
function todayInBerlin() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join("-");
}

function calendarDate(iso: string, days = 0, months = 0) {
  const date = new Date(iso + "T12:00:00Z");
  if (months) {
    const day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + months + 1, 0);
    date.setUTCDate(Math.min(day, date.getUTCDate()));
  }
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function Calendar({ selected, onSelect }: { selected: string; onSelect: (date: string) => void }) {
  const { language } = useLanguage();
  const en = language === "en";
  const locale = en ? "en-GB" : "de-DE";
  const [cursor, setCursor] = useState(selected);
  const today = todayInBerlin();
  const grid = useRef<HTMLDivElement>(null);
  const first = cursor.slice(0, 8) + "01";
  const offset = (new Date(first).getUTCDay() + 6) % 7;
  const lastDay = new Date(calendarDate(first, -1, 1)).getUTCDate();
  const week = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });
  const full = new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" });

  function navigate(event: KeyboardEvent<HTMLButtonElement>, value: string) {
    const weekday = (new Date(value).getUTCDay() + 6) % 7;
    const offsets: Record<string, number> = {
      ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, Home: -weekday, End: 6 - weekday,
    };
    const months = event.key === "PageUp" ? -1 : event.key === "PageDown" ? 1 : 0;
    if (!months && !(event.key in offsets)) return;
    event.preventDefault();
    setCursor(calendarDate(value, offsets[event.key] || 0, months));
    requestAnimationFrame(() => grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus());
  }

  return <div className={styles.calendar}>
    <div className={styles.month}>
      <button type="button" aria-label={en ? "Previous month" : "Voriger Monat"} onClick={() => setCursor(calendarDate(cursor, 0, -1))}><ChevronLeft size={18} /></button>
      <strong aria-live="polite">{new Date(cursor).toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
      <button type="button" aria-label={en ? "Next month" : "Nächster Monat"} onClick={() => setCursor(calendarDate(cursor, 0, 1))}><ChevronRight size={18} /></button>
    </div>
    <div ref={grid} className={styles.days}>
      {Array.from({ length: 7 }, (_, index) => <span aria-hidden="true" key={index}>{week.format(new Date(calendarDate(first, index - offset)))}</span>)}
      {Array.from({ length: lastDay }, (_, index) => {
        const value = first.slice(0, 8) + pad(index + 1);
        return <button type="button" key={value} aria-label={full.format(new Date(value))}
          aria-pressed={selected === value} aria-current={value === today ? "date" : undefined}
          tabIndex={cursor === value ? 0 : -1}
          style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
          onKeyDown={event => navigate(event, value)} onClick={() => { setCursor(value); onSelect(value); }}>
          {index + 1}
        </button>;
      })}
    </div>
    <div className={styles.selectedDay}>
      <time dateTime={selected} aria-live="polite">
        {new Date(selected).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}
      </time>
      <button type="button" onClick={() => { setCursor(today); onSelect(today); }}>{en ? "Today" : "Heute"}</button>
    </div>
  </div>;
}

function TimePart({ label, value, max, change }: {
  label: string; value: string; max: number; change: (value: string) => void;
}) {
  const { language } = useLanguage();
  const en = language === "en";
  const step = (amount: number) => change(pad((Number(value) + amount + max + 1) % (max + 1)));
  return <div className={styles.part}>
    <button type="button" disabled={!max} aria-label={label + (en ? " +1" : " erhöhen")} onClick={() => step(1)}><ChevronUp size={18} /></button>
    <input type="text" inputMode="numeric" autoComplete="off" disabled={!max} role="spinbutton" aria-label={label}
      aria-valuenow={Number(value)} aria-valuemin={0} aria-valuemax={max} value={value}
      onFocus={event => event.currentTarget.select()} onBlur={() => change(pad(Number(value)))}
      onChange={event => {
        const next = event.target.value;
        if (/^\d{0,2}$/.test(next) && Number(next) <= max) change(next);
      }}
      onKeyDown={event => {
        if (event.key === "ArrowUp" || event.key === "ArrowDown") {
          event.preventDefault();
          step(event.key === "ArrowUp" ? 1 : -1);
        } else if (event.key === "Home" || event.key === "End") {
          event.preventDefault();
          change(pad(event.key === "Home" ? 0 : max));
        }
      }} />
    <button type="button" disabled={!max} aria-label={label + (en ? " −1" : " verringern")} onClick={() => step(-1)}><ChevronDown size={18} /></button>
  </div>;
}

export function DateTimePicker(props: Props) {
  const { language } = useLanguage();
  const en = language === "en";
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [appointment, setAppointment] = useState("");
  const [date, setDate] = useState("");
  const [hour, setHour] = useState("09");
  const [minute, setMinute] = useState("00");
  const withDate = props.kind === "appointment";
  const value = withDate ? appointment : props.value;
  const display = withDate && appointment
    ? new Date(appointment + ":00Z").toLocaleString(en ? "en-GB" : "de-DE", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" })
    : value || (en ? "Select date and time" : "Datum und Uhrzeit wählen");

  useEffect(() => {
    const form = trigger.current?.form;
    if (!form || !withDate) return;
    const reset = () => { setAppointment(""); setOpen(false); };
    form.addEventListener("reset", reset);
    return () => form.removeEventListener("reset", reset);
  }, [withDate]);

  const focusPanel = useCallback((node: HTMLDivElement | null) => {
    if (node) node.querySelector<HTMLElement>(withDate ? '[tabindex="0"]' : "input")?.focus({ preventScroll: true });
  }, [withDate]);

  function toggle() {
    if (open) { setOpen(false); return; }
    const [day, time] = withDate ? value.split("T") : ["", value];
    const [h, m] = (time || "09:00").split(":");
    setDate(day || todayInBerlin());
    setHour(h);
    setMinute(m);
    setOpen(true);
  }

  function finish() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }
  function apply() {
    if (trigger.current?.matches(":disabled")) return;
    const time = pad(Number(hour)) + ":" + pad(Number(minute));
    if (withDate) setAppointment(date + "T" + time);
    else props.onChange(time);
    finish();
  }

  return <div className={styles.picker} data-date-picker="">
    <button ref={trigger} type="button" className={cn(styles.trigger, props.className)}
      aria-label={props.label + " · " + display} aria-expanded={open} aria-haspopup="dialog" aria-controls={open ? id : undefined} onClick={toggle}>
      {withDate ? <CalendarDays size={16} aria-hidden /> : <Clock3 size={15} aria-hidden />}<span>{display}</span>
    </button>
    {withDate && <input type="text" hidden tabIndex={-1} name={props.name} required={props.required} value={appointment} onChange={() => {}} />}
    <PopoverLayer open={open} anchor={trigger} onClose={() => setOpen(false)}
      width={withDate ? 356 : 264} maxHeight={withDate ? 570 : 252} className={styles.popover}>
      <div id={id} role="dialog" aria-label={props.label} className={styles.panel}
        ref={focusPanel}
        onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); finish(); }
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) { event.preventDefault(); apply(); }
          if (event.key === "Tab") {
            const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not([disabled], [tabindex="-1"]), input:not([disabled])');
            if (event.target === controls[event.shiftKey ? 0 : controls.length - 1]) finish();
          }
        }}>
        <strong className={styles.label}>{props.label}</strong>
        {withDate && <Calendar selected={date} onSelect={setDate} />}
        <div className={styles.time}>
          <TimePart label={en ? "Hours" : "Stunden"} value={hour} max={!withDate && props.allowMidnightEnd ? 24 : 23}
            change={next => { setHour(next); if (next === "24") setMinute("00"); }} />
          <span aria-hidden="true">:</span>
          <TimePart label={en ? "Minutes" : "Minuten"} value={minute} max={hour === "24" ? 0 : 59} change={setMinute} />
        </div>
        <div className={styles.actions}>
          {withDate && !props.required && appointment && <button type="button" onClick={() => { setAppointment(""); finish(); }}>{en ? "Clear" : "Leeren"}</button>}
          <button type="button" onClick={finish}>{en ? "Cancel" : "Abbrechen"}</button>
          <button type="button" className={styles.apply} onClick={apply}>{en ? "Apply" : "Übernehmen"}</button>
        </div>
      </div>
    </PopoverLayer>
  </div>;
}
