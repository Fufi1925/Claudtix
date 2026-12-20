"use client";

import { useId, useRef, type ReactNode } from "react";
import { Check, Loader2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useUnsavedGuard } from "./save-bar";
import styles from "./claudex.module.css";

type Props = {
  dirty: boolean;
  busy: boolean;
  blocked?: string;
  error?: string;
  submitLabel?: string;
  allowRepeat?: boolean;
  onSave?: () => void;
  onDiscard: () => void;
  children?: ReactNode;
};

/** Inline forms keep their own submit behavior (including panel updates).
 * While editing, replace refresh with an explicit, local discard action. */
export function SettingsFormActions({
  dirty, busy, blocked, error, submitLabel, allowRepeat, onSave, onDiscard, children,
}: Props) {
  const { language } = useLanguage();
  const en = language === "en";
  const hint = useRef<HTMLParagraphElement>(null);
  const id = useId();
  useUnsavedGuard(dirty, () => {
    hint.current?.focus({ preventScroll: true });
    hint.current?.scrollIntoView({ block: "center", behavior: "instant" });
  });

  const message = error || blocked || (dirty && (en
    ? "Save or discard your changes before leaving this tab."
    : "Speichere oder verwirf deine Änderungen, bevor du den Tab wechselst."));
  return <>
    {message && <p id={id} ref={hint} tabIndex={-1} role={error ? "alert" : "status"}
      className={styles.draftNote}>{message}</p>}
    <div className={styles.actions}>
      <button type={onSave ? "button" : "submit"} onClick={onSave}
        className={styles.button} aria-describedby={message ? id : undefined}
        disabled={busy || (!dirty && !allowRepeat) || !!blocked}>
        {busy ? <Loader2 className="animate-spin" size={16} aria-hidden /> : <Check size={16} aria-hidden />}
        {submitLabel || (en ? "Save settings" : "Einstellungen speichern")}
      </button>
      {dirty ? <button type="button" className={styles.secondary} disabled={busy}
        onClick={onDiscard}>{en ? "Discard" : "Verwerfen"}</button> : children}
    </div>
  </>;
}
