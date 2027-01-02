"use client";

import { useEffect, useId, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ListChecks, Loader2, MousePointerClick, SmilePlus, X } from "lucide-react";
import { MessageColorPicker } from "@/components/dashboard/design-color-picker";
import { EmojiOnly } from "@/components/dashboard/emoji-field";
import { Part, Setting, TOKEN_NAMES, TokenField } from "@/components/dashboard/event-message";
import { ChannelPicker, MultiRolePicker, RolePicker } from "@/components/dashboard/pickers";
import type { GuildRole } from "@/components/dashboard/setup-steps";
import { moment } from "@/components/dashboard/use-event-module";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { api } from "@/lib/api";
import { isPowerful } from "@/lib/autorole";
import type { Copy } from "@/lib/community-events";
import { nextEmoji, parseMessageLink, roleProblem, type PanelCard, type PanelDraft, type PanelKind, type PanelRole, type PanelState } from "@/lib/role-panels";

type Set = (patch: Partial<PanelDraft>) => void;
export const KIND_ICONS = { button: MousePointerClick, menu: ListChecks, reaction: SmilePlus };
export const kindWords = (kind: PanelKind, t: Copy) => ({
  button: { name: t("Buttons", "Buttons"), text: t("Ein Klick gibt die Rolle, ein zweiter nimmt sie wieder weg.", "One click gives the role, a second one takes it away.") },
  menu: { name: t("Auswahlmenü", "Menu"), text: t("Viele Rollen in einer aufgeräumten Liste.", "Many roles in one tidy list.") },
  reaction: { name: t("Reaktionen", "Reactions"), text: t("Ein Emoji je Rolle. Geht auch auf einer Nachricht, die es schon gibt.", "One emoji per role. Also works on a message that exists already.") },
}[kind]);

export function KindChoice({ value, only, t, onChange }: { value: PanelKind; only?: readonly PanelKind[]; t: Copy; onChange: (kind: PanelKind) => void }) {
  const name = useId();
  return <div className="ct-rp-kinds" role="radiogroup" aria-label={t("Art der Auswahl", "How members choose")}>{(only ?? ["button", "menu", "reaction"] as const).map((kind) => {
    const Icon = KIND_ICONS[kind], words = kindWords(kind, t);
    return <label key={kind} data-kind={kind} data-selected={value === kind || undefined}><input type="radio" name={name} checked={value === kind} onChange={() => onChange(kind)} />
      <span className="ct-rp-sketch" aria-hidden="true">{kind === "menu" ? <i><ChevronDown size={14} /></i> : <><i /><i /><i /></>}</span>
      <span><b><Icon size={18} aria-hidden="true" />{words.name}</b><small>{words.text}</small></span></label>;
  })}</div>;
}

/** One row per role. What few servers need is behind "More". */
export function RoleRows({ guildId, draft, limit, roles, problems, calm, disabled, t, onChange }: {
  guildId: string; draft: PanelDraft; limit: number; roles: ReadonlyMap<string, GuildRole>; problems: ReadonlyMap<string, string>; calm: boolean; disabled?: boolean; t: Copy;
  onChange: (roles: PanelRole[], change?: "added" | "removed") => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const id = useId();
  const rows = draft.roles, reaction = draft.kind === "reaction";
  const edit = (roleId: string, patch: Partial<PanelRole>) => onChange(rows.map((row) => row.role_id === roleId ? { ...row, ...patch } : row));
  const move = (index: number, by: number) => { const next = [...rows]; const [row] = next.splice(index, 1); next.splice(index + by, 0, row); onChange(next); };
  const remove = (roleId: string) => {
    const done = () => { setLeaving(null); onChange(rows.filter((row) => row.role_id !== roleId), "removed"); };
    if (calm) return done();
    setLeaving(roleId); window.setTimeout(done, 170);
  };
  const styles: [number, string][] = [[1, t("Blau", "Blue")], [2, t("Grau", "Grey")], [3, t("Grün", "Green")], [4, t("Rot", "Red")]];
  return <div className="ct-rp-rows">
    {rows.length > 0 && <ol>{rows.map((row, index) => {
      const role = roles.get(row.role_id), missing = roles.size > 0 && !role, name = role?.name ?? (missing ? t("Gelöschte Rolle", "Deleted role") : "…");
      const problem = missing ? "role_missing" : problems.get(row.role_id) ?? (role?.botTop && role.position >= role.botTop ? "role_high" : null), more = open === row.role_id;
      return <li key={row.role_id} data-leaving={leaving === row.role_id || undefined} data-open={more || undefined}>
        <div className="ct-rp-row">
          <EmojiOnly value={row.emoji} placeholder={reaction ? "🙂" : "+"} label={t("Emoji", "Emoji")} disabled={disabled} onChange={(emoji) => edit(row.role_id, { emoji: emoji.trim() })} className="ct-rp-emoji" />
          <span className="ct-rp-role"><i style={{ background: role?.colour || "#99aab5" }} aria-hidden="true" /><b>{name}</b></span>
          <button type="button" className="ct-jail-icon" aria-expanded={more} aria-controls={`${id}-${row.role_id}`} onClick={() => setOpen(more ? null : row.role_id)} aria-label={t(`Mehr zu ${name}`, `More about ${name}`)}><ChevronDown size={18} aria-hidden="true" /></button>
          <button type="button" className="ct-jail-icon" disabled={disabled || leaving !== null} onClick={() => remove(row.role_id)} aria-label={t(`${name} entfernen`, `Remove ${name}`)}><X size={18} aria-hidden="true" /></button>
        </div>
        {(problem || isPowerful(role?.permissions)) && <p className="ct-event-problem" role={problem ? "alert" : undefined}>{roleProblem(problem, t) ?? t("Diese Rolle hat Teamrechte. Jeder kann sie sich selbst geben.", "This role has team permissions. Anyone can give it to themselves.")}</p>}
        {more && <div id={`${id}-${row.role_id}`} className="ct-rp-more">
          {!reaction && <label><span>{t("Beschriftung", "Label")}</span><input className="ct-settings-text" value={row.label} maxLength={80} placeholder={role?.name} onChange={(event) => edit(row.role_id, { label: event.target.value })} /></label>}
          {draft.kind !== "button" && <label><span>{t("Beschreibung", "Description")}</span><input className="ct-settings-text" value={row.description} maxLength={100} placeholder={t("Wofür ist die Rolle?", "What is the role for?")} onChange={(event) => edit(row.role_id, { description: event.target.value })} /></label>}
          {draft.kind === "button" && <div><span>{t("Farbe", "Colour")}</span><div className="ct-vanity-segments" role="group" aria-label={t(`Farbe für ${name}`, `Colour for ${name}`)}>{styles.map(([style, label]) => <button key={style} type="button" aria-pressed={row.style === style} onClick={() => edit(row.role_id, { style })}>{label}</button>)}</div></div>}
          {rows.length > 1 && <div className="ct-rp-order"><button type="button" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={17} aria-hidden="true" />{t("Nach oben", "Move up")}</button><button type="button" disabled={index === rows.length - 1} onClick={() => move(index, 1)}><ArrowDown size={17} aria-hidden="true" />{t("Nach unten", "Move down")}</button></div>}
        </div>}
      </li>;
    })}</ol>}
    {rows.length < limit && <RolePicker guildId={guildId} value="" assignable searchable allowClear={false} excludeIds={rows.map((row) => row.role_id)} disabled={disabled} placeholder={rows.length ? t("Weitere Rolle hinzufügen", "Add another role") : t("Rolle hinzufügen", "Add a role")}
      onChange={(roleId) => { if (roleId) onChange([...rows, { role_id: roleId, emoji: reaction ? nextEmoji(rows) : "", label: "", description: "", style: 2 }], "added"); }} />}
  </div>;
}

type Found = Readonly<{ id: string; author: string; text: string; at: number }>;
/** Choose a message that exists: from the list of the channel or with its link. */
export function MessageChoice({ guildId, channel, message, listed, disabled, t, onChange }: {
  guildId: string; channel: string; message: string; /** A former bot has no list. */ listed: boolean; disabled?: boolean; t: Copy; onChange: (target: { channel_id: string; message_id: string }) => void;
}) {
  const [found, setFound] = useState<{ channel: string; messages: readonly Found[] | null; problem: string | null }>({ channel: "", messages: null, problem: null });
  const [link, setLink] = useState("");
  const id = useId(), name = useId();
  useEffect(() => {
    if (!listed || !channel) return;
    let alive = true;
    api.getPanelMessages(guildId, channel).then((data) => { if (alive) setFound({ channel, messages: data.messages || [], problem: null }); })
      .catch((error) => { if (alive) setFound({ channel, messages: [], problem: error?.message || t("Die Nachrichten konnten nicht geladen werden.", "The messages could not be loaded.") }); });
    return () => { alive = false; };
  }, [guildId, channel, listed, t]);
  const target = parseMessageLink(link, guildId), ready = found.channel === channel;
  return <>
    {listed && <div className="ct-vanity-field"><b>{t("Kanal", "Channel")}</b><ChannelPicker guildId={guildId} value={channel} onChange={(next) => { setLink(""); onChange({ channel_id: next || "", message_id: "" }); }} placeholder={t("Kanal wählen", "Choose a channel")} channelTypes={["0", "5"]} disabled={disabled} /></div>}
    {listed && channel && <div className="ct-vanity-field"><b>{t("Nachricht", "Message")}</b>
      {!ready || !found.messages ? <p role="status" className="ct-rp-loading"><Loader2 size={17} className="animate-spin" aria-hidden="true" />{t("Nachrichten werden geladen …", "Loading messages…")}</p>
        : found.problem ? <p className="ct-event-problem" role="alert">{found.problem}</p> : !found.messages.length ? <p>{t("In diesem Kanal steht noch keine Nachricht.", "There is no message in this channel yet.")}</p>
          : <div className="ct-rp-messages" role="radiogroup" aria-label={t("Nachricht wählen", "Choose a message")}>{found.messages.map((entry) => <label key={entry.id} data-selected={message === entry.id || undefined}>
            <input type="radio" name={name} checked={message === entry.id} disabled={disabled} onChange={() => { setLink(""); onChange({ channel_id: channel, message_id: entry.id }); }} />
            <b>{entry.author}</b><time dateTime={new Date(entry.at * 1000).toISOString()}>{moment(entry.at)}</time><span>{entry.text || t("Nachricht ohne Text", "Message without text")}</span></label>)}</div>}</div>}
    <div className="ct-vanity-field"><label htmlFor={id}>{listed ? t("Oder Nachrichtenlink einfügen", "Or paste a message link") : t("Nachrichtenlink", "Message link")}</label>
      <input id={id} className="ct-settings-text" value={link} disabled={disabled} placeholder="https://discord.com/channels/…" autoComplete="off" spellCheck={false}
        onChange={(event) => { setLink(event.target.value); const next = parseMessageLink(event.target.value, guildId); if (next) onChange({ channel_id: next.channel, message_id: next.message }); }} />
      <p>{t("In Discord: Nachricht gedrückt halten oder rechts anklicken, dann „Nachrichtenlink kopieren“.", "In Discord: hold or right-click the message, then “Copy Message Link”.")}</p>
      {link && !target && <p className="ct-event-problem" role="alert">{t("Das ist kein Nachrichtenlink von diesem Server.", "This is not a message link from this server.")}</p>}</div>
  </>;
}

const badLink = (link: string, t: Copy) => link && link !== "{server.icon}" && !/^https?:\/\/[^\s]+\.[^\s]+/.test(link) ? t("Nutze einen vollständigen Link mit https://.", "Use a complete link starting with https://.") : null;

/** Title and text. Empty fields fall back to the text of CloudTIX. */
export function Wording({ draft, state, t, set }: { draft: PanelDraft; state: PanelState; t: Copy; set: Set }) {
  const standard = state.defaults[draft.kind], id = useId();
  const look = (patch: Partial<PanelCard>) => set({ card: { ...draft.card, ...patch } });
  return <>
    <div className="ct-vanity-field"><label htmlFor={id}>{t("Überschrift", "Heading")}</label><input id={id} className="ct-settings-text" value={draft.card.title ?? standard.title} maxLength={256} onChange={(event) => look({ title: event.target.value === standard.title ? null : event.target.value })} /></div>
    <TokenField label={t("Text", "Text")} value={draft.card.message} fallback={standard.message} limit={2000} tokens={state.tokens} names={TOKEN_NAMES(t)} onChange={(message) => look({ message })} t={t} />
  </>;
}

/** Closed by default: a panel works without any of this. */
export function PanelAdvanced({ guildId, draft, state, t, set }: { guildId: string; draft: PanelDraft; state: PanelState; t: Copy; set: Set }) {
  const look = (patch: Partial<PanelCard>) => set({ card: { ...draft.card, ...patch } });
  const most = state.limits[draft.kind];
  return <div className="ct-rp-advanced" data-no-translate><Part title={t("Erweiterte Einstellungen", "Advanced settings")} text={draft.own ? t("Auswahl, Bedingungen und Aussehen", "Selection, conditions and look") : t("Auswahl und Bedingungen", "Selection and conditions")}>
    <h3>{t("Auswahl", "Selection")}</h3>
    <Setting title={t("Mehrere Rollen", "Several roles")} text={t("Aus: Eine neue Rolle ersetzt die bisherige.", "Off: a new role replaces the former one.")}>{(id) => <DashboardToggle checked={draft.mode === "multi"} onChange={(event) => set({ mode: event.target.checked ? "multi" : "single" })} aria-labelledby={id} />}</Setting>
    {draft.mode === "multi" && <div className="ct-event-reveal"><Setting title={t("Höchstens", "At most")} text={t("So viele Rollen aus diesem Panel darf jemand haben.", "How many roles of this panel one member can have.")}>{() => <WebsiteSelect aria-label={t("Höchstens", "At most")} value={draft.max_roles} onChange={(event) => set({ max_roles: Number(event.target.value) })}>
      <option value={0}>{t("Unbegrenzt", "No limit")}</option>{Array.from({ length: most - 1 }, (_, index) => <option key={index} value={index + 2}>{t(`${index + 2} Rollen`, `${index + 2} roles`)}</option>)}</WebsiteSelect>}</Setting></div>}
    <Setting title={t("Rolle wieder abgeben", "Give the role back")} text={draft.kind === "reaction" ? t("Wer die Reaktion entfernt, verliert die Rolle. Aus: Die Rolle bleibt.", "Removing the reaction takes the role away. Off: the role stays.") : t("Ein zweiter Klick oder Abwählen nimmt die Rolle weg. Aus: Die Rolle bleibt.", "A second click or deselecting takes the role away. Off: the role stays.")}>
      {(id) => <DashboardToggle checked={draft.removable} onChange={(event) => set({ removable: event.target.checked })} aria-labelledby={id} />}</Setting>
    <h3>{t("Bedingungen", "Conditions")}</h3>
    <Setting title={t("Voraussetzung", "Required role")} text={t("Eine dieser Rollen genügt.", "One of these roles is enough.")}>{() => <MultiRolePicker guildId={guildId} value={[...draft.required_roles]} maxSelected={10} onChange={(required_roles) => set({ required_roles })} placeholder={t("Keine", "None")} />}</Setting>
    <Setting title={t("Ausschluss", "Excluded role")} text={t("Wer eine dieser Rollen hat, kann hier nichts wählen.", "Anyone with one of these roles cannot choose here.")} problem={draft.required_roles.some((role) => draft.blocked_roles.includes(role)) ? t("Eine Rolle kann nicht zugleich Voraussetzung und Ausschluss sein.", "A role cannot be required and excluded at the same time.") : null}>
      {() => <MultiRolePicker guildId={guildId} value={[...draft.blocked_roles]} maxSelected={10} onChange={(blocked_roles) => set({ blocked_roles })} placeholder={t("Keine", "None")} />}</Setting>
    {draft.own && <>
      <h3>{t("Aussehen", "Look")}</h3>
      <Setting title={t("Als Karte senden", "Send as a card")} text={t("Mit Überschrift, Farbe und Bildern. Aus sendet nur den Text.", "With heading, colour and pictures. Off sends only the text.")}>{(id) => <DashboardToggle checked={draft.card.embed} onChange={(event) => look({ embed: event.target.checked })} aria-labelledby={id} />}</Setting>
      {draft.card.embed && <div className="ct-event-reveal">
        <Setting title={t("Farbe am Rand", "Edge colour")}>{() => <MessageColorPicker value={draft.card.color || "#C7C7CC"} label={t("Farbe am Rand", "Edge colour")} onChange={(color: string) => look({ color })} />}</Setting>
        {([["image", t("Bild", "Picture"), t("Link zu einem Bild, das groß in der Karte steht.", "Link to a picture shown large in the card."), "https://"], ["thumbnail", t("Kleines Bild", "Small picture"), t("Oben rechts. Ein Link oder {server.icon}.", "Top right. A link or {server.icon}."), "{server.icon}"]] as const).map(([key, title, text, placeholder]) =>
          <Setting key={key} title={title} text={text} problem={badLink(draft.card[key], t)}>{(id) => <input className="ct-settings-text" value={draft.card[key]} maxLength={2000} placeholder={placeholder} aria-labelledby={id} onChange={(event) => look({ [key]: event.target.value.trim() })} />}</Setting>)}
        <Setting title={t("Fußzeile", "Footer")}>{(id) => <input className="ct-settings-text" value={draft.card.footer} maxLength={500} aria-labelledby={id} onChange={(event) => look({ footer: event.target.value })} />}</Setting>
      </div>}
      <Setting title={t("Name im Dashboard", "Name in the dashboard")} text={t("Sieht nur dein Team. Leer zeigt die Überschrift.", "Only your team sees it. Empty shows the heading.")}>{(id) => <input className="ct-settings-text" value={draft.name} maxLength={80} aria-labelledby={id} onChange={(event) => set({ name: event.target.value })} />}</Setting>
    </>}
  </Part></div>;
}
