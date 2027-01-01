"use client";

import { useId, type ReactNode } from "react";
import { Ban, DoorOpen, Eye, RotateCcw, Timer, UserX, X, type LucideIcon } from "lucide-react";
import { ChannelPicker, MultiRolePicker, RolePicker } from "@/components/dashboard/pickers";
import { UserPicker } from "@/components/dashboard/user-picker";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { HONEYPOT_ACTIONS, honeypotAction, type HoneypotAction, type HoneypotSettings, type HoneypotState } from "@/lib/honeypot";
import { HoneypotNotice } from "./honeypot-notice";

export type Copy = (de: string, en: string) => string;
export type SettingsView = "action" | "message" | "exceptions" | "channels";
type Edit = {
  guildId: string; state: HoneypotState; draft: HoneypotSettings; busy: boolean; t: Copy;
  set: <K extends keyof HoneypotSettings>(key: K, value: HoneypotSettings[K]) => void;
};
export const ACTION_ICONS: Record<HoneypotAction, LucideIcon> = { observe: Eye, timeout: Timer, kick: DoorOpen, softban: UserX, ban: Ban };

function Row({ title, text, wide = false, children }: { title: string; text: string; wide?: boolean; children: (labelId: string) => ReactNode }) {
  const id = useId();
  return <div className="ct-hp-row" data-wide={wide || undefined}>
    <div><b id={id}>{title}</b><p>{text}</p></div>
    <div role="group" aria-labelledby={id}>{children(id)}</div>
  </div>;
}

/** One choice out of five, with its consequence in plain words. */
export function ActionChoice({ value, onChange, t, disabled }: { value: HoneypotAction; onChange: (value: HoneypotAction) => void; t: Copy; disabled?: boolean }) {
  const name = useId();
  return <fieldset className="ct-hp-choices" disabled={disabled}>
    <legend className="sr-only">{t("Maßnahme", "Action")}</legend>
    {HONEYPOT_ACTIONS.map((key) => {
      const words = honeypotAction(key, t), Icon = ACTION_ICONS[key];
      return <label key={key} data-checked={value === key || undefined}>
        <input type="radio" name={name} value={key} checked={value === key} onChange={() => onChange(key)} />
        <Icon size={20} aria-hidden="true" />
        <span><b>{words.name}</b>{key === "softban" && <em>{t("Empfohlen", "Recommended")}</em>}<small>{words.text}</small></span>
      </label>;
    })}
  </fieldset>;
}

function durations(t: Copy): [number, string][] {
  return [[10, t("10 Minuten", "10 minutes")], [60, t("1 Stunde", "1 hour")], [1440, t("1 Tag", "1 day")], [10080, t("1 Woche", "1 week")], [40320, t("4 Wochen", "4 weeks")]];
}

function ActionSettings({ state, draft, set, busy, t }: Edit) {
  const lengths = durations(t);
  if (!lengths.some(([minutes]) => minutes === draft.timeout_minutes)) lengths.push([draft.timeout_minutes, t(`${draft.timeout_minutes} Minuten`, `${draft.timeout_minutes} minutes`)]);
  const deletes = draft.action === "softban" || draft.action === "ban";
  return <section className="ct-overview-card">
    <div className="ct-card-heading"><div><h2>{t("Was passiert mit dem Konto?", "What happens to the account?")}</h2><p>{t("Gilt für jedes Konto, das im Köderkanal schreibt und nicht ausgenommen ist.", "Applies to every account that writes in the bait channel and is not exempt.")}</p></div></div>
    {state.current ? <ActionChoice value={draft.action} onChange={(value) => set("action", value)} t={t} disabled={busy} />
      : <p className="ct-jail-hint">{t("Der laufende Bot verwendet immer Softban. Weitere Maßnahmen erscheinen nach seinem nächsten Update.", "The running bot always uses softban. More actions appear after its next update.")}</p>}
    {draft.action === "timeout" && <Row title={t("Dauer des Timeouts", "Timeout length")} text={t("Danach kann das Konto wieder schreiben.", "After that, the account can write again.")}>
      {() => <WebsiteSelect aria-label={t("Dauer des Timeouts", "Timeout length")} value={draft.timeout_minutes} disabled={busy} onChange={(event) => set("timeout_minutes", Number(event.target.value))}>
        {lengths.map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}
      </WebsiteSelect>}</Row>}
    {deletes && <Row title={t("Nachrichten löschen", "Delete messages")} text={t("Entfernt, was das Konto zuletzt auf dem ganzen Server geschrieben hat.", "Removes what the account wrote on the whole server lately.")}>
      {() => <WebsiteSelect aria-label={t("Nachrichten löschen", "Delete messages")} value={draft.delete_days} disabled={busy} onChange={(event) => set("delete_days", Number(event.target.value))}>
        {[0, 1, 2, 3, 4, 5, 6, 7].map((days) => <option key={days} value={days}>{days === 0 ? t("Nichts löschen", "Delete nothing") : days === 1 ? t("Letzte 24 Stunden", "Last 24 hours") : t(`Letzte ${days} Tage`, `Last ${days} days`)}</option>)}
      </WebsiteSelect>}</Row>}
    {state.current && draft.action !== "observe" && <Row title={t("Direktnachricht an das Konto", "Direct message to the account")} text={t("Erklärt den Grund. Hilft Leuten, deren Konto gestohlen wurde.", "Explains the reason. Helps people whose account was hijacked.")}>
      {(id) => <DashboardToggle checked={draft.notify_member} disabled={busy} onChange={(event) => set("notify_member", event.target.checked)} aria-labelledby={id} />}</Row>}
  </section>;
}

function MessageSettings({ state, draft, set, busy, t, onReset }: Edit & { onReset: () => void }) {
  const titleId = useId(), textId = useId();
  const standard = state.notices[draft.action] ?? { title: "", text: "" };
  const own = draft.notice_title !== null || draft.notice_text !== null;
  if (!state.current) return <section className="ct-overview-card"><p className="ct-jail-hint">{t("Eigene Texte sind nach dem nächsten Update des Bots möglich.", "Your own texts are possible after the next bot update.")}</p></section>;
  return <div className="ct-hp-editor">
    <section className="ct-overview-card">
      <div className="ct-card-heading"><div><h2>{t("Warnung im Köderkanal", "Warning in the bait channel")}</h2><p>{t("Leere Felder verwenden den Standardtext. Er nennt immer die aktuelle Maßnahme.", "Empty fields use the default text. It always names the current action.")}</p></div></div>
      <div className="ct-hp-fields">
        <div><label htmlFor={titleId}>{t("Überschrift", "Heading")}</label>
          <input id={titleId} className="ct-settings-text" value={draft.notice_title ?? ""} placeholder={standard.title} maxLength={state.limits.title} disabled={busy} onChange={(event) => set("notice_title", event.target.value || null)} /></div>
        <div><label htmlFor={textId}>{t("Text", "Text")}</label>
          <textarea id={textId} className="ct-settings-text" rows={7} value={draft.notice_text ?? ""} placeholder={standard.text.replaceAll("**", "")} maxLength={state.limits.text} disabled={busy} onChange={(event) => set("notice_text", event.target.value || null)} />
          <p>{t("**Fett** hebt Wörter hervor.", "**Bold** highlights words.")} {(draft.notice_text ?? "").length} / {state.limits.text}</p></div>
      </div>
      <button type="button" className="ct-hp-text-button" onClick={onReset} disabled={busy || !own}><RotateCcw size={17} aria-hidden="true" />{t("Standardtext verwenden", "Use the default text")}</button>
    </section>
    <HoneypotNotice title={draft.notice_title?.trim() || standard.title} text={draft.notice_text?.trim() || standard.text} total={state.total} action={draft.action} channel={(state.channelName ?? "d0nt-s3nt-h3r3").toLowerCase()} t={t} />
  </div>;
}

function ExceptionSettings({ guildId, state, draft, set, busy, t }: Edit) {
  const people = draft.whitelist_users.map((id) => state.exempt.find((person) => person.id === id) ?? { id, name: null, avatar: null });
  return <section className="ct-overview-card">
    <div className="ct-card-heading"><div><h2>{t("Wer wird in Ruhe gelassen?", "Who is left alone?")}</h2><p>{t("Serverinhaber und Bots sind immer ausgenommen.", "The server owner and bots are always exempt.")}</p></div></div>
    {state.current && <Row title={t("Dein Team", "Your team")} text={t("Alle mit einem Moderationsrecht, zum Beispiel „Nachrichten verwalten“.", "Everyone with a moderation permission, for example “Manage Messages”.")}>
      {(id) => <DashboardToggle checked={draft.protect_staff} disabled={busy} onChange={(event) => set("protect_staff", event.target.checked)} aria-labelledby={id} />}</Row>}
    <Row wide title={t("Rollen", "Roles")} text={t("Wer eine dieser Rollen hat, kann im Köderkanal schreiben.", "Anyone with one of these roles can write in the bait channel.")}>
      {() => <MultiRolePicker guildId={guildId} value={draft.whitelist_roles} onChange={(value: string[]) => set("whitelist_roles", value)} placeholder={t("Rollen auswählen", "Choose roles")} disabled={busy} />}</Row>
    {state.current && <Row wide title={t("Mitglieder", "Members")} text={t("Einzelne Personen ohne passende Rolle.", "Single people without a matching role.")}>
      {() => <div className="ct-hp-people">
        <UserPicker key={people.length} guildId={guildId} value="" onChange={(id) => { if (id && !draft.whitelist_users.includes(id)) set("whitelist_users", [...draft.whitelist_users, id]); }} label={t("Mitglied hinzufügen", "Add a member")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")} />
        {people.length > 0 && <ul>{people.map((person) => <li key={person.id}><span>{person.name ?? person.id}</span>
          <button type="button" disabled={busy} onClick={() => set("whitelist_users", draft.whitelist_users.filter((id) => id !== person.id))} aria-label={t(`${person.name ?? person.id} entfernen`, `Remove ${person.name ?? person.id}`)}><X size={17} aria-hidden="true" /></button></li>)}</ul>}
      </div>}</Row>}
  </section>;
}

export function ChannelChoice({ state, value, onChange, disabled, t }: { state: HoneypotState; value: string | null; onChange: (value: string | null) => void; disabled?: boolean; t: Copy }) {
  const known = value && state.channels.some((channel) => channel.id === value);
  return <WebsiteSelect aria-label={t("Köderkanal", "Bait channel")} value={value ?? ""} disabled={disabled} onChange={(event) => onChange(event.target.value || null)}>
    <option value="">{t("Eigenen Kanal anlegen lassen", "Let CloudTIX create a channel")}</option>
    {value && !known && <option value={value}>{t("Gelöschter Kanal", "Deleted channel")}</option>}
    {state.channels.map((channel) => <option key={channel.id} value={channel.id} disabled={!channel.can_send}>#{channel.name}{channel.can_send ? "" : t(" · kein Zugriff", " · no access")}</option>)}
  </WebsiteSelect>;
}

function ChannelSettings({ guildId, state, draft, set, busy, t, onResetAll }: Edit & { onResetAll: () => void }) {
  return <>
    <section className="ct-overview-card">
      <div className="ct-card-heading"><div><h2>{t("Kanäle und Meldungen", "Channels and alerts")}</h2><p>{t("Wo die Falle steht und wer davon erfährt.", "Where the trap is and who hears about it.")}</p></div></div>
      <Row title={t("Köderkanal", "Bait channel")} text={t("Ein eigener Kanal steht ganz oben, weil Spam-Bots dort anfangen. Kanäle, in denen Mitglieder schreiben, sind ungeeignet.", "A channel of its own sits at the very top because spam bots start there. Channels your members use are not suitable.")}>
        {() => <ChannelChoice state={state} value={draft.custom_channel_id} onChange={(value) => set("custom_channel_id", value)} disabled={busy} t={t} />}</Row>
      <Row title={t("Protokollkanal", "Log channel")} text={t("Meldet jeden Vorfall mit Konto und Maßnahme.", "Reports every incident with the account and the action.")}>
        {() => state.current ? <ChannelPicker guildId={guildId} value={draft.log_channel_id || ""} onChange={(value) => set("log_channel_id", value || null)} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />
          : <a className="ct-hp-text-button" href={`/dashboard/guild/${guildId}/botlogs?highlight=honeypot`}>{t("In den Bot-Logs wählen", "Choose in the bot logs")}</a>}</Row>
      {state.current && <Row title={t("Rolle erwähnen", "Mention a role")} text={draft.log_channel_id ? t("Benachrichtigt diese Rolle bei jedem Vorfall.", "Notifies this role about every incident.") : t("Wähle zuerst einen Protokollkanal.", "Choose a log channel first.")}>
        {() => <RolePicker guildId={guildId} value={draft.ping_role_id || ""} onChange={(value) => set("ping_role_id", value || null)} placeholder={t("Niemanden", "Nobody")} disabled={!draft.log_channel_id && !draft.ping_role_id} />}</Row>}
    </section>
    {state.current && <section className="ct-overview-card ct-hp-reset">
      <div><h2>{t("Zurücksetzen", "Reset")}</h2><p>{t("Setzt Maßnahme, Nachricht, Ausnahmen und Meldungen auf den Standard. Köderkanal und Zahlen bleiben.", "Restores the default action, message, exceptions and alerts. The bait channel and the numbers stay.")}</p></div>
      <button type="button" className="ct-hp-text-button" onClick={onResetAll} disabled={busy}><RotateCcw size={17} aria-hidden="true" />{t("Alles auf Standard", "Restore all defaults")}</button>
    </section>}
  </>;
}

export function HoneypotSettingsView({ view, onReset, ...edit }: Edit & { view: SettingsView; onReset: (scope: "message" | "all") => void }) {
  if (view === "action") return <ActionSettings {...edit} />;
  if (view === "message") return <MessageSettings {...edit} onReset={() => onReset("message")} />;
  if (view === "exceptions") return <ExceptionSettings {...edit} />;
  return <ChannelSettings {...edit} onResetAll={() => onReset("all")} />;
}
