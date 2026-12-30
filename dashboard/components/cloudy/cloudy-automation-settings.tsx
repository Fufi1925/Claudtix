"use client";

import { useId } from "react";
import type { CloudyMode } from "@/lib/cloudy-policy";
import type { CloudyMotion } from "@/lib/cloudy-session";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";

type Text = [de: string, en: string];
type Option<T> = { value: T; label: Text; detail: Text };
const MODES: Option<CloudyMode>[] = [
  { value: "auto", label: ["Selbstständig", "On his own"], detail: ["Öffnet Seiten und erledigt einfache Einstellungen. Bei heiklen Änderungen fragt er.", "Opens pages and handles simple settings. He asks before sensitive changes."] },
  { value: "ask", label: ["Immer fragen", "Always ask"], detail: ["Fragt vor jedem Seitenwechsel und jeder Änderung.", "Asks before every page and every change."] },
  { value: "chat", label: ["Nur Chat", "Chat only"], detail: ["Antwortet, öffnet und ändert aber nichts.", "Answers, but never opens or changes anything."] },
];
const MOTIONS: Option<CloudyMotion>[] = [
  { value: "full", label: ["Normal", "Normal"], detail: ["Cloudy fliegt und zeigt dir den Weg.", "Cloudy flies and shows you the way."] },
  { value: "calm", label: ["Reduziert", "Reduced"], detail: ["Kürzere Wege, keine Drehungen.", "Shorter moves, no spinning."] },
  { value: "off", label: ["Aus", "Off"], detail: ["Cloudy bleibt ruhig und wechselt den Platz ohne Animation.", "Cloudy stays still and changes places without animation."] },
];

function Choice<T extends string>({ title, options, value, onChange, index }: {
  title: string; options: Option<T>[]; value: T; onChange: (value: T) => void; index: 0 | 1;
}) {
  const name = useId();
  return (
    <fieldset className="cloudy-choice">
      <legend>{title}</legend>
      {options.map((option) => (
        <label key={option.value}>
          <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} />
          <span><b>{option.label[index]}</b><small>{option.detail[index]}</small></span>
        </label>
      ))}
    </fieldset>
  );
}

export function CloudyAutomationSettings() {
  const { automation, setAutomation } = useCloudy();
  const { language } = useLanguage();
  const en = language === "en";
  return (
    <div className="cloudy-automation">
      <Choice title={en ? "What may Cloudy do?" : "Was darf Cloudy?"} options={MODES} value={automation.mode} onChange={(mode) => setAutomation({ mode })} index={en ? 1 : 0} />
      <Choice title={en ? "Animations" : "Animationen"} options={MOTIONS} value={automation.motion} onChange={(motion) => setAutomation({ motion })} index={en ? 1 : 0} />
      <p className="cloudy-note">{en ? "Applies in this browser. Cloudy never has more rights than you." : "Gilt in diesem Browser. Cloudy hat nie mehr Rechte als du."}</p>
    </div>
  );
}
