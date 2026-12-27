"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRight, Check, Globe2, Loader2 } from "lucide-react";
import { CloudyFace } from "@/components/cloudy/cloudy-face";
import styles from "./guild-language-welcome.module.css";

type Language = "en" | "de";

/** Native SVG flags keep the choice legible on Windows without emoji fonts. */
function FlagArtwork({ language }: { language: Language }) {
  return language === "de" ? <>
    <path fill="#18181b" d="M0 0h90v20H0z" />
    <path fill="#e6414f" d="M0 20h90v20H0z" />
    <path fill="#f4c95d" d="M0 40h90v20H0z" />
  </> : <>
    <path fill="#243d73" d="M0 0h90v60H0z" />
    <path stroke="#fff" strokeWidth="13" d="m0 0 90 60M90 0 0 60" />
    <path stroke="#df5866" strokeWidth="5" d="m0 0 90 60M90 0 0 60" />
    <path stroke="#fff" strokeWidth="21" d="M45 0v60M0 30h90" />
    <path stroke="#df5866" strokeWidth="11" d="M45 0v60M0 30h90" />
  </>;
}

function LanguageFlag({ language }: { language: Language }) {
  return <svg viewBox="0 0 90 60" aria-hidden="true" className={styles.choiceFlag}>
    <FlagArtwork language={language} />
  </svg>;
}

/** The existing mascot stays mounted; the hand, pole and cloth wave together. */
function CloudiaPerch({ language }: { language: Language }) {
  const id = useId().replace(/:/g, "");
  return <div className={styles.mascot} aria-hidden="true" data-cloudia-perch>
    <span className={styles.perchShadow} />
    <span className={styles.leftFoot} /><span className={styles.rightFoot} />
    <div className={styles.cloudiaBody}><CloudyFace happy action="waving" hands={false} /></div>
    <svg viewBox="0 0 150 145" className={styles.flagArm} fill="none">
      <defs>
        <clipPath id={`welcome-flag-${id}`}><path d="M0 3C23-5 57 13 90 3V57C57 67 23 49 0 57Z" /></clipPath>
        <linearGradient id={`welcome-silk-${id}`} x1="0" y1="0" x2="90" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity=".2" /><stop offset=".35" stopColor="black" stopOpacity=".15" />
          <stop offset=".7" stopColor="white" stopOpacity=".2" /><stop offset="1" stopColor="black" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <g className={styles.wavingArm}>
        <path d="M12 123q11-16 27-16" stroke="#dce6ef" strokeWidth="11" strokeLinecap="round" />
        <path d="M12 121q11-14 27-14" stroke="white" strokeWidth="8" strokeLinecap="round" />
        <path d="M40 116V15" stroke="#666975" strokeWidth="4" strokeLinecap="round" />
        <path d="M39 114V16" stroke="#e9e9ef" strokeWidth="2" strokeLinecap="round" />
        <circle cx="40" cy="13" r="3.5" fill="#f2f2f5" />
        <g transform="translate(42 18) scale(.88 .88)">
          <g className={styles.flagCloth} clipPath={`url(#welcome-flag-${id})`} data-waving-flag={language}>
            <FlagArtwork language={language} />
            <path d="M0 0h90v60H0Z" fill={`url(#welcome-silk-${id})`} />
          </g>
        </g>
        <ellipse cx="40" cy="109" rx="8" ry="6" fill="white" stroke="#dce6ef" strokeWidth="1.5" />
        <path d="M37 107h5m-5 3h5" stroke="#dce6ef" strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </svg>
  </div>;
}

export function GuildLanguageWelcome({ language, guildName, onApply, onSkip }: {
  language: Language;
  guildName?: string;
  onApply: (language: Language) => Promise<void>;
  onSkip: () => Promise<void>;
}) {
  const [selected, setSelected] = useState(language);
  const [mounted, setMounted] = useState(false);
  const [busy, setBusy] = useState<"apply" | "skip" | null>(null);
  const busyRef = useRef(false);
  const [error, setError] = useState<"permission" | "save" | "skip" | null>(null);
  const [paused, setPaused] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const headingId = useId(), descriptionId = useId();
  const de = selected === "de";
  const t = (german: string, english: string) => de ? german : english;

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    if (!mounted || !dialog.current) return;
    const current = dialog.current;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (!current.open) current.showModal();
    current.querySelector<HTMLInputElement>("input:checked")?.focus();
    const visibility = () => setPaused(document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      current.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, [mounted]);

  async function finish(action: "apply" | "skip") {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(action); setError(null);
    try {
      if (action === "apply") await onApply(selected);
      else await onSkip();
    } catch (failure) {
      const forbidden = typeof failure === "object" && failure !== null && "status" in failure && failure.status === 403;
      setError(forbidden ? "permission" : action === "apply" ? "save" : "skip");
    } finally { busyRef.current = false; setBusy(null); }
  }

  if (!mounted) return null;
  return createPortal(<dialog ref={dialog} className={styles.dialog} lang={selected} aria-labelledby={headingId} aria-describedby={descriptionId}
    data-no-translate="true" data-paused={paused} onCancel={event => { event.preventDefault(); if (!busyRef.current) void finish("skip"); }}>
    <div className={styles.card}>
      <CloudiaPerch language={selected} />
      <div className={styles.topGlow} aria-hidden="true" />
      <span className={styles.eyebrow}><span />{t("NEU BEI CLOUDTIX", "NEW TO CLOUDTIX")}</span>
      {guildName && <p className={styles.serverName} title={guildName}>{guildName}</p>}
      <h2 id={headingId}>{t("Dein Server.\nDeine Sprache.", "Your server.\nYour language.")}</h2>
      <p id={descriptionId} className={styles.description}>{t("Wähle, wie CloudTIX mit euch spricht. Die Sprache gilt für dieses Server-Dashboard, Standardnachrichten und Antworten des Bots.", "Choose how CloudTIX speaks to your community. This language applies to this server's dashboard, default messages and bot responses.")}</p>
      <form onSubmit={event => { event.preventDefault(); void finish("apply"); }}>
        <fieldset className={styles.choices} disabled={busy !== null}>
          <legend className={styles.legend}><Globe2 size={13} />{t("BOT-SPRACHE", "BOT LANGUAGE")}</legend>
          {(["en", "de"] as const).map(code => <label className={styles.choice} key={code} data-selected={selected === code}>
            <input type="radio" name="welcome-bot-language" value={code} checked={selected === code} onChange={() => { setSelected(code); setError(null); }} />
            <LanguageFlag language={code} />
            <span><strong lang={code}>{code === "en" ? "English" : "Deutsch"}</strong><small>{code.toUpperCase()}</small></span>
            <span className={styles.check}>{selected === code && <Check size={12} />}</span>
          </label>)}
        </fieldset>
        {error && <p role="alert" className={styles.error}>{error === "permission"
          ? t("Du benötigst „Server verwalten“ oder die freigegebenen Einstellungsrechte. Du kannst diesen Schritt vorerst überspringen.", "You need Manage Server or the assigned settings permission. You can skip this step for now.")
          : error === "skip" ? t("Der Schritt konnte nicht abgeschlossen werden. Bitte versuche es erneut.", "This step could not be completed. Please try again.")
          : t("Die Sprache konnte nicht gespeichert werden. Bitte versuche es erneut.", "The language could not be saved. Please try again.")}</p>}
        <button type="submit" className={styles.apply} disabled={busy !== null}>{busy === "apply" ? <Loader2 size={16} className={styles.spinner} /> : <Check size={16} />}{busy === "apply" ? t("Wird gespeichert …", "Saving …") : t("Sprache übernehmen", "Apply language")}<ArrowRight size={15} className={styles.arrow} /></button>
        <button type="button" className={styles.skip} disabled={busy !== null} onClick={() => void finish("skip")}>{busy === "skip" ? t("Wird abgeschlossen …", "Finishing …") : t("Vorerst überspringen", "Skip for now")}</button>
      </form>
      <p className={styles.hint}>{t("Jederzeit unter Setup änderbar. Eigene Texte bleiben erhalten.", "Change it anytime in Setup. Your custom text stays as written.")}</p>
      <span className={styles.bottomLine} aria-hidden="true" />
    </div>
  </dialog>, document.body);
}
