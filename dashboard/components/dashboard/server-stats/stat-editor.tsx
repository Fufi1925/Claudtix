"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, Loader2, Mic, Smile, Sparkles, Sticker, UserCheck, Users, Wifi, type LucideIcon } from "lucide-react";
import { MultiRolePicker } from "@/components/dashboard/pickers";
import { Setting } from "@/components/dashboard/event-message";
import { WebsiteSelect } from "@/components/ui/website-select";
import { api } from "@/lib/api";
import type { Copy } from "@/lib/community-events";
import { channelName, countsMembers, emojiProblem, type ServerStatsState, type Stat, type StatDraft, type StatPeople, type StatSource } from "@/lib/server-stats";
import { ChannelList, Fold } from "./stats-parts";
import { shownName } from "./stats-list";

type Kind = "role" | StatSource;
const KINDS: ReadonlyArray<{ kind: Kind; icon: LucideIcon; emoji: string; de: [string, string, string]; en: [string, string, string] }> = [
  { kind: "role", icon: UserCheck, emoji: "🛡️", de: ["Mitglieder mit Rolle", "Zum Beispiel dein Team", "Team"], en: ["Members with a role", "Your team, for example", "Team"] },
  { kind: "members", icon: Users, emoji: "👥", de: ["Alle Mitglieder", "Menschen, Bots oder beide", "Mitglieder"], en: ["All members", "People, bots or both", "Members"] },
  { kind: "voice", icon: Mic, emoji: "🔊", de: ["Im Sprachkanal", "Wer gerade spricht", "Im Voice"], en: ["In voice", "Who is talking right now", "In voice"] },
  { kind: "joined", icon: Sparkles, emoji: "✨", de: ["Neu dabei", "Beigetreten in 24 Stunden", "Neu heute"], en: ["New members", "Joined in 24 hours", "New today"] },
  { kind: "online", icon: Wifi, emoji: "🟢", de: ["Online", "Mit Premium", "Online"], en: ["Online", "With Premium", "Online"] },
  { kind: "emojis", icon: Smile, emoji: "😀", de: ["Emojis", "Eigene des Servers", "Emojis"], en: ["Emojis", "Custom ones of the server", "Emojis"] },
  { kind: "stickers", icon: Sticker, emoji: "🏷️", de: ["Sticker", "Eigene des Servers", "Sticker"], en: ["Stickers", "Custom ones of the server", "Stickers"] },
];
const EMOJIS = ["👥", "🛡️", "⭐", "🎮", "💎", "🚀", "🏆"];

export type EditorResult = { stat: Stat | null; draft: StatDraft; channelChanged: boolean };

/** One question, one name, done. Everything rarely needed waits in a fold. */
export function StatEditor({ guildId, state, stat, busy, t, onSave, onRemove, onClose }: {
  guildId: string; state: ServerStatsState; /** null creates a new one. */ stat: Stat | null; busy: boolean; t: Copy; onSave: (result: EditorResult) => void; onRemove: (stat: Stat) => void; onClose: () => void;
}) {
  const preset = Boolean(stat && !stat.id), id = useId(), heading = useRef<HTMLHeadingElement>(null);
  const [kind, setKind] = useState<Kind>(stat ? (stat.source === "members" && stat.roles.length ? "role" : stat.source as Kind) : "role");
  const [typed, setTyped] = useState<string | null>(stat?.name ?? null);
  const [emoji, setEmoji] = useState<string | null>(stat?.emoji ?? null);
  const [roles, setRoles] = useState<string[]>([...(stat?.roles ?? [])]);
  const [exclude, setExclude] = useState<string[]>([...(stat?.exclude ?? [])]);
  const [match, setMatch] = useState<"any" | "all">(stat?.match ?? "any");
  const [people, setPeople] = useState<StatPeople>(stat?.people ?? "humans");
  const own = stat?.ownChannel ? stat.channelId : null;
  const [channel, setChannel] = useState<string | null>(own);
  const [value, setValue] = useState<number | null>(stat?.value ?? null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: "nearest" }); }, []);

  const words = KINDS.find((entry) => entry.kind === kind), german = state.language === "de";
  const source: StatSource = kind === "role" ? "members" : kind, counts = countsMembers(source), wanted = counts ? roles : [];
  const suggestion = kind === "role" && roles.length === 1 ? state.roles.get(roles[0]) : undefined;
  const name = typed ?? suggestion?.slice(0, 60) ?? (german ? words?.de[2] : words?.en[2]) ?? "", icon = emoji ?? words?.emoji ?? "";
  const named = !preset || state.premium;

  // The number belongs to the draft, not to what is saved.
  const question = JSON.stringify({ source, roles: wanted, exclude: counts ? exclude : [], match, people: counts ? people : "all" });
  useEffect(() => {
    if (preset) return;
    if (!state.current || (kind === "role" && !JSON.parse(question).roles.length)) { setValue(null); return; }
    let alive = true;
    const timer = window.setTimeout(() => { api.previewServerStat(guildId, JSON.parse(question)).then((answer) => { if (alive) setValue(answer.value); }, () => { if (alive) setValue(null); }); }, 250);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [guildId, kind, preset, question, state.current]);

  const label = channelName(icon, name || "…", value, state, state.settings.number_format);
  const lookProblem = named ? emojiProblem(icon, t) : null;
  const ready = Boolean(name.trim()) && !lookProblem && (kind !== "role" || roles.length > 0) && (named || channel !== own);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready) onSave({ stat, channelChanged: channel !== own, draft: { source, name: name.trim(), emoji: icon.trim(), roles: wanted, exclude: counts ? exclude : [], match, people: counts ? people : "all", channelId: channel } });
  };
  const neighbours = state.stats.filter((row) => row.enabled && row.key !== stat?.key).slice(0, 5).map((row) => ({ key: row.key, label: shownName(row, state) }));
  const channels = own && stat?.channelName ? [{ id: own, name: stat.channelName, category: null }, ...state.voiceChannels] : state.voiceChannels;
  const choice = <Setting title={t("Kanal", "Channel")} text={channel ? t("Niemand kann diesem Kanal dann beitreten. Beim Löschen der Statistik bekommt er Namen und Rechte zurück.", "Nobody can join this channel then. When the statistic is deleted, it gets its name and permissions back.") : t("CloudTIX legt einen gesperrten Sprachkanal an.", "CloudTIX creates a locked voice channel.")}>
    {() => <WebsiteSelect aria-label={t("Kanal", "Channel")} value={channel ?? ""} disabled={busy} onChange={(event) => setChannel(event.target.value || null)}>
      <option value="">{t("Neuer Kanal (empfohlen)", "New channel (recommended)")}</option>
      {channels.map((entry) => <option key={entry.id} value={entry.id} translate="no">{entry.category ? `${entry.name} · ${entry.category}` : entry.name}</option>)}</WebsiteSelect>}</Setting>;
  return <form className="ct-overview-card ct-stats-editor" onSubmit={submit}>
    <header className="ct-event-pane-head"><button type="button" className="ct-jail-icon" onClick={onClose} aria-label={t("Zurück zu deinen Statistiken", "Back to your statistics")}><ArrowLeft size={20} aria-hidden="true" /></button>
      <h2 ref={heading} tabIndex={-1}>{stat ? t("Statistik bearbeiten", "Edit statistic") : t("Eigene Statistik", "Custom statistic")}</h2></header>
    <div className="ct-stats-form">
      {!preset && <fieldset className="ct-hp-choices ct-stats-kinds" disabled={busy}>
        <legend>{t("Was soll gezählt werden?", "What should be counted?")}</legend>
        {KINDS.filter((entry) => state.current || entry.kind === "role").map((entry) => {
          const Icon = entry.icon, copy = t(entry.de[0], entry.en[0]), locked = entry.kind === "online" && !state.premium && stat?.source !== "online";
          return <label key={entry.kind} data-checked={kind === entry.kind || undefined} data-locked={locked || undefined}><input type="radio" name={`${id}-kind`} checked={kind === entry.kind} disabled={locked} onChange={() => setKind(entry.kind)} />
            <Icon size={20} aria-hidden="true" /><span><b>{copy}</b><small>{entry.kind === "online" && state.premium ? t("Wer gerade online ist", "Who is online right now") : t(entry.de[1], entry.en[1])}</small></span></label>;
        })}
      </fieldset>}
      {!preset && counts && <div className="ct-vanity-field"><b>{kind === "role" ? t("Welche Rolle?", "Which role?") : t("Nur mit dieser Rolle (freiwillig)", "Only with this role (optional)")}</b>
        <MultiRolePicker guildId={guildId} value={roles} onChange={(next: string[]) => setRoles(state.current ? next : next.slice(-1))} placeholder={t("Rolle wählen", "Choose a role")} disabled={busy} maxSelected={state.current ? 10 : 2} /></div>}
      {named ? <><div className="ct-stats-name">
        <div className="ct-vanity-field"><label htmlFor={`${id}-emoji`}>Emoji</label><input id={`${id}-emoji`} className="ct-settings-text" value={icon} maxLength={32} disabled={busy} onChange={(event) => setEmoji(event.target.value)} autoComplete="off" /></div>
        <div className="ct-vanity-field"><label htmlFor={`${id}-name`}>{t("Name", "Name")}</label><input id={`${id}-name`} className="ct-settings-text" value={name} maxLength={60} disabled={busy} onChange={(event) => setTyped(event.target.value)} autoComplete="off" /></div>
      </div>
      <div className="ct-stats-emojis" role="group" aria-label={t("Emoji vorschlagen", "Suggested emojis")}>{EMOJIS.map((entry) => <button key={entry} type="button" aria-pressed={icon === entry} disabled={busy} onClick={() => setEmoji(entry)}>{entry}</button>)}
        <button type="button" aria-pressed={icon === ""} disabled={busy} onClick={() => setEmoji("")}>{t("Ohne", "None")}</button></div>
      {lookProblem && <p className="ct-event-problem" role="alert">{lookProblem}</p>}</>
        : <p className="ct-jail-hint">{t("Eigener Name und eigenes Emoji für diese Zahl gehören zu Premium.", "A name and emoji of your own for this number are part of Premium.")}</p>}
      {state.current && (preset && !named ? choice : <Fold title={preset ? t("Platzhalter und Kanal", "Placeholders and channel") : t("Filter, Platzhalter und Kanal", "Filters, placeholders and channel")} text={t("Für alle, die es genauer wollen", "For those who want more control")} open={Boolean(exclude.length || own)}>
        {!preset && counts && <><Setting title={t("Wen zählen?", "Who counts?")}>{() => <WebsiteSelect aria-label={t("Wen zählen?", "Who counts?")} value={people} disabled={busy} onChange={(event) => setPeople(event.target.value as StatPeople)}>
          <option value="humans">{t("Nur Menschen", "People only")}</option><option value="bots">{t("Nur Bots", "Bots only")}</option><option value="all">{t("Menschen und Bots", "People and bots")}</option></WebsiteSelect>}</Setting>
        {roles.length > 1 && <Setting title={t("Mehrere Rollen", "Several roles")}>{() => <WebsiteSelect aria-label={t("Mehrere Rollen", "Several roles")} value={match} disabled={busy} onChange={(event) => setMatch(event.target.value as "any" | "all")}>
          <option value="any">{t("Eine davon genügt", "One of them is enough")}</option><option value="all">{t("Alle zusammen", "All of them")}</option></WebsiteSelect>}</Setting>}
        <Setting title={t("Nicht mitzählen", "Leave out")} text={t("Wer eine dieser Rollen hat, zählt nicht.", "Anyone with one of these roles is not counted.")}>{() => <MultiRolePicker guildId={guildId} value={exclude} onChange={(next: string[]) => setExclude(next.filter((role) => !roles.includes(role)))} placeholder={t("Niemanden", "Nobody")} disabled={busy} maxSelected={10} />}</Setting></>}
        <div className="ct-stats-tokens"><b>{t("Platzhalter im Namen", "Placeholders in the name")}</b><p>{t("Ohne Platzhalter steht die Zahl am Ende.", "Without a placeholder the number comes last.")}</p>
          <div className="ct-event-tokens">{([["{count}", t("Zahl", "Number")], ["{percent}", t("Anteil in %", "Share in %")], ["{total}", t("Alle Mitglieder", "All members")], ["{server}", t("Servername", "Server name")]] as const).map(([token, title]) =>
            <button key={token} type="button" title={token} disabled={busy || name.length + token.length > 59} onClick={() => setTyped(`${name.trimEnd()} ${token}`.trim())}>{title}</button>)}</div></div>
        {choice}
      </Fold>)}
      <div className="ct-vanity-actions"><button type="submit" className="ct-hero-button" disabled={busy || !ready}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{stat ? t("Speichern", "Save") : t("Statistik erstellen", "Create statistic")}</button>
        <button type="button" className="ct-hero-button is-quiet" onClick={onClose} disabled={busy}>{t("Abbrechen", "Cancel")}</button>
        {stat?.id && <button type="button" className="ct-stats-skip" onClick={() => onRemove(stat)} disabled={busy}>{t("Statistik löschen", "Delete statistic")}</button>}</div>
    </div>
    <aside><ChannelList title={state.categoryName} rows={[...neighbours, { key: "draft", label, active: true }]} t={t} /></aside>
  </form>;
}
