"use client";

import { useEffect, useRef } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import type { Copy } from "@/lib/community-events";
import { settingProblem, SETTINGS_STEPS, STEP_KEYS, type SettingsStep } from "@/lib/guild-behaviour";
import { SettingField, type FieldProps } from "./settings-fields";
import { SettingsScene } from "./settings-scene";

const question = (step: SettingsStep, t: Copy): [string, string] => ({
  commands: [t("Wie ruft ihr CloudTIX?", "How do you call CloudTIX?"), t("Der Standard passt, wenn kein anderer Bot dasselbe Zeichen verwendet.", "The default is fine unless another bot uses the same character.")],
  moderation: [t("Was soll bei Strafen gelten?", "What applies to punishments?"), t("Das hilft deinem Team, fair und nachvollziehbar zu handeln.", "This helps your team to act fairly and traceably.")],
  messages: [t("Wie sollen Nachrichten aussehen?", "What should messages look like?"), t("Rechts siehst du jede Änderung sofort.", "The preview shows every change at once.")],
} as Record<SettingsStep, [string, string]>)[step];

/** First visit: three questions with good answers. Each step is saved before the next one opens. */
export function SettingsSetup({ step, back, saving, onNext, onBack, onSkip, ...fields }: FieldProps & {
  step: SettingsStep; back: boolean; saving: boolean; onNext: () => void; onBack: () => void; onSkip: () => void;
}) {
  const { t, value, state, busy } = fields;
  const heading = useRef<HTMLHeadingElement>(null), first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } heading.current?.focus(); }, [step]);
  const index = SETTINGS_STEPS.indexOf(step), last = index === SETTINGS_STEPS.length - 1;
  const [title, text] = question(step, t);
  const wrong = STEP_KEYS[step].some((key) => settingProblem(key, value, state.commands, state.settings, t));
  return <section className="ct-overview-card ct-prefs-setup" aria-labelledby="ct-prefs-setup-title">
    <form onSubmit={(event) => { event.preventDefault(); if (!wrong && !busy) onNext(); }}>
      <p className="ct-stats-step"><span aria-hidden="true">{SETTINGS_STEPS.map((key, place) => <i key={key} data-on={place <= index || undefined} />)}</span>{t(`Schritt ${index + 1} von ${SETTINGS_STEPS.length}`, `Step ${index + 1} of ${SETTINGS_STEPS.length}`)}</p>
      <div className="ct-stats-pane" key={step} data-back={back || undefined}>
        <div><h2 id="ct-prefs-setup-title" ref={heading} tabIndex={-1}>{title}</h2><p className="ct-prefs-lead">{text}</p></div>
        <div>{STEP_KEYS[step].map((key) => <SettingField key={key} name={key} {...fields} />)}</div>
      </div>
      <div className="ct-vanity-actions">
        <button type="submit" className="ct-hero-button" disabled={busy || wrong} aria-busy={saving}>{saving ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : !last && <ArrowRight size={18} aria-hidden="true" />}{saving ? t("Speichert …", "Saving…") : last ? t("Fertig", "Finish") : t("Weiter", "Continue")}</button>
        {index > 0 && <button type="button" className="ct-hero-button is-quiet" disabled={busy} onClick={onBack}>{t("Zurück", "Back")}</button>}
        <button type="button" className="ct-stats-skip" disabled={busy} onClick={onSkip}>{t("Standard behalten", "Keep the defaults")}</button>
      </div>
    </form>
    <SettingsScene value={value} topic={step} t={t} />
  </section>;
}
