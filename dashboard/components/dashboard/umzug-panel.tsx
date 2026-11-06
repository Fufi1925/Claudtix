"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileArchive, Loader2, ShieldCheck, Upload } from "lucide-react";
import { BackupActionDialog, archiveRequest, backupError, backupSize, useBackupOperation, useBackupText } from "./admin-backup-ui";
import styles from "./admin-backups.module.css";

type ArchivePreview = {
  datei_anzahl: number; bytes_gesamt: number; ueberschreibt_anzahl: number; erstellt_am_text?: string;
  vollstaendig?: boolean; integritaet_geprueft?: boolean; abgelehnt: string[];
  dateien: Array<{pfad: string; bytes: number}>;
};
type ArchiveResult = {geschrieben: number; sicherung?: string; fehlgeschlagen?: string[]};

/** ZIP imports retain the existing server-side integrity check and owner-code gate. */
export function UmzugPanel() {
  const { t, locale } = useBackupText(), operation = useBackupOperation();
  const [file, setFile] = useState<File|null>(null), [preview, setPreview] = useState<ArchivePreview|null>(null);
  const [result, setResult] = useState<ArchiveResult|null>(null), [error, setError] = useState(""), [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function select(file: File) {
    if (!operation.begin(t("Archiv wird geprüft …", "Checking the archive …"))) return;
    setError(""); setPreview(null); setResult(null); setFile(null);
    try {
      const answer = await archiveRequest<ArchivePreview>("pruefen", {method:"POST", headers:{"Content-Type":"application/zip"}, body:file});
      setFile(file); setPreview(answer);
    } catch(e) { setError(backupError(e,t("Das Archiv konnte nicht geprüft werden.", "Could not check the archive."))); }
    finally { operation.finish(); if(input.current) input.current.value=""; }
  }
  async function restore(code: string) {
    if (!file || !preview?.vollstaendig) throw new Error(t("Prüfe zuerst ein vollständiges Archiv.", "Check a complete archive first."));
    if (!operation.begin(t("Archiv wird wiederhergestellt …", "Restoring the archive …"))) throw new Error(t("Eine Aktion läuft bereits.", "An action is already running."));
    try {
      const answer = await archiveRequest<ArchiveResult>("einspielen", {method:"POST",headers:{"Content-Type":"application/zip","X-Dashboard-Maintenance-Totp":code},body:file});
      setResult(answer); setFile(null); setPreview(null); setError("");
    } finally { operation.finish(); }
  }
  return <div className={styles.card} data-no-translate="true">
    <div className={styles.sectionHead}><div><h2>{t("ZIP-Archiv wiederherstellen", "Restore a ZIP archive")}</h2><p>{t("Eine heruntergeladene Sicherung auswählen. Vor dem Einspielen wird der Inhalt geprüft.", "Choose a downloaded backup. Its contents are checked before anything is restored.")}</p></div><FileArchive size={23}/></div>
    <input ref={input} type="file" accept=".zip,application/zip" aria-label={t("ZIP-Archiv auswählen", "Choose ZIP archive")} hidden disabled={operation.busy} onChange={e => {const selected=e.target.files?.[0];if(selected)void select(selected);}}/>
    <div className={styles.stack} style={{marginTop:22}}>
      <button type="button" className={styles.upload} disabled={operation.busy} onClick={() => input.current?.click()}>{operation.running?<Loader2 className={styles.spin} size={25}/>:<Upload size={25}/>}<span>{file?.name || t("ZIP-Datei auswählen", "Choose ZIP file")}</span><small>{file?backupSize(file.size,locale):t("Datei auswählen und Inhalt prüfen", "Select a file to check its contents")}</small></button>
      {error && <div className={styles.error} role="alert">{error}</div>}
      {preview && <div>
        <h3><ShieldCheck size={16} style={{display:"inline"}}/> {preview.vollstaendig?t("Archiv vollständig geprüft", "Archive fully checked"):t("Archiv nicht zur Wiederherstellung freigegeben", "Archive not cleared for restore")}</h3>
        <div className={styles.previewStats}><span>{t("Dateien", "Files")}<strong>{preview.datei_anzahl}</strong></span><span>{t("Werden ersetzt", "Will be replaced")}<strong>{preview.ueberschreibt_anzahl}</strong></span><span>{t("Größe", "Size")}<strong>{backupSize(preview.bytes_gesamt,locale)}</strong></span></div>
        {preview.erstellt_am_text&&<p>{t("Erstellt", "Created")}: {preview.erstellt_am_text}</p>}
        {!preview.vollstaendig&&<p className={styles.error} role="alert">{t("Der vollständige Integritätsnachweis fehlt. Dieses Archiv kann hier nicht eingespielt werden.", "The complete integrity proof is missing. This archive cannot be restored here.")}</p>}
        {!!preview.abgelehnt?.length&&<p className={styles.error} role="alert">{t(`${preview.abgelehnt.length} Einträge wurden vom Server abgelehnt.`, `${preview.abgelehnt.length} entries were rejected by the server.`)}</p>}
        <p>{t("Vorhandene Dateien können ersetzt werden. Nach dem Einspielen muss der Main-Bot neu starten.", "Existing files may be replaced. Restart the main bot after the restore.")}</p>
        <details className={styles.details} style={{marginTop:18}}><summary>{t("Enthaltene Dateien anzeigen", "Show included files")}</summary><ul className={styles.fileList}>{(preview.dateien||[]).map(row=><li key={row.pfad}><span>{row.pfad}</span><span>{backupSize(row.bytes,locale)}</span></li>)}</ul></details>
        <div className={styles.actions}><button type="button" className={`${styles.button} ${styles.primary}`} disabled={operation.busy||!preview.vollstaendig} onClick={() => setConfirm(true)}>{t("Archiv wiederherstellen", "Restore archive")}</button><button type="button" className={styles.button} disabled={operation.busy} onClick={() => {setFile(null);setPreview(null);}}>{t("Abbrechen", "Cancel")}</button></div>
      </div>}
      {result&&<div className={result.fehlgeschlagen?.length?styles.error:styles.success} role={result.fehlgeschlagen?.length?"alert":"status"}><strong><CheckCircle2 size={16} style={{display:"inline"}}/> {t(`${result.geschrieben} Dateien wiederhergestellt`, `${result.geschrieben} files restored`)}</strong>{result.sicherung&&<p>{t("Vorheriger Stand", "Previous state")}: {result.sicherung}</p>}{!!result.fehlgeschlagen?.length&&<p>{t("Fehlgeschlagen", "Failed")}: {result.fehlgeschlagen.join(" · ")}</p>}<p>{t("Starte jetzt den Main-Bot auf deinem Hosting-Server neu.", "Restart the main bot on your hosting server now.")}</p></div>}
    </div>
    {confirm&&<BackupActionDialog title={t("Archiv wiederherstellen?", "Restore archive?")} description={t(`${file?.name}: ${preview?.ueberschreibt_anzahl} vorhandene Dateien werden ersetzt. Anschließend den Main-Bot neu starten.`, `${file?.name}: ${preview?.ueberschreibt_anzahl} existing files will be replaced. Restart the main bot afterwards.`)} confirmLabel={t("Jetzt wiederherstellen", "Restore now")} onConfirm={restore} onClose={() => setConfirm(false)}/>}
  </div>;
}
