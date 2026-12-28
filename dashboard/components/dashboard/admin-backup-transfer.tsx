"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { Button, Figures, Notice, Section, Split } from "./admin-ui";
import { BackupActionDialog, FileDrop, Option, backupDate, backupError, useBackupOperation, useBackupText } from "./admin-backup-ui";

type Preview = {source_guild_id: string; exported_at: number; includes_user_data: boolean; row_count: number; table_count: number; modules: string[]; missing_databases: string[]};
type Result = {rows_written: number; tables_written: number; skipped?: string[]};

/** Admin-only presentation; the server dashboard keeps its existing transfer panel. */
export function AdminBackupTransfer({guildId}:{guildId:string}) {
  const {t,locale}=useBackupText(),operation=useBackupOperation();
  const [includeUsers,setIncludeUsers]=useState(false),[merge,setMerge]=useState(false),[preview,setPreview]=useState<Preview|null>(null),[pending,setPending]=useState<unknown>(null);
  const [name,setName]=useState(""),[error,setError]=useState(""),[result,setResult]=useState<Result|null>(null),[confirm,setConfirm]=useState(false);
  async function exportConfig() {
    if(!operation.begin(t("Server-Konfiguration wird exportiert …","Exporting server configuration …")))return;
    setError("");try{await downloadFile(`/api/bot/guilds/${encodeURIComponent(guildId)}/config/export?include_user_data=${includeUsers}`,`config-${guildId}.json`);}catch(e){setError(backupError(e,t("Export fehlgeschlagen.","Export failed.")));}finally{operation.finish();}
  }
  async function select(file:File) {
    if(!operation.begin(t("Server-Konfiguration wird geprüft …","Checking server configuration …")))return;
    setPreview(null);setPending(null);setResult(null);setError("");
    try {let parsed:unknown;try{parsed=JSON.parse(await file.text());}catch{throw new Error(t("Das ist keine gültige JSON-Datei.","This is not a valid JSON file."));}const answer=await api.previewConfig(guildId,parsed);setPreview(answer);setPending(parsed);setName(file.name);}catch(e){setError(backupError(e,t("Datei konnte nicht geprüft werden.","Could not check the file.")));}finally{operation.finish();}
  }
  async function restore() {
    if(!pending||!preview||!operation.begin(t("Server-Konfiguration wird übertragen …","Transferring server configuration …")))throw new Error(t("Die Übertragung kann gerade nicht gestartet werden.","The transfer cannot be started right now."));
    try {const answer=await api.importConfig(guildId,pending,merge);setResult(answer);setPending(null);setPreview(null);}finally{operation.finish();}
  }
  return (
    <div className="adm-stack" data-no-translate>
      <Split>
        <Section title={t("Exportieren", "Export")} hint={t("Einstellungen dieses Servers als JSON.", "This server’s settings as JSON.")} flush>
          <Option title={t("Mitgliederdaten einschließen", "Include member data")} hint={t("Für eine Kopie auf einen anderen Server ausgeschaltet lassen.", "Leave this off when copying to another server.")} checked={includeUsers} disabled={operation.busy} onChange={setIncludeUsers} />
          <div className="adm-form-end" style={{ padding: "0 18px 18px" }}><Button icon={Download} disabled={operation.busy} onClick={() => void exportConfig()}>{t("Konfiguration herunterladen", "Download configuration")}</Button></div>
        </Section>
        <Section title={t("Importieren", "Import")} hint={t("Du siehst den Inhalt, bevor etwas geändert wird.", "Review the contents before anything changes.")}>
          <FileDrop accept=".json,application/json" label={t("Server-Konfiguration auswählen", "Choose server configuration")} hint={t("Auswählen oder hierher ziehen", "Choose or drop it here")} busy={operation.busy} onFile={(file) => void select(file)} />
        </Section>
      </Split>
      {error && <Notice tone="bad" title={t("Das hat nicht geklappt.", "That did not work.")}>{error}</Notice>}
      {preview && <Section title={name} hint={<>{t("Quellserver", "Source server")}: {preview.source_guild_id} · {backupDate(preview.exported_at, locale)}{preview.includes_user_data && <> · {t("Enthält Mitgliederdaten", "Contains member data")}</>}</>} flush>
        <Figures items={[{ label: t("Einstellungen", "Settings"), value: preview.row_count }, { label: t("Tabellen", "Tables"), value: preview.table_count }]} />
        <Option title={t("Zusammenführen statt ersetzen", "Merge instead of replace")} hint={t("Ausgeschaltet werden die Einstellungen der importierten Module zuerst entfernt.", "When off, settings of the imported modules are cleared first.")} checked={merge} disabled={operation.busy} onChange={setMerge} />
        <div className="adm-form" style={{ padding: 18 }}>
          {preview.source_guild_id !== guildId && <Notice tone="warn">{t("Diese Datei stammt von einem anderen Server. Ihre Einstellungen werden auf den gewählten Zielserver kopiert.", "This file comes from another server. Its settings will be copied to the selected destination.")}</Notice>}
          {!!preview.missing_databases?.length && <Notice tone="warn">{t(`${preview.missing_databases.length} unbekannte Datenbanken werden übersprungen.`, `${preview.missing_databases.length} unknown databases will be skipped.`)}</Notice>}
          <details><summary>{t("Enthaltene Bereiche", "Included modules")}</summary><div className="adm-tags">{(preview.modules || []).map((item) => <span key={item}>{item}</span>)}</div></details>
          <div className="adm-form-end">
            <Button disabled={operation.busy} onClick={() => { setPreview(null); setPending(null); }}>{t("Abbrechen", "Cancel")}</Button>
            <Button tone="danger" disabled={operation.busy} onClick={() => setConfirm(true)}>{t("Auf Zielserver übertragen", "Apply to destination server")}</Button>
          </div>
        </div>
      </Section>}
      {result && <Notice tone="ok" title={t(`${result.rows_written} Einstellungen in ${result.tables_written} Tabellen übertragen.`, `${result.rows_written} settings transferred across ${result.tables_written} tables.`)}>{!!result.skipped?.length && <p>{t("Übersprungen", "Skipped")}: {result.skipped.join(" · ")}</p>}</Notice>}
      {confirm && <BackupActionDialog destructive title={t("Konfiguration übertragen?", "Transfer configuration?")} description={t(`Zielserver: ${guildId}. ${merge ? "Vorhandene Einstellungen werden zusammengeführt." : "Die importierten Moduleinstellungen werden ersetzt."}`, `Destination: ${guildId}. ${merge ? "Existing settings will be merged." : "Imported module settings will be replaced."}`)} confirmLabel={t("Jetzt übertragen", "Transfer now")} requireCode={false} onConfirm={restore} onClose={() => setConfirm(false)} />}
    </div>
  );
}
