"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Hash, Info, MessageSquareWarning, Plus, ScrollText } from "lucide-react";
import { websiteLocale } from "@/lib/i18n/locale";
import { honeypotAction, honeypotResult, type HoneypotAction, type HoneypotIssue, type HoneypotSettings, type HoneypotState } from "@/lib/honeypot";
import { ACTION_ICONS, ActionChoice, ChannelChoice, type Copy, type SettingsView } from "./honeypot-settings";

/** First visit: two decisions, both already answered sensibly. */
export function HoneypotSetup({ state, busy, t, onStart }: { state: HoneypotState; busy: boolean; t: Copy; onStart: (changes: Partial<HoneypotSettings>) => void }) {
  const [own, setOwn] = useState(Boolean(state.settings.custom_channel_id));
  const [channel, setChannel] = useState(state.settings.custom_channel_id);
  const [action, setAction] = useState<HoneypotAction>(state.settings.action);
  return <form className="ct-overview-card ct-hp-setup" onSubmit={(event) => { event.preventDefault(); onStart({ custom_channel_id: own ? channel : null, ...(state.current ? { action } : {}) }); }}>
    <div className="ct-card-heading"><div><h2>{t("In einer Minute eingerichtet", "Set up in a minute")}</h2><p>{t("Beides kannst du später ändern.", "You can change both later.")}</p></div></div>
    <fieldset className="ct-hp-choices" disabled={busy}>
      <legend>{t("Wo soll die Falle stehen?", "Where should the trap be?")}</legend>
      <label data-checked={!own || undefined}><input type="radio" name="ct-hp-place" checked={!own} onChange={() => setOwn(false)} /><Plus size={20} aria-hidden="true" />
        <span><b>{t("Neuer Kanal ganz oben", "New channel at the top")}</b><em>{t("Empfohlen", "Recommended")}</em><small>{t("CloudTIX legt ihn an. Spam-Bots schreiben meist in den ersten Kanal.", "CloudTIX creates it. Spam bots usually write in the first channel.")}</small></span></label>
      <label data-checked={own || undefined}><input type="radio" name="ct-hp-place" checked={own} onChange={() => setOwn(true)} /><Hash size={20} aria-hidden="true" />
        <span><b>{t("Vorhandener Kanal", "Existing channel")}</b><small>{t("Nur ein Kanal, in dem niemand schreibt.", "Only a channel nobody writes in.")}</small></span></label>
    </fieldset>
    {own && <div className="ct-hp-pick"><ChannelChoice state={state} value={channel} onChange={setChannel} disabled={busy} t={t} /></div>}
    {state.current && <div><p className="ct-hp-question">{t("Was passiert mit Konten, die dort schreiben?", "What happens to accounts that write there?")}</p>
      <ActionChoice value={action} onChange={setAction} t={t} disabled={busy} /></div>}
    <button type="submit" className="ct-hero-button" disabled={busy || (own && !channel)}>{t("Honeypot einschalten", "Turn the honeypot on")}</button>
  </form>;
}

/** The whole rule at a glance. Every station leads to its setting. */
export function HoneypotFlow({ state, running, t, onOpen }: { state: HoneypotState; running: boolean; t: Copy; onOpen: (view: SettingsView) => void }) {
  const words = honeypotAction(state.settings.action, t), Icon = ACTION_ICONS[state.settings.action];
  const log = state.settings.log_channel_id && state.channels.find((channel) => channel.id === state.settings.log_channel_id);
  return <ol className="ct-hp-flow" data-running={running || undefined} aria-label={t("So reagiert der Honeypot", "How the honeypot reacts")}>
    <li><button type="button" onClick={() => onOpen("channels")}><Hash size={22} aria-hidden="true" /><span><small>{t("Jemand schreibt in", "Someone writes in")}</small><b>{state.channelName ?? t("Kein Kanal", "No channel")}</b></span></button></li>
    <li><button type="button" onClick={() => onOpen("action")}><Icon size={22} aria-hidden="true" /><span><small>{words.short}</small><b>{words.name}</b></span></button></li>
    <li><button type="button" onClick={() => onOpen("channels")}><ScrollText size={22} aria-hidden="true" /><span><small>{t("Meldung an dein Team", "Report to your team")}</small><b>{log ? `#${log.name}` : t("Nur hier", "Only here")}</b></span></button></li>
  </ol>;
}

const FIXES: Record<string, SettingsView> = { channel_missing: "channels", channel_hidden: "channels", channel_readonly: "channels", channel_no_access: "channels", channel_reserved: "channels", log_missing: "channels", log_no_access: "channels", ping_without_log: "channels", ping_unknown: "channels", no_manage_channels: "channels", observing: "action" };
export function HoneypotIssues({ issues, en, busy, t, onOpen, onResend }: { issues: HoneypotIssue[]; en: boolean; busy: boolean; t: Copy; onOpen: (view: SettingsView) => void; onResend: () => void }) {
  if (!issues.length) return null;
  return <ul className="ct-hp-issues" role="status">{issues.map((issue) => {
    const Icon = issue.level === "info" ? Info : AlertTriangle;
    return <li key={issue.code} data-level={issue.level}><Icon size={20} aria-hidden="true" /><p>{issue.text[en ? 1 : 0]}</p>
      {issue.code === "message_missing" ? <button type="button" onClick={onResend} disabled={busy}>{t("Neu senden", "Send again")}</button>
        : FIXES[issue.code] && <button type="button" onClick={() => onOpen(FIXES[issue.code])}>{issue.code === "observing" ? t("Maßnahme wählen", "Choose an action") : t("Beheben", "Fix")}</button>}</li>;
  })}</ul>;
}

function Days({ state, t }: { state: HoneypotState; t: Copy }) {
  const [active, setActive] = useState<number | null>(null);
  const days = state.history, top = Math.max(1, ...days.map((day) => day.moderations ?? 0));
  if (!days.length) return null;
  const date = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(websiteLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
  const shown = active === null ? null : days[active];
  const sum = days.reduce((total, day) => total + (day.moderations ?? 0), 0);
  const says = (value: number | null) => value === null ? t("nicht erfasst", "not recorded") : value === 1 ? t("1 Maßnahme", "1 action") : t(`${value} Maßnahmen`, `${value} actions`);
  return <div className="ct-hp-days">
    <p aria-live="polite">{shown ? <><b>{says(shown.moderations)}</b> {date(shown.day)}</> : <><b>{says(sum)}</b> {t("in 30 Tagen", "in 30 days")}</>}</p>
    <div className="ct-hp-bars" role="img" tabIndex={0} aria-label={t(`Verlauf der letzten 30 Tage: ${says(sum)}. Pfeiltasten wechseln den Tag.`, `Last 30 days: ${says(sum)}. Arrow keys change the day.`)}
      onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      onKeyDown={(event) => { const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0; if (step) { event.preventDefault(); setActive((old) => Math.min(days.length - 1, Math.max(0, (old ?? days.length) + step))); } }}>
      {days.map((day, index) => <span key={day.day} data-active={active === index || undefined} data-empty={!day.moderations || undefined} data-unknown={day.moderations === null || undefined} onPointerEnter={() => setActive(index)}>
        <i style={{ height: `${(day.moderations ?? 0) / top * 100}%` }} /></span>)}
    </div>
    <div className="ct-hp-axis" aria-hidden="true"><span>{date(days[0].day)}</span><span>{t("Heute", "Today")}</span></div>
  </div>;
}

export function HoneypotNumbers({ state, t }: { state: HoneypotState; t: Copy }) {
  const number = (value: number) => value.toLocaleString(websiteLocale());
  return <section className="ct-overview-card ct-hp-numbers">
    <div className="ct-card-heading"><div><h2>{t("Bisher", "So far")}</h2></div></div>
    <strong>{number(state.total)}</strong>
    <p>{state.total === 1 ? t("automatische Maßnahme", "automatic action") : t("automatische Maßnahmen", "automatic actions")}</p>
    <Days state={state} t={t} />
    {state.week !== null && <dl>
      <div><dt>{t("Letzte 7 Tage", "Last 7 days")}</dt><dd>{number(state.week)}</dd></div>
      {state.detections !== null && <div><dt>{t("Erkannte Verstöße", "Detected violations")}</dt><dd>{number(state.detections)}</dd></div>}
    </dl>}
  </section>;
}

export function HoneypotEvents({ state, t }: { state: HoneypotState; t: Copy }) {
  const time = (at: number) => new Date(at * 1000).toLocaleString(websiteLocale(), { dateStyle: "medium", timeStyle: "short" });
  return <section className="ct-overview-card">
    <div className="ct-card-heading"><div><h2>{t("Letzte Vorfälle", "Latest incidents")}</h2>
      {state.current && <p>{t(`Einträge verschwinden nach ${state.eventDays} Tagen. Nachrichtentexte werden nie gespeichert.`, `Entries disappear after ${state.eventDays} days. Message texts are never stored.`)}</p>}</div></div>
    {state.events.length ? <ul className="ct-hp-events">{state.events.map((event) => {
      const result = honeypotResult(event, t), Icon = result.ok ? CheckCircle2 : AlertTriangle, name = event.person.name || event.person.id;
      return <li key={event.id} data-ok={result.ok}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {event.person.avatar ? <img className="ct-jail-face" src={event.person.avatar} alt="" loading="lazy" /> : <span className="ct-jail-face" aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>}
        <div><b>{name}</b><p><Icon size={16} aria-hidden="true" />{result.text}{event.messages > 1 && <> · {t(`${event.messages} Nachrichten`, `${event.messages} messages`)}</>}</p></div>
        <time dateTime={new Date(event.at * 1000).toISOString()}>{time(event.at)}</time>
      </li>;
    })}</ul> : <div className="ct-jail-empty"><MessageSquareWarning size={26} aria-hidden="true" /><b>{t("Noch nichts passiert", "Nothing yet")}</b>
      <p>{state.current ? t("Sobald jemand in die Falle tappt, steht es hier.", "As soon as someone falls for it, it shows up here.") : t("Die Liste erscheint nach dem nächsten Update des Bots. Gezählt wird schon jetzt.", "The list appears after the next bot update. Counting already works.")}</p></div>}
  </section>;
}
