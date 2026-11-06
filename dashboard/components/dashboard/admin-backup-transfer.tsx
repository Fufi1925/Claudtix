"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { BackupActionDialog, backupDate, backupError, useBackupOperation, useBackupText } from "./admin-backup-ui";
import styles from "./admin-backups.module.css";

type Preview = {source_guild_id: string; exported_at: number; includes_user_data: boolean; row_count: number; table_count: number; modules: string[]; missing_databases: string[]};
type Result = {rows_written: number; tables_written: number; skipped?: string[]};

/** Admin-only presentation; the server dashboard keeps its existing transfer panel. */
export function AdminBackupTransfer({guildId}:{guildId:string}) {
  const {t,locale}=useBackupText(),operation=useBackupOperation();
  const [includeUsers,setIncludeUsers]=useState(false),[merge,setMerge]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[pending,setPending]=useState<unknown>(null);
  const [name,setName]=useState(""),[error,setError]=useState(""),[result,setResult]=useState<Result|null>(null),[confirm,setConfirm]=useState(false);
  const input=useRef<HTMLInputElement>(null);
  async function exportConfig() {
    if(!operation.begin(t("Server-Konfiguration wird exportiert …","Exporting server configuration …")))return;
    setError("");try{await downloadFile(`/api/bot/guilds/${encodeURIComponent(guildId)}/config/export?include_user_data=${includeUsers}`,`config-${guildId}.json`);}catch(e){setError(backupError(e,t("Export fehlgeschlagen.","Export failed.")));}finally{operation.finish();}
  }
  async function select(file:File) {
    if(!operation.begin(t("Server-Konfiguration wird geprüft …","Checking server configuration …")))return;
    setPreview(null);setPending(null);setResult(null);setError("");
    try {let parsed:unknown;try{parsed=JSON.parse(await file.text());}catch{throw new Error(t("Das ist keine gültige JSON-Datei.","This is not a valid JSON file."));}const answer=await api.previewConfig(guildId,parsed);setPreview(answer);setPending(parsed);setName(file.name);}catch(e){setError(backupError(e,t("Datei konnte nicht geprüft werden.","Could not check the file.")));}finally{operation.finish();if(input.current)input.current.value="";}
  }
  async function restore() {
    if(!pending||!preview||!operation.begin(t("Server-Konfiguration wird übertragen …","Transferring server configuration …")))throw new Error(t("Die Übertragung kann gerade nicht gestartet werden.","The transfer cannot be started right now."));
    try {const answer=await api.importConfig(guildId,pending,merge);setResult(answer);setPending(null);setPreview(null);}finally{operation.finish();}
  }
  return <div className={styles.stack} data-no-translate="true">
    <div className={styles.grid}>
      <div className={styles.card}><h3>{t("Server-Konfiguration exportieren","Export server configuration")}</h3><p>{t("Die Einstellungen des ausgewählten Servers als JSON speichern.","Save the selected server’s settings as JSON.")}</p><label className={styles.option}><DashboardToggle checked={includeUsers} disabled={operation.busy} onChange={e=>setIncludeUsers(e.target.checked)}/><span>{t("Mitgliederdaten einschließen","Include member data")}<small>{t("Beim Kopieren auf einen anderen Server normalerweise ausgeschaltet lassen.","Usually leave this off when copying to another server.")}</small></span></label><button type="button" className={styles.button} disabled={operation.busy} onClick={()=>void exportConfig()}><Download size={15}/>{t("Konfiguration herunterladen","Download configuration")}</button></div>
      <div className={styles.card}><h3>{t("Konfiguration importieren","Import configuration")}</h3><p>{t("Eine vorhandene Datei für diesen Zielserver auswählen.","Choose an existing file for this destination server.")}</p><input ref={input} hidden type="file" accept=".json,application/json" disabled={operation.busy} aria-label={t("Server-Konfiguration auswählen","Choose server configuration")} onChange={e=>{const file=e.target.files?.[0];if(file)void select(file);}}/><button type="button" className={styles.button} style={{marginTop:20}} disabled={operation.busy} onClick={()=>input.current?.click()}><Upload size={15}/>{t("Datei auswählen","Choose file")}</button></div>
    </div>
    {error&&<div className={styles.error} role="alert">{error}</div>}
    {preview&&<div className={styles.card}><h3>{name}</h3><p>{t("Quellserver","Source server")}: {preview.source_guild_id} · {backupDate(preview.exported_at,locale)}</p><div className={styles.previewStats}><span>{t("Einstellungen","Settings")}<strong>{preview.row_count}</strong></span><span>{t("Tabellen","Tables")}<strong>{preview.table_count}</strong></span></div>
      {preview.source_guild_id!==guildId&&<p className={styles.notice}>{t("Diese Datei stammt von einem anderen Server. Die Einstellungen werden auf den ausgewählten Zielserver kopiert.","This file comes from another server. Its settings will be copied to the selected destination.")}</p>}
      {preview.includes_user_data&&<p>{t("Die Datei enthält Mitgliederdaten.","The file contains member data.")}</p>}
      {!!preview.missing_databases?.length&&<p className={styles.error} role="alert">{t(`${preview.missing_databases.length} unbekannte Datenbanken werden übersprungen.`,`${preview.missing_databases.length} unknown databases will be skipped.`)}</p>}
      <label className={styles.option}><DashboardToggle checked={merge} disabled={operation.busy} onChange={e=>setMerge(e.target.checked)}/><span>{t("Zusammenführen statt ersetzen","Merge instead of replace")}<small>{t("Ausgeschaltet werden die Einstellungen der importierten Module zuerst entfernt.","When off, settings of the imported modules are cleared first.")}</small></span></label>
      <details className={styles.details}><summary>{t("Enthaltene Bereiche","Included modules")}</summary><p>{(preview.modules||[]).join(" · ")}</p></details>
      <div className={styles.actions}><button type="button" className={`${styles.button} ${styles.primary}`} disabled={operation.busy} onClick={()=>setConfirm(true)}>{t("Auf Zielserver übertragen","Apply to destination server")}</button><button type="button" className={styles.button} disabled={operation.busy} onClick={()=>{setPreview(null);setPending(null);}}>{t("Abbrechen","Cancel")}</button></div>
    </div>}
    {result&&<div className={styles.success} role="status">{t(`${result.rows_written} Einstellungen in ${result.tables_written} Tabellen übertragen.`,`${result.rows_written} settings transferred across ${result.tables_written} tables.`)}{!!result.skipped?.length&&<p>{t("Übersprungen","Skipped")}: {result.skipped.join(" · ")}</p>}</div>}
    {confirm&&<BackupActionDialog title={t("Konfiguration übertragen?","Transfer configuration?")} description={t(`Zielserver: ${guildId}. ${merge?"Vorhandene Einstellungen werden zusammengeführt.":"Die importierten Moduleinstellungen werden ersetzt."}`,`Destination: ${guildId}. ${merge?"Existing settings will be merged.":"Imported module settings will be replaced."}`)} confirmLabel={t("Jetzt übertragen","Transfer now")} requireCode={false} onConfirm={restore} onClose={()=>setConfirm(false)}/>}
  </div>;
}
