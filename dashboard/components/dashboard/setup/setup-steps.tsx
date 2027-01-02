"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Bell, CircleAlert, Languages, Loader2, MessageSquareHeart, ShieldCheck, TicketCheck, UserRoundPlus, type LucideIcon } from "lucide-react";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { validPrefix, STEP_MODULE, type Copy, type GuildSetup, type ModuleState, type OptionalStep, type SetupLanguage, type SetupStep } from "@/lib/guild-setup";
import type { DiscordRole } from "@/types/api";
import { FlagMark } from "./flag";

export const STEP_ICONS: Record<SetupStep, LucideIcon> = { language: Languages, welcome: MessageSquareHeart, roles: UserRoundPlus, protection: ShieldCheck, logs: Bell, tickets: TicketCheck };
const TEXT_CHANNELS = ["0", "5"];
const RULES = ["spam", "invites", "mentions"] as const;
type Rule = (typeof RULES)[number];

export type SetupDraft = {
  language: SetupLanguage; prefix: string;
  welcome: string | null; role: string | null; rules: Record<Rule, boolean>; logs: string | null; tickets: string | null; team: string | null;
};
export const newDraft = (setup: GuildSetup): SetupDraft => ({
  language: setup.language, prefix: setup.prefix, welcome: null, role: null, rules: { spam: true, invites: true, mentions: true }, logs: null, tickets: null, team: null,
});

export const stepName = (step: SetupStep, t: Copy) => ({
  language: t("Sprache", "Language"), welcome: t("Begrüßung", "Welcome"), roles: t("Startrolle", "Starter role"),
  protection: t("Schutz", "Protection"), logs: t("Protokoll", "Log"), tickets: t("Tickets", "Tickets"),
})[step];

/** Title, one sentence, and what Cloudy adds. He never repeats the page. */
export const stepWords = (step: SetupStep, t: Copy): { title: string; text: string; cloudy: string } => ({
  language: { title: t("Welche Sprache spricht dein Server?", "Which language does your server speak?"), text: t("Gilt für das Dashboard und alles, was CloudTIX selbst schreibt.", "Applies to the dashboard and everything CloudTIX writes itself."), cloudy: t("Deine eigenen Texte lasse ich, wie sie sind.", "I leave your own texts as they are.") },
  welcome: { title: t("Wo sollen neue Mitglieder begrüßt werden?", "Where should new members be welcomed?"), text: t("CloudTIX sendet dort eine fertige Nachricht, sobald jemand beitritt.", "CloudTIX sends a ready-made message there as soon as somebody joins."), cloudy: t("Ich sage gern als Erster Hallo.", "I love to say hello first.") },
  roles: { title: t("Welche Rolle bekommen neue Mitglieder?", "Which role do new members get?"), text: t("CloudTIX vergibt sie direkt beim Beitritt.", "CloudTIX assigns it as soon as they join."), cloudy: t("Nimm eine Rolle ohne besondere Rechte.", "Pick a role without special permissions.") },
  protection: { title: t("Wovor soll CloudTIX schützen?", "What should CloudTIX protect you from?"), text: t("Solche Nachrichten werden gelöscht und das Mitglied für einige Minuten stummgeschaltet.", "Such messages are deleted and the member is muted for a few minutes."), cloudy: t("Mit allen dreien startest du gut.", "All three are a good start.") },
  logs: { title: t("Wo soll das Protokoll stehen?", "Where should the log go?"), text: t("Hier siehst du, wer beitritt, was gelöscht wird und wer moderiert.", "It shows who joins, what gets deleted and who moderates."), cloudy: t("Am besten ein Kanal nur für dein Team.", "A channel only your team can see is best.") },
  tickets: { title: t("Wo können Mitglieder Hilfe anfragen?", "Where can members ask for help?"), text: t("Ein Klick auf den Button öffnet ein privates Gespräch mit deinem Team.", "One click on the button opens a private chat with your team."), cloudy: t("Den Button sende ich gleich los.", "I will send the button right away.") },
})[step];

export const stepButton = (step: SetupStep, t: Copy) => step === "tickets" ? t("Ticket-Button senden", "Send ticket button") : t("Speichern und weiter", "Save and continue");

export const stepReady = (step: SetupStep, draft: SetupDraft) => ({
  language: validPrefix(draft.prefix), welcome: Boolean(draft.welcome), roles: Boolean(draft.role), protection: RULES.some((rule) => draft.rules[rule]),
  logs: Boolean(draft.logs), tickets: Boolean(draft.tickets && draft.team),
})[step];

/** Writes one step through the same endpoints as its own page. */
export async function saveStep(step: OptionalStep, guildId: string, draft: SetupDraft, module: ModuleState | undefined, t: Copy) {
  if (step === "welcome") await api.updateWelcome(guildId, { channel_id: draft.welcome });
  if (step === "roles") await api.updateAutoRole(guildId, { humans: [draft.role!] });
  if (step === "protection") await api.updateAutomod(guildId, { enabled: true, rules: Object.fromEntries(RULES.map((rule) => [rule, { enabled: draft.rules[rule] }])) });
  if (step === "logs") await api.setAllLogging(guildId, draft.logs!);
  if (step === "tickets") await sendTicketButton(guildId, draft.tickets!, draft.team!, t);
  if (module?.enabled === false) await api.setGuildModuleState(guildId, STEP_MODULE[step].page, true);
}

/** Continues an unfinished panel, so a second try never leaves two behind. */
async function sendTicketButton(guildId: string, channel: string, team: string, t: Copy) {
  const { panels = [] } = await api.getTicketPanels(guildId);
  if (panels.some((panel: any) => panel.message_id || panel.posted)) return;
  const unfinished = panels[0];
  const id: number = unfinished?.panel_id ?? (await api.createTicketPanel(guildId, "Support", channel)).panel_id;
  if (unfinished && String(unfinished.channel_id ?? "") !== channel) await api.updateTicketPanel(guildId, id, { channel_id: channel });
  if (!unfinished?.categories?.length) await api.saveTicketCategory(guildId, id, { name: t("Hilfe", "Help"), staff_roles: [team] });
  await api.postTicketPanel(guildId, id);
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <div className="ct-su-field"><b>{label}</b>{children}{hint && <small>{hint}</small>}</div>;
}

export function LanguageChoice({ value, onChange, disabled, t }: { value: SetupLanguage; onChange: (value: SetupLanguage) => void; disabled?: boolean; t: Copy }) {
  const name = useId();
  return <fieldset className="ct-su-language" disabled={disabled} data-choice={value}>
    <legend className="sr-only">{t("Serversprache", "Server language")}</legend>
    {(["de", "en"] as const).map((code) => <label key={code} data-checked={value === code || undefined}>
      <input type="radio" name={name} value={code} checked={value === code} onChange={() => onChange(code)} />
      <FlagMark language={code} /><span lang={code}>{code === "de" ? "Deutsch" : "English"}</span></label>)}
  </fieldset>;
}

export function PrefixField({ value, onChange, disabled, t }: { value: string; onChange: (value: string) => void; disabled?: boolean; t: Copy }) {
  const id = useId(), wrong = !validPrefix(value);
  return <div className="ct-su-field">
    <label htmlFor={id}>{t("Befehlspräfix", "Command prefix")}</label>
    <input id={id} value={value} maxLength={10} disabled={disabled} spellCheck={false} autoCapitalize="off" autoComplete="off" aria-invalid={wrong || undefined} aria-describedby={`${id}-hint`} onChange={(event) => onChange(event.target.value)} />
    <small id={`${id}-hint`} data-wrong={wrong || undefined}>{wrong ? t("1 bis 10 Zeichen ohne Leerzeichen.", "1 to 10 characters without spaces.") : <>{t("Steht vor geschriebenen Befehlen:", "Goes before typed commands:")} <code>{value}help</code></>}</small>
  </div>;
}

/** Only roles CloudTIX can really assign. The reason for missing ones is the most common question. */
function StarterRole({ guildId, value, onChange, disabled, t }: { guildId: string; value: string | null; onChange: (id: string | null) => void; disabled: boolean; t: Copy }) {
  const [roles, setRoles] = useState<DiscordRole[] | null | "failed">(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setRoles(null);
    api.getRoles(guildId, controller.signal).then((list) => setRoles(list)).catch(() => { if (!controller.signal.aborted) setRoles("failed"); });
    return () => controller.abort();
  }, [guildId, attempt]);
  const label = t("Rolle", "Role");
  if (roles === "failed") return <Field label={label}><p className="ct-su-retry">{t("Die Rollen konnten nicht geladen werden.", "The roles could not be loaded.")} <button type="button" onClick={() => setAttempt((old) => old + 1)}>{t("Erneut laden", "Load again")}</button></p></Field>;
  const usable = (roles ?? []).filter((role) => !role.managed && role.name !== "@everyone");
  const reachable = usable.filter((role) => !role.bot_top_position || role.position < role.bot_top_position);
  return <Field label={label} hint={roles && reachable.length < usable.length
    ? t("Fehlt eine Rolle? Zieh in Discord unter Servereinstellungen → Rollen die Rolle CloudTIX darüber.", "Is a role missing? In Discord, open Server Settings → Roles and drag the CloudTIX role above it.")
    : roles && !usable.length ? t("Lege in Discord zuerst eine Rolle an.", "Create a role in Discord first.") : undefined}>
    <RolePicker guildId={guildId} value={value} onChange={onChange} options={reachable} excludeManaged searchable disabled={disabled || !roles}
      placeholder={roles ? t("Rolle wählen", "Choose a role") : t("Rollen werden geladen …", "Loading roles…")} /></Field>;
}

/** The controls of one step. Everything unusual stays on the module's own page. */
export function StepFields({ step, guildId, draft, change, disabled, canEdit, t }: {
  step: SetupStep; guildId: string; draft: SetupDraft; change: (patch: Partial<SetupDraft>) => void; disabled: boolean; canEdit: boolean; t: Copy;
}) {
  const missing = t("Neue Kanäle aus Discord erscheinen hier sofort.", "New channels from Discord show up here right away.");
  const channel = (label: string, key: "welcome" | "logs" | "tickets", hint = missing) => <Field label={label} hint={hint}>
    <ChannelPicker guildId={guildId} value={draft[key]} onChange={(id) => change({ [key]: id })} channelTypes={TEXT_CHANNELS} searchable disabled={disabled} placeholder={t("Kanal wählen", "Choose a channel")} /></Field>;
  if (step === "language") return <>
    <LanguageChoice value={draft.language} onChange={(language) => change({ language })} disabled={disabled || !canEdit} t={t} />
    <details className="ct-su-more"><summary>{t("Erweiterte Einstellungen", "Advanced settings")}</summary><PrefixField value={draft.prefix} onChange={(prefix) => change({ prefix })} disabled={disabled || !canEdit} t={t} /></details>
  </>;
  if (step === "welcome") return channel(t("Kanal für die Begrüßung", "Welcome channel"), "welcome");
  if (step === "roles") return <StarterRole guildId={guildId} value={draft.role} onChange={(role) => change({ role })} disabled={disabled} t={t} />;
  if (step === "logs") return channel(t("Kanal für das Protokoll", "Log channel"), "logs", t("Auch der Text gelöschter Nachrichten steht dort.", "It also contains the text of deleted messages."));
  if (step === "tickets") return <>
    {channel(t("Kanal für den Button", "Channel for the button"), "tickets")}
    <Field label={t("Wer beantwortet Tickets?", "Who answers tickets?")}>
      <RolePicker guildId={guildId} value={draft.team} onChange={(team) => change({ team })} excludeManaged searchable disabled={disabled} placeholder={t("Team-Rolle wählen", "Choose a team role")} /></Field>
  </>;
  const names: Record<Rule, [string, string]> = {
    spam: [t("Spam", "Spam"), t("Viele Nachrichten in wenigen Sekunden", "Many messages within seconds")],
    invites: [t("Fremde Einladungen", "Outside invites"), t("Links zu anderen Discord-Servern", "Links to other Discord servers")],
    mentions: [t("Massen-Erwähnungen", "Mass mentions"), t("Viele Mitglieder in einer Nachricht", "Many members in one message")],
  };
  return <ul className="ct-su-rules">{RULES.map((rule) => <li key={rule}><label>
    <span><b>{names[rule][0]}</b><small>{names[rule][1]}</small></span>
    <DashboardToggle checked={draft.rules[rule]} disabled={disabled} onChange={(event) => change({ rules: { ...draft.rules, [rule]: event.target.checked } })} aria-label={names[rule][0]} /></label></li>)}</ul>;
}

export function Problem({ children }: { children: string | null }) {
  return <div role="alert">{children && <p className="ct-su-problem" key={children}><CircleAlert size={18} aria-hidden="true" /><span>{children}</span></p>}</div>;
}
export const Busy = () => <Loader2 size={18} className="ct-su-spin" aria-hidden="true" />;
