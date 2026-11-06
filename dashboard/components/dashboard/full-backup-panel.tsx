"use client";

import { useRef, useState } from "react";
import { Download, FileJson, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { BackupActionDialog, backupDate, backupError, useBackupOperation, useBackupText } from "./admin-backup-ui";
import styles from "./admin-backups.module.css";

type Preview = {exported_at: number; includes_user_data: boolean; guild_count: number; table_count: number; row_count: number; modules: string[]; global_tables: string[]; json_files?: string[]; missing_databases: string[]};
type Result = {rows_written: number; tables_written: number; safety_backup?: {name: string}; skipped?: string[]};

/** Compatibility for existing JSON exports; ZIP remains the primary file workflow. */
export function FullBackupPanel() {
  const {t,locale}=useBackupText(), operation=useBackupOperation();
  const [includeUsers,setIncludeUsers]=useState(false),[merge,setMerge]=useState(false),[includeGlobal,setIncludeGlobal]=useState(true);
  const [preview,setPreview]=useState<Preview|null>(null),[pending,setPending]=useState<unknown>(null),[name,setName]=useState("");
  const [result,setResult]=useState<Result|null>(null),[error,setError]=useState(""),[confirm,setConfirm]=useState<"export"|"import"|null>(null);
  const input=useRef<HTMLInputElement>(null);
  async function select(file: File) {
    if(!operation.begin(t("JSON-Datei wird geprüft …","Checking the JSON file …")))return;
    setPreview(null);setPending(null);setResult(null);setError("");
    try {
      let parsed:unknown;try{parsed=JSON.parse(await file.text());}catch{throw new Error(t("Das ist keine gültige JSON-Datei.","This is not a valid JSON file."));}
      const answer=await api.previewFullBackup(parsed);setPreview(answer);setPending(parsed);setName(file.name);
    }catch(e){setError(backupError(e,t("Datei konnte nicht geprüft werden.","Could not check the file.")));}
    finally{operation.finish();if(input.current)input.current.value="";}
  }
  async function perform(code: string) {
    if(!confirm || !operation.begin(t("Konfiguration wird verarbeitet …","Processing the configuration …")))throw new Error(t("Eine Aktion läuft bereits.","An action is already running."));
    try {
      if(confirm==="export")await downloadFile(`/api/bot/admin/backups/export-all?include_user_data=${includeUsers}`,`cloudtix-config-${Date.now()}.json`,{"X-Dashboard-Maintenance-Totp":code});
      else {
        if(!pending||!preview)throw new Error(t("Wähle und prüfe zuerst eine Datei.","Choose and check a file first."));
        const answer=await api.importFullBackup(pending,merge,includeGlobal,code);setResult(answer);setPreview(null);setPending(null);setError("");
      }
    }finally{operation.finish();}
  }
  return <section className={styles.stack} data-no-translate="true">
    <p className={styles.muted}>{t("JSON überträgt Konfigurationen. Für eine komplette Installation oder einen Umzug nutze das ZIP-Archiv.","JSON transfers configuration. Use the ZIP archive for a complete installation or migration.")}</p>
    <div className={styles.grid}>
      <div className={styles.card}><h3><FileJson size={16} style={{display:"inline"}}/> {t("Konfiguration exportieren","Export configuration")}</h3><p>{t("Einstellungen aller Server und globale Konfiguration in einer JSON-Datei.","All server settings and global configuration in one JSON file.")}</p><label className={styles.option}><DashboardToggle checked={includeUsers} disabled={operation.busy} onChange={e=>setIncludeUsers(e.target.checked)}/><span>{t("Nutzerdaten einschließen","Include user data")}<small>{t("Zum Beispiel XP und Warnungen.","For example XP and warnings.")}</small></span></label><button type="button" className={styles.button} disabled={operation.busy} onClick={()=>setConfirm("export")}><Download size={15}/>{t("JSON herunterladen","Download JSON")}</button></div>
      <div className={styles.card}><h3>{t("JSON-Datei einlesen","Read a JSON file")}</h3><p>{t("Der Inhalt wird vor der Wiederherstellung angezeigt.","Review the contents before restoring.")}</p><input ref={input} hidden type="file" accept=".json,application/json" disabled={operation.busy} aria-label={t("JSON-Konfiguration auswählen","Choose JSON configuration")} onChange={e=>{const file=e.target.files?.[0];if(file)void select(file);}}/><button type="button" className={styles.button} style={{marginTop:20}} disabled={operation.busy} onClick={()=>input.current?.click()}><Upload size={15}/>{t("JSON auswählen","Choose JSON")}</button></div>
    </div>
    {error&&<div className={styles.error} role="alert">{error}</div>}
    {preview&&<div className={styles.card}><h3>{name}</h3><p>{t("Erstellt","Created")}: {backupDate(preview.exported_at,locale)}{preview.includes_user_data&&<> · {t("Enthält Nutzerdaten","Contains user data")}</>}</p><div className={styles.previewStats}><span>{t("Server","Servers")}<strong>{preview.guild_count}</strong></span><span>{t("Tabellen","Tables")}<strong>{preview.table_count}</strong></span><span>{t("Einträge","Entries")}<strong>{preview.row_count}</strong></span></div>
      <label className={styles.option}><DashboardToggle checked={merge} disabled={operation.busy} onChange={e=>setMerge(e.target.checked)}/><span>{t("Mit vorhandenen Daten zusammenführen","Merge with existing data")}<small>{merge?t("Einträge werden mit dem aktuellen Stand zusammengeführt.","Entries are merged with the current state."):t("Die betroffenen Tabellen werden durch die Datei ersetzt.","Affected tables are replaced by the file.")}</small></span></label>
      <label className={styles.option}><DashboardToggle checked={includeGlobal} disabled={operation.busy} onChange={e=>setIncludeGlobal(e.target.checked)}/><span>{t("Globale Einstellungen wiederherstellen","Restore global settings")}<small>{t("Zum Beispiel Dashboard-Team, Bot-Einstellungen und Funktionsfreigaben.","For example dashboard team, bot settings and feature flags.")}</small></span></label>
      {!!preview.missing_databases?.length&&<p className={styles.error} role="alert">{t(`${preview.missing_databases.length} Datenbanken sind nicht verfügbar und werden übersprungen.`,`${preview.missing_databases.length} databases are unavailable and will be skipped.`)}</p>}
      <details className={styles.details}><summary>{t("Inhalt im Detail","Content details")}</summary><p>{[...(preview.modules||[]),...(preview.global_tables||[]),...(preview.json_files||[])].join(" · ")}</p></details>
      <div className={styles.actions}><button type="button" className={`${styles.button} ${styles.primary}`} disabled={operation.busy} onClick={()=>setConfirm("import")}>{t("Konfiguration wiederherstellen","Restore configuration")}</button><button type="button" className={styles.button} disabled={operation.busy} onClick={()=>{setPreview(null);setPending(null);}}>{t("Abbrechen","Cancel")}</button></div>
    </div>}
    {result&&<div className={styles.success} role="status"><strong>{t(`${result.rows_written} Einträge in ${result.tables_written} Tabellen geschrieben.`,`${result.rows_written} entries written across ${result.tables_written} tables.`)}</strong>{result.safety_backup?.name&&<p>{t("Vorheriger Stand","Previous state")}: {result.safety_backup.name}</p>}{!!result.skipped?.length&&<details><summary>{t(`${result.skipped.length} Einträge übersprungen`,`${result.skipped.length} entries skipped`)}</summary><p>{result.skipped.join(" · ")}</p></details>}</div>}
    {confirm&&<BackupActionDialog title={confirm==="export"?t("JSON-Konfiguration herunterladen","Download JSON configuration"):t("Konfiguration wiederherstellen?","Restore configuration?")} description={confirm==="export"?t("Der Export enthält Einstellungen aller Server und die globale Konfiguration.","The export contains all server settings and global configuration."):merge?t("Die Datei wird mit dem aktuellen Stand zusammengeführt.","The file will be merged with the current state."):t("Die betroffenen Tabellen werden durch die Datei ersetzt.","Affected tables will be replaced by the file.")} confirmLabel={confirm==="export"?t("Herunterladen","Download"):t("Jetzt wiederherstellen","Restore now")} onConfirm={perform} onClose={()=>setConfirm(null)}/>}
  </section>;
}
