"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { Button, Figures, Notice, Section, Split } from "./admin-ui";
import { BackupActionDialog, FileDrop, Option, backupDate, backupError, useBackupOperation, useBackupText } from "./admin-backup-ui";

type Preview = {exported_at: number; includes_user_data: boolean; guild_count: number; table_count: number; row_count: number; modules: string[]; global_tables: string[]; json_files?: string[]; missing_databases: string[]};
type Result = {rows_written: number; tables_written: number; safety_backup?: {name: string}; skipped?: string[]};

/** Compatibility for existing JSON exports; ZIP remains the primary file workflow. */
export function FullBackupPanel() {
  const {t,locale}=useBackupText(), operation=useBackupOperation();
  const [includeUsers,setIncludeUsers]=useState(false),[merge,setMerge]=useState(false),[includeGlobal,setIncludeGlobal]=useState(true);
  const [preview,setPreview]=useState<Preview|null>(null),[pending,setPending]=useState<unknown>(null),[name,setName]=useState("");
  const [result,setResult]=useState<Result|null>(null),[error,setError]=useState(""),[confirm,setConfirm]=useState<"export"|"import"|null>(null);
  async function select(file: File) {
    if(!operation.begin(t("JSON-Datei wird geprüft …","Checking the JSON file …")))return;
    setPreview(null);setPending(null);setResult(null);setError("");
    try {
      let parsed:unknown;try{parsed=JSON.parse(await file.text());}catch{throw new Error(t("Das ist keine gültige JSON-Datei.","This is not a valid JSON file."));}
      const answer=await api.previewFullBackup(parsed);setPreview(answer);setPending(parsed);setName(file.name);
    }catch(e){setError(backupError(e,t("Datei konnte nicht geprüft werden.","Could not check the file.")));}
    finally{operation.finish();}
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
  return (
    <div className="adm-stack" data-no-translate>
      <Split>
        <Section title={t("Konfiguration exportieren", "Export configuration")} hint={t("Einstellungen aller Server und globale Konfiguration als JSON.", "All server settings and global configuration as JSON.")} flush>
          <Option title={t("Nutzerdaten einschließen", "Include user data")} hint={t("Zum Beispiel XP und Warnungen.", "For example XP and warnings.")} checked={includeUsers} disabled={operation.busy} onChange={setIncludeUsers} />
          <div className="adm-form-end" style={{ padding: "0 18px 18px" }}><Button icon={Download} disabled={operation.busy} onClick={() => setConfirm("export")}>{t("JSON herunterladen", "Download JSON")}</Button></div>
        </Section>
        <Section title={t("JSON-Datei einlesen", "Read a JSON file")} hint={t("Du siehst den Inhalt, bevor etwas geändert wird.", "Review the contents before anything changes.")}>
          <FileDrop accept=".json,application/json" label={t("JSON auswählen", "Choose JSON")} hint={t("Auswählen oder hierher ziehen", "Choose or drop it here")} busy={operation.busy} onFile={(file) => void select(file)} />
        </Section>
      </Split>
      {error && <Notice tone="bad" title={t("Das hat nicht geklappt.", "That did not work.")}>{error}</Notice>}
      {preview && <Section title={name} hint={<>{t("Erstellt", "Created")}: {backupDate(preview.exported_at, locale)}{preview.includes_user_data && <> · {t("Enthält Nutzerdaten", "Contains user data")}</>}</>} flush>
        <Figures items={[{ label: t("Server", "Servers"), value: preview.guild_count }, { label: t("Tabellen", "Tables"), value: preview.table_count }, { label: t("Einträge", "Entries"), value: preview.row_count }]} />
        <Option title={t("Mit vorhandenen Daten zusammenführen", "Merge with existing data")} checked={merge} disabled={operation.busy} onChange={setMerge}
          hint={merge ? t("Einträge werden mit dem aktuellen Stand zusammengeführt.", "Entries are merged with the current state.") : t("Die betroffenen Tabellen werden durch die Datei ersetzt.", "Affected tables are replaced by the file.")} />
        <Option title={t("Globale Einstellungen wiederherstellen", "Restore global settings")} hint={t("Zum Beispiel Dashboard-Team, Bot-Einstellungen und Funktionsfreigaben.", "For example dashboard team, bot settings and feature flags.")} checked={includeGlobal} disabled={operation.busy} onChange={setIncludeGlobal} />
        <div className="adm-form" style={{ padding: 18 }}>
          {!!preview.missing_databases?.length && <Notice tone="warn">{t(`${preview.missing_databases.length} Datenbanken sind nicht verfügbar und werden übersprungen.`, `${preview.missing_databases.length} databases are unavailable and will be skipped.`)}</Notice>}
          <details><summary>{t("Inhalt im Detail", "Content details")}</summary><div className="adm-tags">{[...(preview.modules || []), ...(preview.global_tables || []), ...(preview.json_files || [])].map((item) => <span key={item}>{item}</span>)}</div></details>
          <div className="adm-form-end">
            <Button disabled={operation.busy} onClick={() => { setPreview(null); setPending(null); }}>{t("Abbrechen", "Cancel")}</Button>
            <Button tone="danger" disabled={operation.busy} onClick={() => setConfirm("import")}>{t("Konfiguration wiederherstellen", "Restore configuration")}</Button>
          </div>
        </div>
      </Section>}
      {result && <Notice tone="ok" title={t(`${result.rows_written} Einträge in ${result.tables_written} Tabellen geschrieben.`, `${result.rows_written} entries written across ${result.tables_written} tables.`)}>
        {result.safety_backup?.name && <p>{t("Vorheriger Stand", "Previous state")}: {result.safety_backup.name}</p>}
        {!!result.skipped?.length && <details><summary>{t(`${result.skipped.length} Einträge übersprungen`, `${result.skipped.length} entries skipped`)}</summary><p>{result.skipped.join(" · ")}</p></details>}
      </Notice>}
      {confirm && <BackupActionDialog destructive={confirm === "import"} title={confirm === "export" ? t("JSON-Konfiguration herunterladen", "Download JSON configuration") : t("Konfiguration wiederherstellen?", "Restore configuration?")}
        description={confirm === "export" ? t("Der Export enthält Einstellungen aller Server und die globale Konfiguration.", "The export contains all server settings and global configuration.") : merge ? t("Die Datei wird mit dem aktuellen Stand zusammengeführt.", "The file will be merged with the current state.") : t("Die betroffenen Tabellen werden durch die Datei ersetzt.", "Affected tables will be replaced by the file.")}
        confirmLabel={confirm === "export" ? t("Herunterladen", "Download") : t("Jetzt wiederherstellen", "Restore now")} onConfirm={perform} onClose={() => setConfirm(null)} />}
    </div>
  );
}
