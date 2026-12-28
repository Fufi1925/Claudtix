"use client";

import React, { createContext, useContext, useId, useRef, useState } from "react";
import { Loader2, Upload } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { Button, Dialog, Field, Input, Notice, Setting, Toggle } from "./admin-ui";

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
export function BackupActionDialog({ title, description, confirmLabel, requireCode = true, destructive, onConfirm, onClose }: {
  title: string; description: string; confirmLabel: string; requireCode?: boolean; destructive?: boolean;
  onConfirm: (code: string) => Promise<void>; onClose: () => void;
}) {
  const { t } = useBackupText(), formId = useId();
  const [code, setCode] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const locked = useRef(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (locked.current || (requireCode && !/^\d{6}$/.test(code))) return;
    locked.current = true; setBusy(true); setError("");
    try { await onConfirm(code); onClose(); }
    catch (e) { setError(backupError(e, t("Aktion fehlgeschlagen.", "The action failed."))); }
    finally { setCode(""); locked.current = false; setBusy(false); }
  };
  return (
    <Dialog size="small" busy={busy} title={title} description={description} onClose={onClose} footer={<>
      <Button disabled={busy} onClick={onClose}>{t("Abbrechen", "Cancel")}</Button>
      <Button type="submit" form={formId} tone={destructive ? "danger" : "primary"} busy={busy} disabled={requireCode && code.length !== 6}>{busy ? t("Wird ausgeführt …", "Working …") : confirmLabel}</Button>
    </>}>
      {/* Ohne Code bleibt das Formular leer; die Taste im Fuß sendet es trotzdem ab. */}
      <form id={formId} data-no-translate className="adm-form" onSubmit={(event) => void submit(event)}>
        {requireCode && <Field label={t("Aktueller Owner-Code", "Current owner code")}
          hint={t("Sechs Ziffern aus deiner Authenticator-App. Jede Aktion braucht einen neuen Code.", "Six digits from your authenticator app. Each action requires a fresh code.")}>
          <Input data-initial-focus className="adm-code-input" type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" required disabled={busy} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} />
        </Field>}
        {error && <Notice tone="bad">{error}</Notice>}
      </form>
    </Dialog>
  );
}

/** Versteckte Dateiauswahl mit einer sichtbaren, beschrifteten Fläche. */
export function FileDrop({ accept, label, hint, name, busy, onFile }: { accept: string; label: string; hint: string; name?: string; busy?: boolean; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return <>
    <input ref={input} type="file" accept={accept} aria-label={label} hidden disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) onFile(file); event.target.value = ""; }} />
    <button type="button" className="adm-drop" data-over={over || undefined} disabled={busy} onClick={() => input.current?.click()}
      onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(event) => { event.preventDefault(); setOver(false); const file = event.dataTransfer.files?.[0]; if (file && !busy) onFile(file); }}>
      {busy ? <Loader2 size={20} className="adm-spin" aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}<b>{name || label}</b><small>{hint}</small>
    </button>
  </>;
}

/** Schalter mit Erklärung innerhalb eines Formulars. */
export function Option({ title, hint, checked, disabled, onChange }: { title: string; hint: string; checked: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return <Setting title={title} hint={hint}><Toggle label={title} checked={checked} disabled={disabled} onChange={onChange} /></Setting>;
}
