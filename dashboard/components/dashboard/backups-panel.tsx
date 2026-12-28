"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, Download, Loader2, Plus, RefreshCw, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { ago } from "@/lib/admin-format";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { BackupActionDialog, BackupOperationContext, backupDate, backupError, backupSize, useBackupText } from "./admin-backup-ui";
import { UmzugPanel } from "./umzug-panel";
import { FullBackupPanel } from "./full-backup-panel";
import { AdminBackupTransfer } from "./admin-backup-transfer";
import { Button, DataTable, Empty, Field, Figures, IconButton, Notice, SearchField, Section, Segmented, Select, Skeleton, Toolbar } from "./admin-ui";

type Snapshot = { name: string; created_at: number; file_count: number; size_bytes: number };
type Overview = { snapshots: Snapshot[]; live?: {file_count: number; size_bytes: number}; scheduler_enabled: boolean; scheduler?: {interval_hours: number; keep: number; last_backup_at: number} };
type SectionId = "snapshots" | "restore" | "transfer";
type Action = { kind: "download" | "restore" | "delete"; snapshot?: Snapshot };

export function BackupsPanel({ guilds = [] }: { guilds?: Array<{id: string; name: string}> }) {
  const { t, locale } = useBackupText();
  const [section, setSection] = useState<SectionId>("snapshots"), [guildId, setGuildId] = useState(""), [query, setQuery] = useState("");
  const [data, setData] = useState<Overview|null>(null), [loading, setLoading] = useState(true), [error, setError] = useState("");
  const [notice, setNotice] = useState(""), [work, setWork] = useState(""), [action, setAction] = useState<Action|null>(null);
  const locked = useRef(false), mounted = useRef(false), loadVersion = useRef(0);
  const busy = !!work;
  const load = useCallback(async (signal?: AbortSignal) => {
    const version = ++loadVersion.current;
    if (mounted.current) setLoading(true);
    try {
      const result = await api.getBackups(signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
      if (!signal?.aborted && mounted.current && version===loadVersion.current) { setData(result); setError(""); }
    } catch (e) { if (!signal?.aborted && mounted.current && version===loadVersion.current) setError(backupError(e, "load_failed")); }
    finally { if (!signal?.aborted && mounted.current && version===loadVersion.current) setLoading(false); }
  }, []);
  useEffect(() => {
    mounted.current = true; const control = new AbortController(); void load(control.signal);
    return () => { mounted.current = false; control.abort(); };
  }, [load]);
  async function create() {
    if (locked.current) return; locked.current = true; setWork(t("Sicherung wird erstellt …", "Creating a snapshot …")); setNotice("");
    try { await api.createBackup(); toast.success(t("Sicherung erstellt.", "Snapshot created.")); await load(); }
    catch (e) { setError(backupError(e, t("Sicherung fehlgeschlagen.", "Could not create the snapshot."))); }
    finally { locked.current = false; if (mounted.current) setWork(""); }
  }
  async function perform(code: string) {
    if (!action || locked.current) throw new Error(t("Eine Aktion läuft bereits.", "An action is already running."));
    locked.current = true; setWork(t("Aktion wird ausgeführt …", "Working …")); setNotice("");
    try {
      const name = action.snapshot?.name;
      if (action.kind === "download") {
        const saved = await downloadFile(name ? `/api/bot/admin/backups/${encodeURIComponent(name)}/download` : "/api/bot/admin/backups/live/download", name ? `backup-${name}.zip` : "cloudtix-backup.zip", {"X-Dashboard-Maintenance-Totp": code});
        toast.success(t(`Gespeichert: ${saved}`, `Saved: ${saved}`));
      } else if (name && action.kind === "delete") {
        await api.deleteBackup(name); toast.success(t("Sicherung gelöscht.", "Snapshot deleted.")); await load();
      } else if (name) {
        const result = await api.restoreBackup(name, code);
        const failed = Array.isArray(result.failed) ? result.failed : [];
        if (failed.length) setNotice(t(`${result.restored} Datenbanken wiederhergestellt; ${failed.length} Fehler: ${failed.join(" · ")}`, `${result.restored} databases restored; ${failed.length} errors: ${failed.join(" · ")}`));
        else toast.success(t(`${result.restored} Datenbanken wiederhergestellt.`, `${result.restored} databases restored.`));
        await load();
      }
    } finally { locked.current = false; if (mounted.current) setWork(""); }
  }
  function showSection(id: SectionId) { setSection(id); if(id==="snapshots" && section!==id) void load(); }
  const snapshots = [...(data?.snapshots || [])].sort((a,b) => b.created_at-a.created_at);
  const visible = snapshots.filter(row => `${row.name} ${backupDate(row.created_at,locale)}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const schedule = data?.scheduler;
  const verb = action?.kind;
  return (
    <BackupOperationContext.Provider value={{ busy, claim(label) { if (locked.current) return false; locked.current = true; setWork(label); return true; }, finish() { locked.current = false; if (mounted.current) setWork(""); } }}>
      <div className="adm-stack" data-no-translate aria-busy={busy}>
        <DashboardPrimaryAction><button type="button" disabled={busy || loading} onClick={() => void create()}><Plus size={16} />{t("Sicherung erstellen", "Create snapshot")}</button></DashboardPrimaryAction>
        <Toolbar>
          <Segmented label={t("Sicherungsbereiche", "Backup sections")} value={section} onChange={showSection} options={[
            { value: "snapshots", label: t("Sicherungen", "Snapshots"), disabled: busy },
            { value: "restore", label: t("Aus Datei", "From a file"), disabled: busy },
            { value: "transfer", label: t("Einzelner Server", "Single server"), disabled: busy },
          ]} />
        </Toolbar>
        {error && <Notice tone="bad" title={error === "load_failed" ? t("Sicherungen konnten nicht geladen werden.", "Could not load backups.") : error} actions={<Button busy={loading} disabled={busy} onClick={() => void load()}>{t("Erneut laden", "Try again")}</Button>} />}
        {notice && <Notice tone="warn">{notice}</Notice>}
        {work && <div role="status"><Notice><span className="adm-actions"><Loader2 size={16} className="adm-spin" />{work}</span></Notice></div>}

        {section === "snapshots" && (!data ? loading && <Skeleton figures={3} rows={4} /> : <>
          <Figures items={[
            { label: t("Letzte Sicherung", "Latest snapshot"), value: snapshots[0] ? ago(snapshots[0].created_at) : "—", note: snapshots[0] ? backupDate(snapshots[0].created_at, locale) : t("Noch keine vorhanden", "None yet"), tone: snapshots[0] ? undefined : "warn" },
            { label: t("Automatik", "Automatic"), value: data.scheduler_enabled ? t("An", "On") : t("Aus", "Off"), tone: data.scheduler_enabled ? undefined : "warn", note: data.scheduler_enabled && schedule ? t(`Alle ${schedule.interval_hours} Std., behält ${schedule.keep}`, `Every ${schedule.interval_hours} h, keeps ${schedule.keep}`) : undefined },
            { label: t("Aktueller Datenbestand", "Current data"), value: data.live ? backupSize(data.live.size_bytes, locale) : "—", note: data.live ? t(`${data.live.file_count} Dateien`, `${data.live.file_count} files`) : undefined },
          ]} />
          <Section title={t("Wiederherstellungspunkte", "Restore points")} flush hint={t("Sie liegen auf der Installation. Lade für die externe Aufbewahrung eine Kopie herunter.", "They are stored on the installation. Download a copy to keep elsewhere.")}
            actions={<>{snapshots.length > 6 && <SearchField value={query} onChange={setQuery} placeholder={t("Sicherung suchen", "Search snapshots")} />}
              <Button icon={Archive} disabled={busy} onClick={() => setAction({ kind: "download" })}>{t("Aktuellen Stand laden", "Download current state")}</Button>
              <IconButton icon={RefreshCw} label={t("Sicherungen aktualisieren", "Refresh snapshots")} busy={loading} disabled={busy} onClick={() => void load()} /></>}>
            {visible.length ? <DataTable label={t("Wiederherstellungspunkte", "Restore points")} rows={visible} rowKey={(row) => row.name} columns={[
              { id: "time", label: t("Zeitpunkt", "Created"), cell: (row) => <span className="adm-person"><span><b>{backupDate(row.created_at, locale)}</b><small className="adm-code">{row.name}</small></span></span> },
              { id: "files", label: t("Dateien", "Files"), align: "end", cell: (row) => row.file_count },
              { id: "size", label: t("Größe", "Size"), align: "end", cell: (row) => backupSize(row.size_bytes, locale) },
              { id: "actions", label: t("Aktionen", "Actions"), hideLabel: true, align: "end", cell: (row) => <span className="adm-actions" style={{ justifyContent: "flex-end" }}>
                <Button icon={RotateCcw} disabled={busy} onClick={() => setAction({ kind: "restore", snapshot: row })}>{t("Wiederherstellen", "Restore")}</Button>
                <IconButton icon={Download} label={t(`${row.name} herunterladen`, `Download ${row.name}`)} disabled={busy} onClick={() => setAction({ kind: "download", snapshot: row })} />
                <IconButton icon={Trash2} tone="danger" label={t(`${row.name} löschen`, `Delete ${row.name}`)} disabled={busy} onClick={() => setAction({ kind: "delete", snapshot: row })} />
              </span> },
            ]} /> : <Empty title={query ? t("Keine passende Sicherung gefunden.", "No matching snapshots.") : t("Noch keine Sicherung", "No snapshots yet")} />}
          </Section>
        </>)}

        {section === "restore" && <>
          <UmzugPanel />
          <details><summary>{t("Ältere JSON-Konfiguration", "Legacy JSON configuration")}</summary><FullBackupPanel /></details>
        </>}

        {section === "transfer" && <>
          <Section><Field label={t("Server", "Server")}><Select literal value={guildId} disabled={busy} onChange={setGuildId} placeholder={t("Server auswählen", "Choose a server")} options={guilds.map((guild) => ({ value: String(guild.id), label: guild.name }))} /></Field></Section>
          {guildId && <AdminBackupTransfer key={guildId} guildId={guildId} />}
        </>}

        {action && <BackupActionDialog destructive={verb !== "download"} requireCode={verb !== "delete"} onConfirm={perform} onClose={() => setAction(null)}
          title={verb === "delete" ? t("Sicherung löschen?", "Delete snapshot?") : verb === "restore" ? t("Sicherung wiederherstellen?", "Restore snapshot?") : t("Archiv herunterladen", "Download archive")}
          description={verb === "delete" ? t(`„${action.snapshot?.name}“ wird entfernt. Der aktuelle Datenbestand bleibt erhalten.`, `“${action.snapshot?.name}” will be removed. Current data is preserved.`)
            : verb === "restore" ? t(`„${action.snapshot?.name}“ ersetzt den aktuellen Datenbestand. Zuvor wird ein Sicherheitsstand angelegt.`, `“${action.snapshot?.name}” replaces the current data. A safety snapshot is created first.`)
              : action.snapshot ? t(`Gespeicherte Sicherung: ${action.snapshot.name}`, `Saved snapshot: ${action.snapshot.name}`) : t("Daten und Dateien der Installation als vollständiges ZIP-Archiv herunterladen.", "Download the installation’s data and files as a complete ZIP archive.")}
          confirmLabel={verb === "delete" ? t("Sicherung löschen", "Delete snapshot") : verb === "restore" ? t("Jetzt wiederherstellen", "Restore now") : t("Herunterladen", "Download")} />}
      </div>
    </BackupOperationContext.Provider>
  );
}
