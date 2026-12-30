"use client";

import { ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import { CloudyWardrobe } from "./cloudy-wardrobe";
import { CloudyMotionSettings } from "./cloudy-motion-settings";
import { CloudyAutomationSettings } from "./cloudy-automation-settings";

export function CloudySettings() {
  const { language } = useLanguage();
  const {
    enabled,
    ready,
    saving,
    available,
    setEnabled,
    replayTour,
    introStep,
    userId,
  } = useCloudy();
  const en = language === "en";
  const toggle = async () => {
    try {
      await setEnabled(!enabled);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : en
            ? "Cloudy settings could not be saved."
            : "Cloudys Einstellungen konnten nicht gespeichert werden.",
      );
    }
  };
  const replay = async (restart = false) => {
    try {
      await replayTour(restart);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : en
            ? "The introduction could not be started."
            : "Die Einführung konnte nicht gestartet werden.",
      );
    }
  };
  return (
    <div className="ct-cloudy" data-no-translate>
      <section className="ct-group" aria-label="Cloudy">
        <div className="ct-card">
          <button
            type="button"
            role="switch"
            className="ct-row"
            aria-checked={enabled}
            disabled={!ready || saving}
            onClick={() => void toggle()}
          >
            <span className="ct-row-text">
              <span className="ct-row-label">{en ? "Show Cloudy" : "Cloudy anzeigen"}</span>
              <span className="ct-row-detail">{en ? "The little cloud that keeps you company" : "Die kleine Wolke, die dich begleitet"}</span>
            </span>
            <span className="ct-switch" aria-hidden="true"><i /></span>
          </button>
          {userId && (
            <button type="button" className="ct-row" disabled={!available || !ready || saving} onClick={() => void replay(!introStep)}>
              <span className="ct-row-text">
                <span className="ct-row-label">
                  {introStep ? (en ? "Resume the introduction" : "Einführung fortsetzen") : en ? "Replay the introduction" : "Einführung noch einmal zeigen"}
                </span>
                {!available && <span className="ct-row-detail">{en ? "Make the window wider to show Cloudy" : "Vergrößere das Fenster, um Cloudy anzuzeigen"}</span>}
              </span>
              <ChevronRight className="ct-chevron" size={18} aria-hidden="true" />
            </button>
          )}
          {introStep && (
            <button type="button" className="ct-row" disabled={!available || !ready || saving} onClick={() => void replay(true)}>
              <span className="ct-row-text"><span className="ct-row-label">{en ? "Start the introduction over" : "Einführung von vorne starten"}</span></span>
              <ChevronRight className="ct-chevron" size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="ct-note">
          {userId
            ? en ? "Saved with your account for phone, tablet and desktop." : "In deinem Konto gespeichert, für Handy, Tablet und PC."
            : en ? "Saved on this device." : "Auf diesem Gerät gespeichert."}
        </p>
      </section>
      <div className="ct-card ct-cloudy-part"><CloudyAutomationSettings /></div>
      <div className="ct-card ct-cloudy-part"><CloudyWardrobe /></div>
      <div className="ct-card ct-cloudy-part"><CloudyMotionSettings /></div>
    </div>
  );
}
