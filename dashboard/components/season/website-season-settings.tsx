"use client";

import { useId } from "react";
import { Check, Home, Pause, Play, Snowflake } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useWebsiteSeason } from "./website-season-provider";

export function WebsiteSeasonSettings() {
  const { language } = useLanguage();
  const en = language === "en";
  const { mode, paused, snowSpeed, setSnowSpeed, available, storageError, choose, pause } = useWebsiteSeason();
  const speedId = useId();
  const percentage = Math.round(snowSpeed * 100);
  return <section className="season-settings" data-no-translate aria-labelledby="website-season-title">
    <div className="season-settings-heading"><div><h3 id="website-season-title">{en ? "Website design" : "Website-Design"}</h3><p>{en ? "Choose your look for the website and every dashboard. Saved automatically for your account in this browser." : "Wähle deinen Look für die Website und alle Dashboards. Wird automatisch für dein Konto in diesem Browser gespeichert."}</p></div><Snowflake size={22} aria-hidden="true" /></div>
    <div className="season-options" role="group" aria-label={en ? "Website design" : "Website-Design"}>
      {(["normal", "christmas"] as const).map(value => {
        const Icon = value === "christmas" ? Snowflake : Home;
        return <button key={value} type="button" disabled={!available} aria-pressed={mode === value} data-season-option={value} onClick={() => choose(value)}>
          <span className="season-option-preview" aria-hidden="true"><Icon size={25} /><i /><i /><i /></span>
          <span><strong>{value === "normal" ? "Normal" : en ? "Christmas" : "Weihnachten"}</strong><small>{value === "normal" ? en ? "Your current CloudTIX look" : "Dein gewohntes CloudTIX-Design" : en ? "Winter colors, gentle snow & Cloudy" : "Winterfarben, ruhiger Schnee & Cloudy"}</small></span>
          {mode === value && <Check size={18} aria-hidden="true" />}
        </button>;
      })}
    </div>
    {mode === "christmas" && <div className="season-snow-control"><p>{en ? "Snow settles slowly on cards. When Cloudy gets too snowy, she shakes it off." : "Schnee bleibt langsam auf Karten liegen. Wird es Cloudy zu viel, schüttelt sie ihn ab."}</p><button type="button" aria-pressed={paused} onClick={() => pause(!paused)}>{paused ? <Play size={14} /> : <Pause size={14} />}{paused ? en ? "Resume snowfall" : "Schneefall fortsetzen" : en ? "Pause snowfall" : "Schneefall pausieren"}</button></div>}
    {mode === "christmas" && <div className="season-snow-speed">
      <div className="season-snow-speed-heading"><label htmlFor={speedId}>{en ? "Snowfall speed" : "Fallgeschwindigkeit"}</label><output htmlFor={speedId}>{percentage} %</output></div>
      <input id={speedId} type="range" min={50} max={200} step={10} value={percentage} disabled={!available} aria-describedby={speedId + "-hint"} aria-valuetext={percentage + " %"} onChange={event => setSnowSpeed(Number(event.currentTarget.value) / 100)} />
      <div className="season-snow-speed-scale" aria-hidden="true"><span>{en ? "Slow" : "Langsam"}</span><span>{en ? "Fast" : "Schnell"}</span></div>
      <p id={speedId + "-hint"}>{en ? "100% is the normal speed. Changes apply immediately and are saved automatically." : "100 % ist die normale Geschwindigkeit. Änderungen wirken sofort und werden automatisch gespeichert."}</p>
    </div>}
    {storageError && <p role="status" className="season-storage-note">{en ? "Active for this visit. Your browser could not save the choice." : "Für diesen Besuch aktiv. Dein Browser konnte die Auswahl nicht speichern."}</p>}
  </section>;
}
