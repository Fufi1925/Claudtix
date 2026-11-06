"use client";

import { createContext, useContext, useId, useRef, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { FleetDialog } from "./fleet-dialog";
import styles from "./admin-backups.module.css";

export const BackupOperationContext = createContext<{busy: boolean; claim: (label: string) => boolean; finish: () => void}|null>(null);
export function useBackupOperation() {
  const shared = useContext(BackupOperationContext), locked = useRef(false);
  const [running, setRunning] = useState(false);
  return {
    running, busy: running || !!shared?.busy,
    begin(label: string) {
      if (locked.current || (shared && !shared.claim(label))) return false;
      locked.current = true; setRunning(true); return true;
    },
    finish() { if (!locked.current) return; locked.current = false; setRunning(false); shared?.finish(); },
  };
}

export function useBackupText() {
  const { language } = useLanguage();
  return { locale: language === "de" ? "de-DE" : "en-GB", t: (de: string, en: string) => language === "de" ? de : en };
}
export function backupSize(bytes: number, locale: string) {
  const unit = bytes >= 1024 ** 3 ? 3 : bytes >= 1024 ** 2 ? 2 : bytes >= 1024 ? 1 : 0;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: unit ? 1 : 0 }).format(bytes / 1024 ** unit)} ${["B", "KB", "MB", "GB"][unit]}`;
}
export function backupDate(value: number, locale: string) {
  return value ? new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(value * 1000) : "—";
}
export function backupError(error: unknown, fallback: string) { return error instanceof Error ? error.message : fallback; }
export async function archiveRequest<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(`/api/bot/admin/umzug/${path}`, { ...options, cache: "no-store" });
  const data = await response.json();
  if (!response.ok) throw new Error(typeof data?.detail === "string" ? data.detail : `HTTP ${response.status}`);
  return data;
}

/** One short-lived owner-code prompt per protected action, never browser storage. */
export function BackupActionDialog({ title, description, confirmLabel, requireCode = true, onConfirm, onClose }: {
  title: string; description: string; confirmLabel: string; requireCode?: boolean;
  onConfirm: (code: string) => Promise<void>; onClose: () => void;
}) {
  const { t } = useBackupText(), titleId = useId();
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const locked = useRef(false);
  return <FleetDialog labelledBy={titleId} onClose={() => { if (!locked.current) onClose(); }}>
    <div className={styles.dialog} data-no-translate="true">
      <ShieldCheck size={23} aria-hidden="true"/><h2 id={titleId}>{title}</h2><p>{description}</p>
      <form onSubmit={async event => {
        event.preventDefault(); if (locked.current || (requireCode && !/^\d{6}$/.test(code))) return;
        locked.current = true; setBusy(true); setError("");
        try { await onConfirm(code); onClose(); }
        catch (e) { setError(backupError(e, t("Aktion fehlgeschlagen.", "The action failed."))); }
        finally { setCode(""); locked.current = false; setBusy(false); }
      }}>
        {requireCode && <label className={styles.field}>{t("Aktueller Owner-Code", "Current owner code")}<input aria-label={t("Aktueller Owner-Code", "Current owner code")} aria-describedby={`${titleId}-code-help`} type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required disabled={busy} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))}/><small id={`${titleId}-code-help`}>{t("Sechsstelliger Authenticator-Code. Für jede Aktion wird ein neuer Code benötigt.", "Six-digit authenticator code. Each action requires a fresh code.")}</small></label>}
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}><button type="button" className={styles.button} disabled={busy} onClick={onClose}>{t("Abbrechen", "Cancel")}</button><button type="submit" className={`${styles.button} ${styles.primary}`} disabled={busy || (requireCode && code.length !== 6)}>{busy && <Loader2 size={15} className={styles.spin}/>} {busy ? t("Wird ausgeführt …", "Working …") : confirmLabel}</button></div>
      </form>
    </div>
  </FleetDialog>;
}
