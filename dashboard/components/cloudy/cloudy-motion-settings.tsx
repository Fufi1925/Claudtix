"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { CLOUDY_DEFAULTS, normalizeCloudyMovement } from "@/lib/cloudy";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import "./cloudy-menu.css";

export function CloudyMotionSettings() {
  const cloudy = useCloudy();
  const { language } = useLanguage();
  const en = language === "en";
  const id = useId();
  const value = normalizeCloudyMovement(cloudy.movementMs);
  const [draft, setDraft] = useState(String(value));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => setDraft(String(value)), [value, cloudy.userId]);
  const proposed = Number(draft);
  const valid = draft.trim() !== "" && Number.isInteger(proposed) && proposed >= 50 && proposed <= 1000;
  const commit = useCallback((next: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!Number.isInteger(next) || next < 50 || next > 1000 || next === value || !cloudy.ready || cloudy.saving) return;
    void cloudy.setMovementMs(next).catch(() => toast.error(en ? "Cloudy's speed could not be synced." : "Cloudys Geschwindigkeit konnte nicht synchronisiert werden."));
  }, [value, cloudy.ready, cloudy.saving, cloudy.setMovementMs, en]);
  useEffect(() => {
    if (!valid || proposed === value || !cloudy.ready || cloudy.saving) return;
    timer.current = setTimeout(() => commit(proposed), 350);
    return () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  }, [proposed, valid, value, cloudy.ready, cloudy.saving, commit]);
  return <fieldset className="cloudy-speed-settings" disabled={!cloudy.ready || cloudy.saving}>
    <legend>{en ? "Movement speed" : "Bewegungsgeschwindigkeit"}</legend>
    <label htmlFor={id}>{en ? "Milliseconds per 100 pixels" : "Millisekunden pro 100 Pixel"}</label>
    <input id={id} type="number" min={50} max={1000} step={1} value={draft}
      onChange={event => setDraft(event.target.value)} aria-describedby={`${id}-hint`}
      onBlur={() => { if (!valid) setDraft(String(value)); else commit(proposed); }} />
    <input type="range" min={50} max={1000} step={1} value={valid ? proposed : value}
      aria-label={en ? "Cloudy movement speed" : "Cloudys Bewegungsgeschwindigkeit"}
      onChange={event => setDraft(event.target.value)} onPointerUp={event => commit(Number(event.currentTarget.value))}
      onKeyUp={event => commit(Number(event.currentTarget.value))} />
    <small id={`${id}-hint`}>{en ? "Lower values move faster. Saved automatically." : "Kleinere Werte bewegen Cloudy schneller. Wird automatisch gespeichert."}</small>
    <button type="button" onClick={() => { setDraft(String(CLOUDY_DEFAULTS.movement_ms)); commit(CLOUDY_DEFAULTS.movement_ms); }}
      disabled={value === CLOUDY_DEFAULTS.movement_ms && proposed === value}>
      <RotateCcw size={14} />{en ? "Reset speed" : "Geschwindigkeit zurücksetzen"}
    </button>
  </fieldset>;
}
