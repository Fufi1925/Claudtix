"use client";

import { useState } from "react";
import { Button, Figures, Notice, Row, Rows, Section } from "./admin-ui";
import { BackupActionDialog, FileDrop, archiveRequest, backupError, backupSize, useBackupOperation, useBackupText } from "./admin-backup-ui";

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
  async function select(file: File) {
    if (!operation.begin(t("Archiv wird geprüft …", "Checking the archive …"))) return;
    setError(""); setPreview(null); setResult(null); setFile(null);
    try {
      const answer = await archiveRequest<ArchivePreview>("pruefen", {method:"POST", headers:{"Content-Type":"application/zip"}, body:file});
      setFile(file); setPreview(answer);
    } catch(e) { setError(backupError(e,t("Das Archiv konnte nicht geprüft werden.", "Could not check the archive."))); }
    finally { operation.finish(); }
  }
  async function restore(code: string) {
    if (!file || !preview?.vollstaendig) throw new Error(t("Prüfe zuerst ein vollständiges Archiv.", "Check a complete archive first."));
    if (!operation.begin(t("Archiv wird wiederhergestellt …", "Restoring the archive …"))) throw new Error(t("Eine Aktion läuft bereits.", "An action is already running."));
    try {
      const answer = await archiveRequest<ArchiveResult>("einspielen", {method:"POST",headers:{"Content-Type":"application/zip","X-Dashboard-Maintenance-Totp":code},body:file});
      setResult(answer); setFile(null); setPreview(null); setError("");
    } finally { operation.finish(); }
  }
  return (
    <Section title={t("ZIP-Archiv wiederherstellen", "Restore a ZIP archive")} hint={t("Der Inhalt wird geprüft, bevor etwas ersetzt wird.", "The contents are checked before anything is replaced.")}>
      <div className="adm-form" data-no-translate>
        <FileDrop accept=".zip,application/zip" label={t("ZIP-Datei auswählen", "Choose ZIP file")} name={file?.name} busy={operation.busy} onFile={(selected) => void select(selected)}
          hint={file ? backupSize(file.size, locale) : t("Auswählen oder hierher ziehen", "Choose or drop it here")} />
        {error && <Notice tone="bad" title={t("Das hat nicht geklappt.", "That did not work.")}>{error}</Notice>}
        {preview && <>
          <Notice tone={preview.vollstaendig ? "ok" : "bad"} title={preview.vollstaendig ? t("Archiv vollständig geprüft", "Archive fully checked") : t("Archiv nicht zur Wiederherstellung freigegeben", "Archive not cleared for restore")}>
            {!preview.vollstaendig && t("Der vollständige Integritätsnachweis fehlt.", "The complete integrity proof is missing.")}
            {!!preview.abgelehnt?.length && <p>{t(`${preview.abgelehnt.length} Einträge wurden vom Server abgelehnt.`, `${preview.abgelehnt.length} entries were rejected by the server.`)}</p>}
          </Notice>
          <Figures items={[
            { label: t("Dateien", "Files"), value: preview.datei_anzahl },
            { label: t("Werden ersetzt", "Will be replaced"), value: preview.ueberschreibt_anzahl, tone: preview.ueberschreibt_anzahl ? "warn" : undefined },
            { label: t("Größe", "Size"), value: backupSize(preview.bytes_gesamt, locale), note: preview.erstellt_am_text },
          ]} />
          <details><summary>{t("Enthaltene Dateien", "Included files")}</summary><div className="adm-scroll"><Rows>{(preview.dateien || []).map((row) => <Row key={row.pfad} title={<span className="adm-code">{row.pfad}</span>} trailing={backupSize(row.bytes, locale)} />)}</Rows></div></details>
          <div className="adm-form-end">
            <p className="adm-small adm-muted" style={{ flex: "1 1 220px" }}>{t("Danach muss der Main-Bot neu starten.", "Restart the main bot afterwards.")}</p>
            <Button disabled={operation.busy} onClick={() => { setFile(null); setPreview(null); }}>{t("Abbrechen", "Cancel")}</Button>
            <Button tone="danger" disabled={operation.busy || !preview.vollstaendig} onClick={() => setConfirm(true)}>{t("Archiv wiederherstellen", "Restore archive")}</Button>
          </div>
        </>}
        {result && <Notice tone={result.fehlgeschlagen?.length ? "bad" : "ok"} title={t(`${result.geschrieben} Dateien wiederhergestellt`, `${result.geschrieben} files restored`)}>
          {result.sicherung && <p>{t("Vorheriger Stand", "Previous state")}: {result.sicherung}</p>}
          {!!result.fehlgeschlagen?.length && <p>{t("Fehlgeschlagen", "Failed")}: {result.fehlgeschlagen.join(" · ")}</p>}
          <p>{t("Starte jetzt den Main-Bot auf deinem Hosting-Server neu.", "Restart the main bot on your hosting server now.")}</p>
        </Notice>}
      </div>
      {confirm && <BackupActionDialog destructive title={t("Archiv wiederherstellen?", "Restore archive?")} description={t(`${file?.name}: ${preview?.ueberschreibt_anzahl} vorhandene Dateien werden ersetzt. Anschließend den Main-Bot neu starten.`, `${file?.name}: ${preview?.ueberschreibt_anzahl} existing files will be replaced. Restart the main bot afterwards.`)} confirmLabel={t("Jetzt wiederherstellen", "Restore now")} onConfirm={restore} onClose={() => setConfirm(false)} />}
    </Section>
  );
}
