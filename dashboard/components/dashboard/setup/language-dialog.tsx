"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, CircleAlert, Loader2 } from "lucide-react";
import { useCalmMotion } from "@/lib/calm-motion";
import { setupProblem, type SetupLanguage } from "@/lib/guild-setup";
import { FlagCloudy } from "./flag-cloudy";
import { FlagMark } from "./flag";
import styles from "./language-dialog.module.css";

const NAMES = { de: "Deutsch", en: "English" } as const;
type Phase = "open" | "saving" | "postponing" | "done" | "leaving";

/** The one question before anything else. Saving runs once, moving on starts right with it. */
export function LanguageDialog({ guildName, standard, onPrepare, onApply, onLater, onClosed }: {
  guildName?: string; standard: SetupLanguage; onPrepare: () => void;
  onApply: (language: SetupLanguage) => Promise<void>; onLater: () => Promise<void>; onClosed: () => void;
}) {
  const [choice, setChoice] = useState<SetupLanguage>(standard);
  const [hint, setHint] = useState<SetupLanguage | null>(null);
  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<Phase>("open");
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<unknown>(null);
  const busy = useRef(false), dialog = useRef<HTMLDialogElement>(null), closed = useRef(onClosed);
  const calm = useCalmMotion(), title = useId(), text = useId();
  const t = (de: string, en: string) => choice === "de" ? de : en;
  closed.current = onClosed;

  // Nobody has chosen yet, so start with what the device speaks.
  useEffect(() => {
    if (/^de\b/i.test(navigator.language || "")) setChoice("de");
    setMounted(true);
  }, []);
  useEffect(() => {
    const current = dialog.current;
    if (!mounted || !current) return;
    const previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!current.open) current.showModal();
    current.querySelector<HTMLInputElement>("input:checked")?.focus();
    onPrepare();
    return () => {
      current.close();
      document.body.style.overflow = overflow;
      const heading = document.getElementById("dashboard-tab-title");
      if (previous?.isConnected && previous !== document.body) previous.focus();
      else if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
    };
    // Opens once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);
  useEffect(() => {
    if (phase !== "done" && phase !== "leaving") return;
    const wait = phase === "done" ? calm ? 350 : 900 : calm ? 0 : 300;
    const timer = setTimeout(() => phase === "done" ? setPhase("leaving") : closed.current(), wait);
    return () => clearTimeout(timer);
  }, [phase, calm]);

  async function run(next: "saving" | "postponing") {
    if (busy.current) return;
    busy.current = true;
    setPhase(next); setFailure(null);
    try {
      if (next === "saving") { await onApply(choice); setSaved(true); setPhase("done"); }
      else { await onLater(); setPhase("leaving"); }
    } catch (error) {
      busy.current = false;
      setFailure(error); setPhase("open");
    }
  }

  if (!mounted) return null;
  const locked = phase !== "open";
  return createPortal(<dialog ref={dialog} className={styles.dialog} lang={choice} aria-labelledby={title} aria-describedby={text} aria-busy={phase === "saving" || phase === "postponing"}
    data-no-translate="true" data-language-dialog data-calm={calm || undefined} data-phase={phase} onCancel={(event) => { event.preventDefault(); void run("postponing"); }}>
    <form className={styles.card} onSubmit={(event) => { event.preventDefault(); void run("saving"); }}>
      <FlagCloudy choice={choice} hint={hint} confirmed={saved} calm={calm} />
      <div className={styles.copy}>
        <h2 id={title}>{t("Welche Sprache spricht dein Server?", "Which language does your server speak?")}</h2>
        <p id={text}>{guildName ? t(`So spricht CloudTIX auf ${guildName}.`, `How CloudTIX speaks on ${guildName}.`) : t("So spricht CloudTIX auf deinem Server.", "How CloudTIX speaks on your server.")}</p>
      </div>
      <fieldset className={styles.choices} disabled={locked} data-choice={choice}>
        <legend className="sr-only">{t("Sprache", "Language")}</legend>
        {(["de", "en"] as const).map((code) => <label key={code} data-checked={choice === code || undefined}
          onPointerEnter={(event) => { if (event.pointerType === "mouse") setHint(code); }} onPointerLeave={() => setHint(null)}>
          <input type="radio" name="ct-server-language" value={code} checked={choice === code} onChange={() => { setChoice(code); setFailure(null); }} />
          <FlagMark language={code} className={styles.flag} />
          <span lang={code}>{NAMES[code]}</span>
          <Check size={20} strokeWidth={2.6} aria-hidden="true" />
        </label>)}
      </fieldset>
      <div role="alert" className={styles.problem}>{failure !== null && <p><CircleAlert size={18} aria-hidden="true" />{setupProblem(failure, t)}</p>}</div>
      <div className={styles.actions}>
        <button type="submit" className={styles.next} disabled={locked} data-saved={saved || undefined}>
          {phase === "saving" ? <Loader2 size={20} className={styles.spin} aria-hidden="true" /> : saved ? <Check size={20} strokeWidth={2.6} aria-hidden="true" /> : null}
          <span>{phase === "saving" ? t("Wird gespeichert …", "Saving…") : saved ? t("Gespeichert", "Saved") : t("Weiter", "Continue")}</span>
          {!locked && <ArrowRight size={19} aria-hidden="true" />}
        </button>
        <button type="button" className={styles.later} disabled={locked} onClick={() => void run("postponing")}>{t("Später", "Later")}</button>
      </div>
      <span className="sr-only" role="status">{saved ? t("Deutsch ist eingestellt.", "English is set.") : ""}</span>
    </form>
  </dialog>, document.body);
}
