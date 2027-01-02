"use client";

import { useId, useState } from "react";
import { AtSign, CaseUpper, ChevronDown, Copy as CopyIcon, Link2, MessageSquareX, MessagesSquare, Plus, Smile, Trash2, UserPlus, type LucideIcon } from "lucide-react";
import { Setting } from "@/components/dashboard/event-message";
import { Stepper, TagField } from "@/components/dashboard/protection-parts";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import type { Copy } from "@/lib/community-events";
import { MOD_ACTIONS, domainOf, duration, modActionWords, type ModAction, type ModRule, type ModSettings, type ModState, type WordRule } from "@/lib/protection";

export const RULE_ICONS: Record<string, LucideIcon> = { spam: MessagesSquare, duplicates: CopyIcon, invites: UserPlus, mentions: AtSign, links: Link2, emoji: Smile, caps: CaseUpper };
const MINUTES = [1, 5, 10, 30, 60, 360, 1440, 10080, 40320];

/** Action and, for a timeout, how long. The same two controls for every rule. */
export function Consequence({ value, name, disabled, onChange, t }: { value: { punishment: ModAction; duration: number }; name: string; disabled?: boolean; onChange: (patch: { punishment?: ModAction; duration?: number }) => void; t: Copy }) {
  return <>
    <Setting title={t("Maßnahme", "Action")} text={modActionWords(value.punishment, t).text}>{() => <WebsiteSelect aria-label={t(`${name}: Maßnahme`, `${name}: action`)} value={value.punishment} disabled={disabled} onChange={(event) => onChange({ punishment: event.target.value as ModAction })}>
      {MOD_ACTIONS.map((action) => <option key={action} value={action}>{modActionWords(action, t).name}</option>)}</WebsiteSelect>}</Setting>
    {value.punishment === "mute" && <div className="ct-event-reveal"><Setting title={t("Dauer", "Length")} text={t("Danach kann die Person wieder schreiben.", "After that, the person can write again.")}>{() => <WebsiteSelect aria-label={t(`${name}: Dauer`, `${name}: length`)} value={value.duration} disabled={disabled} onChange={(event) => onChange({ duration: Number(event.target.value) })}>
      {[...new Set([...MINUTES, value.duration])].sort((a, b) => a - b).map((minutes) => <option key={minutes} value={minutes}>{duration(minutes * 60, t)}</option>)}</WebsiteSelect>}</Setting></div>}
  </>;
}

/** Every rule on one line: what it does, what follows, its switch. One tap opens the details. */
export function AutomodRules({ state, value, en, set, t }: { state: ModState; value: ModSettings; en: boolean; set: (patch: Partial<ModSettings>) => void; t: Copy }) {
  const [open, setOpen] = useState<string | null>(null);
  const word = en ? 1 : 0;
  const change = (key: string, patch: Partial<ModRule>) => set({ rules: { ...value.rules, [key]: { ...value.rules[key], ...patch } } });
  return <section className="ct-overview-card ct-mod-rules" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Regeln", "Rules")}</h2><p>{t("Treffen mehrere zu, entscheidet die strengste. Es folgt immer nur eine Maßnahme.", "If several match, the strictest one decides. There is always only one action.")}</p></div></div>
    <ul>{state.rules.map((info) => {
      const rule = value.rules[info.key], Icon = RULE_ICONS[info.key] ?? MessageSquareX, shown = open === info.key, id = `automod-rule-${info.key}`, hits = state.stats.perRule[info.key] ?? 0, name = info.name[word];
      const follows = rule.punishment === "mute" ? `${modActionWords("mute", t).name}, ${duration(rule.duration * 60, t)}` : modActionWords(rule.punishment, t).name;
      return <li key={info.key} data-off={!rule.enabled || undefined} data-open={shown || undefined}>
        <div className="ct-guard-row">
          <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setOpen(shown ? null : info.key)}><Icon size={22} aria-hidden="true" />
            <span><b id={`${id}-name`}>{name}</b><small>{rule.enabled ? follows : info.text[word]}</small></span>
            {hits > 0 && <em>{t(`${hits}× in ${state.eventDays} Tagen`, `${hits}× in ${state.eventDays} days`)}</em>}<ChevronDown size={18} aria-hidden="true" /></button>
          <DashboardToggle checked={rule.enabled} onChange={(event) => change(info.key, { enabled: event.target.checked })} aria-labelledby={`${id}-name`} />
        </div>
        <div id={id} className="ct-guard-fold" {...(shown ? {} : { inert: true })}><div className="ct-guard-form">
          <p>{info.text[word]}</p>
          <div className="ct-guard-limit">
            <Stepper label={name} value={rule.threshold} min={info.min} max={info.max} unit={info.unit[word]} disabled={!rule.enabled} onChange={(threshold) => change(info.key, { threshold })} t={t} />
            {info.hasWindow && <><span>{t("innerhalb von", "within")}</span><Stepper label={t(`${name}: Zeitraum`, `${name}: period`)} value={rule.window} min={2} max={120} unit={t("Sekunden", "seconds")} disabled={!rule.enabled} onChange={(window) => change(info.key, { window })} t={t} /></>}
          </div>
          <Consequence value={rule} name={name} disabled={!rule.enabled} onChange={(patch) => change(info.key, patch)} t={t} />
          {info.key === "links" && <TagField label={t("Zusätzlich erlaubte Websites", "Additional allowed websites")} values={value.allowed_domains} placeholder="example.com" limit={state.limits.domains} clean={domainOf}
            problem={t("Gib eine Adresse wie example.com ein.", "Enter an address such as example.com.")} onChange={(allowed_domains) => set({ allowed_domains })} t={t} />}
        </div></div>
      </li>;
    })}</ul>
  </section>;
}

/** Own word rules. A new one starts open, an empty one is not saved. */
export function WordRules({ state, value, set, t }: { state: ModState; value: ModSettings; set: (patch: Partial<ModSettings>) => void; t: Copy }) {
  const [open, setOpen] = useState<number | null>(null);
  const base = useId();
  const words = value.words, full = words.length >= state.limits.wordRules;
  const change = (index: number, patch: Partial<WordRule>) => set({ words: words.map((rule, at) => at === index ? { ...rule, ...patch } : rule) });
  return <section className="ct-overview-card ct-mod-rules" data-no-translate>
    <div className="ct-card-heading"><div><h2>{t("Eigene Wortregeln", "Own word rules")}</h2><p>{t("Wörter oder Sätze, die auf deinem Server nicht vorkommen sollen.", "Words or phrases that should not appear on your server.")}</p></div>
      <button type="button" className="ct-hp-text-button" disabled={full} onClick={() => { set({ words: [...words, { name: t("Neue Regel", "New rule"), words: [], whole: true, enabled: true, punishment: "delete", duration: 10 }] }); setOpen(words.length); }}><Plus size={18} aria-hidden="true" />{t("Regel anlegen", "Add a rule")}</button></div>
    {words.length ? <ul>{words.map((rule, index) => {
      const shown = open === index, id = `${base}-${index}`, hits = rule.id ? state.stats.perRule[rule.id] ?? 0 : 0;
      return <li key={rule.id ?? `new-${index}`} data-off={!rule.enabled || undefined} data-open={shown || undefined}>
        <div className="ct-guard-row">
          <button type="button" aria-expanded={shown} aria-controls={id} onClick={() => setOpen(shown ? null : index)}><MessageSquareX size={22} aria-hidden="true" />
            <span><b id={`${id}-name`}>{rule.name || t("Ohne Namen", "Unnamed")}</b><small>{rule.words.length ? `${rule.words.length === 1 ? t("1 Wort", "1 word") : t(`${rule.words.length} Wörter`, `${rule.words.length} words`)} · ${modActionWords(rule.punishment, t).name}` : t("Noch keine Wörter", "No words yet")}</small></span>
            {hits > 0 && <em>{t(`${hits}× in ${state.eventDays} Tagen`, `${hits}× in ${state.eventDays} days`)}</em>}<ChevronDown size={18} aria-hidden="true" /></button>
          <DashboardToggle checked={rule.enabled} onChange={(event) => change(index, { enabled: event.target.checked })} aria-labelledby={`${id}-name`} />
        </div>
        <div id={id} className="ct-guard-fold" {...(shown ? {} : { inert: true })}><div className="ct-guard-form">
          <Setting title={t("Name", "Name")} text={t("Steht im Protokoll und im Hinweis an die Person.", "Shown in the log and in the note to the person.")}>{(label) => <input className="ct-settings-text" value={rule.name} maxLength={40} aria-labelledby={label} onChange={(event) => change(index, { name: event.target.value })} />}</Setting>
          <TagField label={t("Wörter oder Sätze", "Words or phrases")} values={rule.words} placeholder={t("Mit Enter oder Komma trennen", "Separate with Enter or a comma")} limit={state.limits.words}
            clean={(raw) => { const word = raw.split(/\s+/).join(" ").toLocaleLowerCase(); return word.length >= 2 && word.length <= state.limits.word ? word : null; }}
            problem={t(`Ein Eintrag braucht 2 bis ${state.limits.word} Zeichen.`, `An entry needs 2 to ${state.limits.word} characters.`)} onChange={(next) => change(index, { words: next })} t={t} />
          <Setting title={t("Nur ganze Wörter", "Whole words only")} text={t("Aus findet das Wort auch in anderen Wörtern, zum Beispiel „bad“ in „Badewanne“.", "Off also finds the word inside others, for example “cat” in “category”.")}>{(label) => <DashboardToggle checked={rule.whole} onChange={(event) => change(index, { whole: event.target.checked })} aria-labelledby={label} />}</Setting>
          <Consequence value={rule} name={rule.name} disabled={!rule.enabled} onChange={(patch) => change(index, patch)} t={t} />
          <button type="button" className="ct-hp-text-button ct-guard-delete" onClick={() => { set({ words: words.filter((_, at) => at !== index) }); setOpen(null); }}><Trash2 size={17} aria-hidden="true" />{t("Regel löschen", "Delete the rule")}</button>
        </div></div>
      </li>;
    })}</ul> : <p className="ct-jail-hint">{t("Noch keine. Gut für Beleidigungen, Werbung oder Themen, die nicht passen.", "None yet. Good for insults, advertising or topics that do not fit.")}</p>}
  </section>;
}
