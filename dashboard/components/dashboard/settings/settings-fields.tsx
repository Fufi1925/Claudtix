"use client";

import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { Plus, RotateCcw, X } from "lucide-react";
import { MessageColorPicker } from "@/components/dashboard/design-color-picker";
import { Setting } from "@/components/dashboard/event-message";
import { ChannelPicker, RolePicker } from "@/components/dashboard/pickers";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import type { Copy } from "@/lib/community-events";
import { commandList, LIMITS, settingProblem, WARN_ACTIONS, type Behaviour, type BehaviourState, type SettingKey, type WarnAction } from "@/lib/guild-behaviour";

export type FieldProps = Readonly<{ guildId: string; state: BehaviourState; value: Behaviour; busy: boolean; t: Copy; set: (patch: Partial<Behaviour>) => void }>;

export const settingName = (key: SettingKey, t: Copy): string => ({
  prefix: t("Präfix", "Prefix"),
  mention_prefix_response: t("Auf Erwähnung antworten", "Reply to mentions"),
  delete_command_messages: t("Befehle aufräumen", "Tidy up commands"),
  delete_command_delay: t("Wartezeit vor dem Löschen", "Wait before deleting"),
  command_cooldown: t("Pause zwischen Befehlen", "Pause between commands"),
  disabled_commands: t("Ausgeschaltete Befehle", "Disabled commands"),
  dm_mod_actions: t("Betroffene informieren", "Inform the member"),
  require_reason_moderation: t("Grund verlangen", "Require a reason"),
  protect_admin_roles: t("Administratoren schützen", "Protect administrators"),
  mod_log_channel: t("Moderationsprotokoll", "Moderation log"),
  warn_threshold: t("Grenze für Verwarnungen", "Warning limit"),
  warn_action: t("Folge", "Consequence"),
  warn_mute_minutes: t("Dauer des Timeouts", "Timeout length"),
  embed_color: t("Farbe der Nachrichten", "Message colour"),
  compact_embeds: t("Kurze Nachrichten", "Short messages"),
  show_command_footer: t("„Angefragt von“ zeigen", "Show “Requested by”"),
  same_voice_only: t("Nur im selben Sprachkanal", "Same voice channel only"),
  dj_role: t("DJ-Rolle", "DJ role"),
  queue_limit: t("Länge der Warteschlange", "Queue length"),
})[key];

const settingText = (key: SettingKey, value: Behaviour, t: Copy): string => ({
  prefix: t(`Steht vor jedem Textbefehl, zum Beispiel ${value.prefix || ">"}help.`, `Goes before every text command, for example ${value.prefix || ">"}help.`),
  mention_prefix_response: t("Wer CloudTIX erwähnt, erfährt das Präfix.", "Whoever mentions CloudTIX learns the prefix."),
  delete_command_messages: t("Die Nachricht mit dem Befehl verschwindet nach der Antwort.", "The message with the command disappears after the answer."),
  delete_command_delay: t("Sekunden. 0 löscht sofort. Gilt nur, wenn Befehle aufgeräumt werden.", "Seconds. 0 deletes at once. Only applies when commands are tidied up."),
  command_cooldown: t("Sekunden je Mitglied, 0 schaltet sie aus. Wer Nachrichten verwalten darf, ist ausgenommen.", "Seconds per member, 0 turns it off. Members who can manage messages are exempt."),
  disabled_commands: t("Niemand kann sie auf diesem Server verwenden. Eine Gruppe schließt ihre Unterbefehle ein.", "Nobody can use them on this server. A group includes its subcommands."),
  dm_mod_actions: t("Bei Verwarnung, Timeout, Kick und Bann schickt CloudTIX eine Direktnachricht mit dem Grund.", "CloudTIX sends a direct message with the reason after a warning, timeout, kick or ban."),
  require_reason_moderation: t("Ohne Grund führt CloudTIX ban, kick, mute und warn nicht aus.", "CloudTIX does not run ban, kick, mute or warn without a reason."),
  protect_admin_roles: t("Nur der Inhaber kann Administratoren über CloudTIX bestrafen.", "Only the owner can punish administrators through CloudTIX."),
  mod_log_channel: t("Hier steht jede Strafe mit Grund und Moderator.", "Every punishment appears here with reason and moderator."),
  warn_threshold: t("So viele aktive Verwarnungen lösen die Folge aus. 0 schaltet sie aus.", "This many active warnings trigger the consequence. 0 turns it off."),
  warn_action: t("Was danach automatisch passiert.", "What happens automatically then."),
  warn_mute_minutes: t("Minuten, höchstens 28 Tage.", "Minutes, 28 days at most."),
  embed_color: t("Für alle Nachrichten, die CloudTIX selbst gestaltet. Ohne Farbe gilt das CloudTIX-Grau.", "For all messages CloudTIX designs itself. Without a colour it is the CloudTIX grey."),
  compact_embeds: t("Ohne kleine Bilder und ohne Fußzeile.", "Without small pictures and without a footer."),
  show_command_footer: value.compact_embeds ? t("Kurze Nachrichten haben keine Fußzeile.", "Short messages have no footer.") : t("Unter der Antwort steht, wer den Befehl benutzt hat.", "The answer says who used the command."),
  same_voice_only: t("Sonst steuert jeder die Musik, egal wo er ist.", "Otherwise anyone controls the music from anywhere."),
  dj_role: t("Nur diese Rolle steuert die Musik. Ohne Auswahl darf es jeder.", "Only this role controls the music. Without a choice everyone may."),
  queue_limit: t("Höchstens so viele Titel. 0 verwendet die Grenze von CloudTIX.", "This many tracks at most. 0 uses the limit of CloudTIX."),
})[key];

function Number({ id, name, value, unit, busy, onChange }: { id: string; name: keyof typeof LIMITS; value: number; unit: string; busy: boolean; onChange: (value: number) => void }) {
  const [low, high] = LIMITS[name];
  const shown = globalThis.Number.isFinite(value) ? String(value) : "";
  return <label className="ct-prefs-number"><input type="number" inputMode="numeric" min={low} max={high} step={1} value={shown} disabled={busy} aria-labelledby={id} className="ct-settings-short"
    onChange={(event) => onChange(event.target.value === "" ? NaN : globalThis.Number(event.target.value))} /><span aria-hidden="true">{unit}</span></label>;
}

/** Commands as small tags. Typing suggests real names, so nobody disables a typo. */
function Commands({ id, value, commands, busy, t, onChange }: { id: string; value: string; commands: readonly string[]; busy: boolean; t: Copy; onChange: (value: string) => void }) {
  const [typed, setTyped] = useState("");
  const listId = useId(), names = commandList(value);
  const add = () => { const next = commandList(typed); if (next.length) onChange([...new Set([...names, ...next])].join(", ")); setTyped(""); };
  const keys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") { event.preventDefault(); add(); }
    else if (event.key === "Backspace" && !typed && names.length) onChange(names.slice(0, -1).join(", "));
  };
  return <div className="ct-prefs-tags">
    {names.length > 0 && <ul>{names.map((name) => <li key={name}><span translate="no">{name}</span><button type="button" disabled={busy} aria-label={t(`${name} wieder erlauben`, `Allow ${name} again`)} onClick={() => onChange(names.filter((entry) => entry !== name).join(", "))}><X size={16} aria-hidden="true" /></button></li>)}</ul>}
    <div><input value={typed} list={listId} disabled={busy} aria-labelledby={id} placeholder={t("Befehl eingeben", "Type a command")} className="ct-settings-text" autoComplete="off" autoCapitalize="none" spellCheck={false} onChange={(event) => setTyped(event.target.value)} onKeyDown={keys} onBlur={add} />
      <button type="button" className="ct-jail-icon" disabled={busy || !typed.trim()} aria-label={t("Befehl hinzufügen", "Add command")} onClick={add}><Plus size={20} aria-hidden="true" /></button></div>
    <datalist id={listId}>{commands.filter((name) => !names.includes(name)).map((name) => <option key={name} value={name} />)}</datalist>
  </div>;
}

/** Without a label of their own, so the row names them. */
const PICKERS: ReadonlySet<SettingKey> = new Set(["mod_log_channel", "dj_role", "warn_action", "embed_color"]);

/** One setting: what it does on the left, the control on the right, its own way back to the default. */
export function SettingField({ name, guildId, state, value, busy, t, set }: FieldProps & { name: SettingKey }) {
  const wrong = settingProblem(name, value, state.commands, state.settings, t);
  const broken = state.problems.find((problem) => problem.key === name && state.settings[name] === value[name]);
  const title = settingName(name, t), changed = value[name] !== state.defaults[name];
  const control = (id: string): ReactNode => {
    switch (name) {
      case "prefix": return <input value={value.prefix} maxLength={10} disabled={busy} aria-labelledby={id} className="ct-settings-short" autoComplete="off" autoCapitalize="none" spellCheck={false} translate="no" onChange={(event) => set({ prefix: event.target.value })} />;
      case "delete_command_delay": case "command_cooldown": return <Number id={id} name={name} value={value[name]} unit="s" busy={busy} onChange={(next) => set({ [name]: next })} />;
      case "warn_mute_minutes": return <Number id={id} name={name} value={value[name]} unit="min" busy={busy} onChange={(next) => set({ [name]: next })} />;
      case "warn_threshold": case "queue_limit": return <Number id={id} name={name} value={value[name]} unit="" busy={busy} onChange={(next) => set({ [name]: next })} />;
      case "disabled_commands": return <Commands id={id} value={value.disabled_commands} commands={state.commands} busy={busy} t={t} onChange={(next) => set({ disabled_commands: next })} />;
      case "mod_log_channel": return <ChannelPicker guildId={guildId} value={value.mod_log_channel} onChange={(next) => set({ mod_log_channel: next || "" })} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5", "text", "news"]} searchable disabled={busy} />;
      case "dj_role": return <RolePicker guildId={guildId} value={value.dj_role} onChange={(next) => set({ dj_role: next || "" })} placeholder={t("Alle dürfen steuern", "Everyone may control")} searchable disabled={busy} />;
      case "warn_action": return <WebsiteSelect aria-label={title} value={value.warn_action} disabled={busy} onChange={(event) => set({ warn_action: event.target.value as WarnAction })}>
        {WARN_ACTIONS.map((action) => <option key={action} value={action}>{{ none: t("Nichts", "Nothing"), mute: "Timeout", kick: t("Vom Server entfernen", "Kick"), ban: t("Bannen", "Ban") }[action]}</option>)}</WebsiteSelect>;
      case "embed_color": return <MessageColorPicker label={title} format="bare" value={value.embed_color || "none"} disabled={busy} onChange={(next) => set({ embed_color: next === "none" ? "" : next.toUpperCase() })} />;
      default: return <DashboardToggle checked={value[name] as boolean} disabled={busy || name === "show_command_footer" && value.compact_embeds} onChange={(event) => set({ [name]: event.target.checked })} aria-labelledby={id} />;
    }
  };
  return <div className="ct-prefs-field" data-setting={name} data-changed={changed || undefined}>
    <Setting title={title} text={settingText(name, value, t)} problem={wrong ?? (broken ? t(broken.text[0], broken.text[1]) : null)}>{PICKERS.has(name) ? () => control("") : control}</Setting>
    <button type="button" className="ct-prefs-back" disabled={busy || !changed} tabIndex={changed ? 0 : -1} aria-hidden={!changed} title={t("Auf Standard", "Use the default")} aria-label={t(`${title} auf Standard`, `Use the default for ${title}`)} onClick={() => set({ [name]: state.defaults[name] })}><RotateCcw size={17} aria-hidden="true" /></button>
  </div>;
}
