"use client";

import { useState } from "react";
import { ArrowLeft, Check, Clock3, Loader2, MessageSquareX, ScrollText, Trash2, TriangleAlert } from "lucide-react";
import { Setting } from "@/components/dashboard/event-message";
import { ChannelPicker, MultiRolePicker } from "@/components/dashboard/pickers";
import { OptionCards, Readiness } from "@/components/dashboard/protection-parts";
import { SetupSteps, StepPane } from "@/components/dashboard/setup-steps";
import type { Copy } from "@/lib/community-events";
import { modActionWords, type ModAction, type ModSettings, type ModState } from "@/lib/protection";
import { RULE_ICONS } from "./automod-rules";

const ACTIONS: ReadonlyArray<readonly [ModAction, typeof Clock3]> = [["mute", Clock3], ["delete", Trash2], ["warn", TriangleAlert], ["log", ScrollText]];

/** What bothers you, what should happen, who is exempt, start. */
export function AutomodSetup({ guildId, state, en, busy, t, onStep, onFinish }: {
  guildId: string; state: ModState; en: boolean; busy: boolean; t: Copy; onStep: (step: number) => void; onFinish: (settings: Partial<ModSettings>) => void;
}) {
  const [step, setStep] = useState(0);
  const [moved, setMoved] = useState<"next" | "back" | null>(null);
  const [chosen, setChosen] = useState<readonly string[]>(() => state.rules.filter((rule) => rule.recommended).map((rule) => rule.key));
  const [action, setAction] = useState<ModAction>("mute");
  const [roles, setRoles] = useState<string[]>([]);
  const [channel, setChannel] = useState("");
  const go = (next: number) => { setMoved(next > step ? "next" : "back"); setStep(next); onStep(next); };
  const pane = { back: moved === "back", moved: moved !== null }, word = en ? 1 : 0;
  return <form className="ct-overview-card ct-setup" data-no-translate onSubmit={(event) => {
    event.preventDefault();
    if (step < 3) go(step + 1);
    else onFinish({ rules: Object.fromEntries(state.rules.map((rule) => [rule.key, { ...state.settings.rules[rule.key], enabled: chosen.includes(rule.key), punishment: action }])), ignored_roles: roles, log_channel: channel || null });
  }}>
    <SetupSteps names={[t("Regeln", "Rules"), t("Maßnahme", "Action"), t("Ausnahmen", "Exceptions"), t("Prüfen", "Review")]} step={step} onStep={go} t={t} />
    {step === 0 && <StepPane key="rules" {...pane} title={t("Was soll AutoMod verhindern?", "What should AutoMod prevent?")} text={t("Die Empfehlung ist ausgewählt. Eigene Wörter kannst du danach ergänzen.", "The recommendation is selected. You can add your own words afterwards.")}>
      <div className="ct-mod-pick">{state.rules.map((rule) => {
        const Icon = RULE_ICONS[rule.key] ?? MessageSquareX, on = chosen.includes(rule.key);
        return <label key={rule.key} data-checked={on || undefined}><input type="checkbox" checked={on} onChange={() => setChosen(on ? chosen.filter((key) => key !== rule.key) : [...chosen, rule.key])} />
          <Icon size={22} aria-hidden="true" /><span><b>{rule.name[word]}</b><small>{rule.text[word]}</small></span><i aria-hidden="true"><Check size={15} /></i></label>;
      })}</div></StepPane>}
    {step === 1 && <StepPane key="action" {...pane} title={t("Was passiert bei einem Verstoß?", "What happens after a violation?")} text={t("Gilt für alle gewählten Regeln. Einzelne Regeln kannst du später strenger stellen.", "Applies to all chosen rules. You can make single rules stricter later.")}>
      <OptionCards label={t("Maßnahme", "Action")} value={action} onChange={setAction} options={ACTIONS.map(([value, Icon]) => ({ value, ...modActionWords(value, t), icon: <Icon size={22} aria-hidden="true" />, badge: value === "mute" ? t("Empfohlen", "Recommended") : undefined }))} /></StepPane>}
    {step === 2 && <StepPane key="exceptions" {...pane} title={t("Wer ist ausgenommen, und wer schaut zu?", "Who is exempt, and who keeps an eye on it?")} text={t("Beides ist freiwillig. Dein Team darf ohnehin alles schreiben.", "Both are optional. Your team may write everything anyway.")}>
      <div className="ct-guard-form">
        <Setting title={t("Ausgenommene Rollen", "Exempt roles")} text={t("Zum Beispiel Partner oder langjährige Mitglieder.", "For example partners or long-time members.")}>{() => <MultiRolePicker guildId={guildId} value={roles} onChange={setRoles} placeholder={t("Keine", "None")} />}</Setting>
        <Setting title={t("Protokollkanal", "Log channel")} text={t("Dort steht, wer warum gestoppt wurde. Nachrichtentexte werden nie gespeichert.", "It shows who was stopped and why. Message texts are never stored.")}>{() => <ChannelPicker guildId={guildId} value={channel} onChange={(next) => setChannel(next || "")} placeholder={t("Kein Protokoll", "No log")} channelTypes={["0", "5"]} />}</Setting>
      </div></StepPane>}
    {step === 3 && <StepPane key="review" {...pane} title={t("Passt alles?", "Everything right?")} text={t("Mit dem Start prüft AutoMod jede neue Nachricht.", "As soon as you start, AutoMod checks every new message.")}>
      <Readiness t={t} issues={state.issues.filter((issue) => issue.code !== "no_rules")} rows={[[t("Regeln", "Rules"), state.rules.filter((rule) => chosen.includes(rule.key)).map((rule) => rule.name[word]).join(", ")], [t("Maßnahme", "Action"), modActionWords(action, t).name],
        [t("Ausnahmen", "Exceptions"), roles.length === 1 ? t("Team und 1 Rolle", "Team and 1 role") : roles.length ? t(`Team und ${roles.length} Rollen`, `Team and ${roles.length} roles`) : t("Nur das Team", "Only the team")], [t("Protokoll", "Log"), channel ? t("An", "On") : t("Aus", "Off")]]} /></StepPane>}
    <div className="ct-vanity-actions">
      {step > 0 && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={() => go(step - 1)}><ArrowLeft size={18} aria-hidden="true" />{t("Zurück", "Back")}</button>}
      <button type="submit" className="ct-hero-button" disabled={busy || !chosen.length}>{busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}{step < 3 ? t("Weiter", "Continue") : t("AutoMod starten", "Start AutoMod")}</button>
    </div>
  </form>;
}
