"use client";

import { Cloud, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useCloudy } from "./cloudy-provider";
import { CloudyWardrobe } from "./cloudy-wardrobe";
import { CloudyMotionSettings } from "./cloudy-motion-settings";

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
    <section
      data-no-translate
      aria-labelledby="cloudy-settings-title"
      className="flex flex-col gap-5 border-t border-slate-800 bg-[var(--cloudtix-field)] p-5 sm:flex-row sm:items-center sm:p-6"
    >
      <div className="shrink-0 self-center">
        <Cloud size={36} aria-hidden="true" className="text-slate-400" />
      </div>
      <div className="min-w-0 flex-1">
        <h3
          id="cloudy-settings-title"
          className="text-sm font-semibold text-slate-200"
        >
          {en
            ? "Cloudy, your little companion"
            : "Cloudy, deine kleine Begleitwolke"}
        </h3>
        <p className="mt-1 max-w-lg text-xs leading-6 text-slate-500">
          {!userId
            ? en
              ? "Choose Cloudy's look and turn him on or off here. Your choice is saved on this device."
              : "Wähle Cloudys Aussehen und schalte ihn hier ein oder aus. Deine Auswahl wird auf diesem Gerät gespeichert."
            : en
              ? "A friendly cloud that keeps you company on your phone, tablet and desktop. Your choice and completed introduction are saved with your account."
              : "Eine freundliche Wolke, die dich auf dem Handy, Tablet und PC begleitet. Deine Auswahl und die abgeschlossene Einführung werden mit deinem Konto gespeichert."}
        </p>
        {userId && (
          <button
            type="button"
            disabled={!available || !ready || saving}
            onClick={() => void replay(!introStep)}
            className="mt-3 inline-flex items-center gap-2 text-xs text-slate-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
            title={
              !available
                ? en
                  ? "Make the window wider to show Cloudy"
                  : "Vergrößere das Fenster, um Cloudy anzuzeigen"
                : undefined
            }
          >
            <RotateCcw size={13} />
            {introStep
              ? en
                ? "Resume the introduction"
                : "Einführung fortsetzen"
              : en
                ? "Replay the dashboard introduction"
                : "Dashboard-Einführung erneut zeigen"}
          </button>
        )}
        {introStep && (
          <button
            type="button"
            disabled={!available || !ready || saving}
            onClick={() => void replay(true)}
            className="ml-4 mt-3 text-xs text-slate-300 disabled:opacity-40"
          >
            {en ? "Start over" : "Von vorne starten"}
          </button>
        )}
        <CloudyWardrobe />
        <CloudyMotionSettings />
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        aria-label={
          en
            ? "Show Cloudy on this website"
            : "Cloudy auf dieser Website anzeigen"
        }
        disabled={!ready || saving}
        onClick={() => void toggle()}
        className="inline-flex shrink-0 items-center justify-center gap-3 rounded-xl border border-slate-700 px-4 py-3 text-xs text-slate-300 disabled:opacity-40"
      >
        {saving ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <span
            aria-hidden="true"
            className={`flex h-5 w-9 items-center rounded-full p-0.5 ${enabled ? "justify-end bg-slate-400" : "bg-slate-700"}`}
          >
            <i className="h-4 w-4 rounded-full bg-white" />
          </span>
        )}
        {en ? "Show Cloudy" : "Cloudy anzeigen"}
      </button>
    </section>
  );
}
