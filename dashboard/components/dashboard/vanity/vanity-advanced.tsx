"use client";

import { useState, type ReactNode } from "react";
import { Loader2, RotateCcw, Send, X } from "lucide-react";
import { AdvancedMessage, DiscordPreview, Setting, TOKEN_NAMES, TokenField, mention } from "@/components/dashboard/event-message";
import { ChannelPicker, MultiRolePicker } from "@/components/dashboard/pickers";
import { day } from "@/components/dashboard/use-event-module";
import { UserPicker } from "@/components/dashboard/user-picker";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import type { Copy } from "@/lib/community-events";
import type { VanityKind, VanitySettings, VanityState } from "@/lib/vanity";

const SAMPLE = "Mika";

function Segments<Key extends string>({ value, options, label, onChange }: { value: Key; options: ReadonlyArray<readonly [Key, string]>; label: string; onChange: (key: Key) => void }) {
  return <div className="ct-vanity-segments" role="group" aria-label={label}>{options.map(([key, name]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{name}</button>)}</div>;
}

/** Everything a server can change but never has to. */
export function VanityAdvanced({ guildId, state, value, busy, t, set, onTest, onReset }: {
  guildId: string; state: VanityState; value: VanitySettings; busy: string | null; t: Copy; set: (patch: Partial<VanitySettings>) => void; onTest: (kind: VanityKind) => void; onReset: (scope: VanityKind | "all") => void;
}) {
  const [kind, setKind] = useState<VanityKind>("granted");
  const card = value[kind], rule = state.rules[0], defaults = state.defaults[kind];
  const logged = kind === "granted" ? value.log_granted : value.log_removed;
  const values = {
    "{user.mention}": mention(SAMPLE), "{user.name}": SAMPLE, "{user.tag}": SAMPLE.toLowerCase(), "{user.id}": "123456789012345678", "{user.created_at}": day(1700000000), "{user.joined_at}": day(1735689600),
    "{user.top_role}": rule?.roleName || t("Rolle", "Role"), "{vanity.trigger}": rule?.display || ".gg/dein-server", "{vanity.role}": mention(rule?.roleName || t("Rolle", "Role")), "{vanity.role_name}": rule?.roleName || t("Rolle", "Role"),
    "{vanity.count}": String(rule?.holders ?? 1), "{server.name}": state.server, "{server.member_count}": String(state.members), "{server.owner}": t("Inhaber", "Owner"),
  };
  const delays: [number, string][] = [[0, t("Nach 30 Sekunden", "After 30 seconds")], [1, t("Nach 1 Minute", "After 1 minute")], [5, t("Nach 5 Minuten", "After 5 minutes")], [15, t("Nach 15 Minuten", "After 15 minutes")], [60, t("Nach 1 Stunde", "After 1 hour")], [1440, t("Nach 1 Tag", "After 1 day")]];
  if (!delays.some(([minutes]) => minutes === value.remove_after)) delays.push([value.remove_after, t(`Nach ${value.remove_after} Minuten`, `After ${value.remove_after} minutes`)]);
  const people = value.exempt_users.map((id) => state.exemptPeople.find((person) => person.id === id) ?? { id, name: null });
  const row = (title: string, text: string, children: (id: string) => ReactNode) => <Setting title={title} text={text}>{children}</Setting>;
  return <>
    <section className="ct-settings-card ct-jail-settings" data-no-translate>
      <header><h2>{t("Verhalten", "Behaviour")}</h2></header>
      <p className="ct-vanity-note">{t("Wer offline oder unsichtbar ist, behält seine Rolle. Discord zeigt dann keinen Status, deshalb ändert CloudTIX nichts.", "Anyone offline or invisible keeps the role. Discord shows no status then, so CloudTIX changes nothing.")}</p>
      {row(t("Rolle entziehen", "Take the role back"), t("Erst wenn der Text so lange fehlt.", "Only after the text has been gone this long."), () => <WebsiteSelect aria-label={t("Rolle entziehen", "Take the role back")} value={value.remove_after} onChange={(event) => set({ remove_after: Number(event.target.value) })}>
        {delays.map(([minutes, label]) => <option key={minutes} value={minutes}>{label}</option>)}</WebsiteSelect>)}
      {row(t("Nach manuellem Entfernen wieder vergeben", "Give again after manual removal"), t("Aus: Nimmt dein Team jemandem die Rolle, bleibt sie weg, bis der Text einmal fehlte.", "Off: if your team takes the role from someone, it stays away until the text was gone once."),
        (id) => <DashboardToggle checked={value.restore} onChange={(event) => set({ restore: event.target.checked })} aria-labelledby={id} />)}
    </section>
    <section className="ct-settings-card ct-jail-settings" data-no-translate>
      <header><h2>{t("Ausnahmen", "Exceptions")}</h2></header>
      {row(t("Rollen", "Roles"), t("Mitglieder mit einer dieser Rollen bleiben unberührt.", "Members with one of these roles are left alone."), () => <MultiRolePicker guildId={guildId} value={[...value.exempt_roles]} onChange={(roles) => set({ exempt_roles: roles })} placeholder={t("Keine", "None")} maxSelected={50} />)}
      {row(t("Mitglieder", "Members"), t("Einzelne Personen ohne passende Rolle.", "Single people without a matching role."), () => <div className="ct-hp-people">
        <UserPicker key={people.length} guildId={guildId} value="" onChange={(id) => { if (id && !value.exempt_users.includes(id)) set({ exempt_users: [...value.exempt_users, id] }); }} label={t("Mitglied hinzufügen", "Add a member")} placeholder={t("Name suchen oder ID einfügen", "Search by name or paste an ID")} />
        {people.length > 0 && <ul>{people.map((person) => <li key={person.id}><span>{person.name ?? person.id}</span>
          <button type="button" onClick={() => set({ exempt_users: value.exempt_users.filter((id) => id !== person.id) })} aria-label={t(`${person.name ?? person.id} entfernen`, `Remove ${person.name ?? person.id}`)}><X size={17} aria-hidden="true" /></button></li>)}</ul>}
      </div>)}
    </section>
    <div className="ct-event-editor">
      <div className="ct-event-pane">
        <div className="ct-event-pane-head" data-no-translate><h2>{t("Protokoll", "Log")}</h2></div>
        <div className="ct-event-field"><Setting title={t("Kanal für alle Regeln", "Channel for all rules")} text={t("Einzelne Regeln können einen eigenen Kanal haben.", "Single rules can have their own channel.")}>
          {() => <ChannelPicker guildId={guildId} value={value.log_channel_id || ""} onChange={(next) => set({ log_channel_id: next || null })} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />}</Setting></div>
        <div data-no-translate><Segments label={t("Nachricht wählen", "Choose a message")} value={kind} onChange={setKind} options={[["granted", t("Rolle vergeben", "Role given")], ["removed", t("Rolle entfernt", "Role removed")]]} /></div>
        <div className="ct-event-field"><Setting title={t("Diese Nachricht senden", "Send this message")}>
          {(id) => <DashboardToggle checked={logged} onChange={(event) => set(kind === "granted" ? { log_granted: event.target.checked } : { log_removed: event.target.checked })} aria-labelledby={id} />}</Setting></div>
        {logged && <div key={kind} className="ct-event-reveal">
          <TokenField label={t("Text", "Text")} value={card.message} fallback={defaults.message} limit={2000} tokens={state.tokens} names={TOKEN_NAMES(t)} onChange={(message) => set({ [kind]: { ...card, message } })} t={t} />
          <AdvancedMessage guildId={guildId} value={card} defaults={{ title: defaults.title }} pingProblem={null} pingText={t("Das Mitglied bekommt eine Erwähnung mit Ton.", "The member is mentioned with a notification.")} onChange={(patch) => set({ [kind]: { ...card, ...patch } })} t={t} />
          <button type="button" className="ct-hp-text-button" onClick={() => onReset(kind)} disabled={Boolean(busy)} data-no-translate><RotateCcw size={17} aria-hidden="true" />{t("Diese Nachricht zurücksetzen", "Reset this message")}</button>
        </div>}
      </div>
      <div className="ct-event-side">
        <DiscordPreview value={card} defaults={defaults} values={values} member={SAMPLE} banner={null} pictures={{ "{user.avatar}": "/icon-192.png", "{server.icon}": "/icon-192.png" }} note={t(`Beispiel mit dem Mitglied ${SAMPLE}`, `Example with the member ${SAMPLE}`)} t={t} />
        <button type="button" className="ct-hero-button is-quiet" onClick={() => onTest(kind)} disabled={Boolean(busy) || !value.log_channel_id} data-no-translate>{busy === "test" ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}{t("Testnachricht senden", "Send test message")}</button>
        <p className="ct-jail-hint" data-no-translate>{value.log_channel_id ? t("Der Test zeigt auch ungespeicherte Änderungen und benachrichtigt niemanden.", "The test includes unsaved changes and notifies nobody.") : t("Wähle zuerst einen Kanal.", "Choose a channel first.")}</p>
      </div>
    </div>
    <section className="ct-overview-card ct-hp-reset" data-no-translate><div><h2>{t("Zurücksetzen", "Reset")}</h2><p>{t("Setzt Verhalten, Ausnahmen und Nachrichten auf den Standard. Regeln, Kanäle und Zahlen bleiben.", "Restores behaviour, exceptions and messages. Rules, channels and numbers stay.")}</p></div>
      <button type="button" className="ct-hp-text-button" onClick={() => onReset("all")} disabled={Boolean(busy)}><RotateCcw size={17} aria-hidden="true" />{t("Alles auf Standard", "Restore all defaults")}</button></section>
  </>;
}
