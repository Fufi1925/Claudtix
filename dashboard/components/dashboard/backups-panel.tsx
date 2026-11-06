"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Archive, Clock3, Database, Download, HardDrive, Loader2, Plus, RefreshCw, RotateCcw, Search, Server, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { downloadFile } from "@/lib/utils";
import { WebsiteSelect } from "@/components/ui/website-select";
import { DashboardPrimaryAction } from "./dashboard-page-header";
import { BackupActionDialog, BackupOperationContext, backupDate, backupError, backupSize, useBackupText } from "./admin-backup-ui";
import { UmzugPanel } from "./umzug-panel";
import { FullBackupPanel } from "./full-backup-panel";
import { AdminBackupTransfer } from "./admin-backup-transfer";
import styles from "./admin-backups.module.css";

type Snapshot = { name: string; created_at: number; file_count: number; size_bytes: number };
type Overview = { snapshots: Snapshot[]; live?: {file_count: number; size_bytes: number}; scheduler_enabled: boolean; scheduler?: {interval_hours: number; keep: number; last_backup_at: number} };
type Action = { kind: "download" | "restore" | "delete"; snapshot?: Snapshot };

export function BackupsPanel({ guilds = [] }: { guilds?: Array<{id: string; name: string}> }) {
  const { t, locale } = useBackupText();
  const [section, setSection] = useState("snapshots"), [guildId, setGuildId] = useState(""), [query, setQuery] = useState("");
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
  function showSection(id: string) { setSection(id); if(id==="snapshots" && section!==id) void load(); }
  const snapshots = [...(data?.snapshots || [])].sort((a,b) => b.created_at-a.created_at);
  const visible = snapshots.filter(row => `${row.name} ${backupDate(row.created_at,locale)}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const schedule = data?.scheduler;
  const tabs = [
    {id:"snapshots", name:t("Sicherungen", "Snapshots"), icon:Database},
    {id:"restore", name:t("Datei wiederherstellen", "Restore a file"), icon:Upload},
    {id:"transfer", name:t("Server übertragen", "Transfer a server"), icon:Server},
  ];
  return <BackupOperationContext.Provider value={{busy, claim(label) { if (locked.current) return false; locked.current=true; setWork(label); return true; }, finish() { locked.current=false; if(mounted.current) setWork(""); }}}><section className={styles.root} data-no-translate="true" aria-busy={busy}>
    <div className={styles.toolbar}>
      <div className={styles.tabs} role="tablist" aria-label={t("Sicherungsbereiche", "Backup sections")}>
        {tabs.map(({id,name,icon:Icon},index) => <button type="button" key={id} id={`backup-tab-${id}`} role="tab" aria-selected={section===id} aria-controls={`backup-view-${id}`} tabIndex={section===id?0:-1} disabled={busy} onClick={() => showSection(id)} onKeyDown={event => {
          if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key) || busy) return;
          event.preventDefault(); const next = event.key==="Home"?0:event.key==="End"?tabs.length-1:(index+(event.key==="ArrowRight"?1:tabs.length-1))%tabs.length;
          showSection(tabs[next].id); document.getElementById(`backup-tab-${tabs[next].id}`)?.focus();
        }}><Icon size={15}/>{name}</button>)}
      </div>
      <div className={styles.actions}><button type="button" className={styles.button} disabled={busy} onClick={() => setAction({kind:"download"})}><Archive size={15}/>{t("Archiv herunterladen", "Download archive")}</button><DashboardPrimaryAction><button type="button" className={`${styles.button} ${styles.primary}`} disabled={busy || loading} onClick={() => void create()}><Plus size={15}/>{t("Sicherung erstellen", "Create snapshot")}</button></DashboardPrimaryAction></div>
    </div>
    {error && <div className={styles.error} role="alert">{error==="load_failed"?t("Sicherungen konnten nicht geladen werden.", "Could not load backups."):error} <button type="button" className={styles.button} disabled={busy||loading} onClick={() => void load()}>{t("Erneut laden", "Try again")}</button></div>}
    {notice && <div className={styles.notice} role="alert">{notice}</div>}
    {work && <div className={styles.notice} role="status"><Loader2 size={15} className={styles.spin}/> {work}</div>}
    {section==="snapshots" && <div id="backup-view-snapshots" role="tabpanel" aria-labelledby="backup-tab-snapshots" className={styles.stack}>
      {!data && loading ? <div className={styles.empty} role="status"><Loader2 size={20} className={styles.spin}/>{t("Sicherungen werden geladen …", "Loading snapshots …")}</div> : data && <>
        <div className={styles.stats}>
          <div className={styles.stat}><span><Database size={15}/>{t("Gespeicherte Sicherungen", "Saved snapshots")}</span><strong>{snapshots.length}</strong><small>{snapshots[0]?t(`Zuletzt: ${backupDate(snapshots[0].created_at,locale)}`, `Latest: ${backupDate(snapshots[0].created_at,locale)}`):t("Noch kein Wiederherstellungspunkt.", "No restore point yet.")}</small></div>
          <div className={styles.stat}><span><Clock3 size={15}/>{t("Automatische Sicherung", "Automatic snapshots")}</span><strong>{data.scheduler_enabled?t("Aktiv", "Enabled"):t("Aus", "Off")}</strong><small>{data.scheduler_enabled&&schedule?t(`Alle ${schedule.interval_hours} h · Aufbewahrung: ${schedule.keep}`, `Every ${schedule.interval_hours} h · keep ${schedule.keep}`):t("Manuelle Sicherungen sind möglich.", "You can create snapshots manually.")}</small></div>
          <div className={styles.stat}><span><HardDrive size={15}/>{t("Erfasste Datenbankdateien", "Detected database files")}</span><strong>{data.live?.file_count ?? "—"}</strong><small>{data.live?backupSize(data.live.size_bytes,locale):t("Keine Größenangabe verfügbar.", "Size unavailable.")}</small></div>
        </div>
        <div className={styles.card}>
          <div className={styles.sectionHead}><div><h2>{t("Wiederherstellungspunkte", "Restore points")}</h2><p>{t("Gespeicherte Stände herunterladen oder bei Bedarf wiederherstellen.", "Download a saved state or restore it when needed.")}</p></div><div className={styles.actions}>{snapshots.length>0&&<label className={styles.search}><Search size={15}/><input aria-label={t("Sicherung suchen", "Search snapshots")} placeholder={t("Suchen …", "Search …")} value={query} onChange={e => setQuery(e.target.value)}/></label>}<button type="button" className={`${styles.button} ${styles.iconButton}`} aria-label={t("Sicherungen aktualisieren", "Refresh snapshots")} disabled={busy||loading} onClick={() => void load()}><RefreshCw size={15} className={loading?styles.spin:undefined}/></button></div></div>
          {visible.length ? <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>{t("Zeitpunkt", "Created")}</th><th>{t("Inhalt", "Contents")}</th><th>{t("Aktionen", "Actions")}</th></tr></thead><tbody>{visible.map(row => <tr key={row.name}><td><strong>{backupDate(row.created_at,locale)}</strong><code>{row.name}</code></td><td>{row.file_count} {t("Dateien", "files")}<br/><small className={styles.muted}>{backupSize(row.size_bytes,locale)}</small></td><td><div className={styles.rowActions}><button type="button" className={styles.button} disabled={busy} onClick={() => setAction({kind:"restore",snapshot:row})}><RotateCcw size={14}/>{t("Wiederherstellen", "Restore")}</button><button type="button" className={`${styles.button} ${styles.iconButton}`} disabled={busy} aria-label={t(`${row.name} herunterladen`, `Download ${row.name}`)} onClick={() => setAction({kind:"download",snapshot:row})}><Download size={15}/></button><button type="button" className={`${styles.button} ${styles.iconButton}`} disabled={busy} aria-label={t(`${row.name} löschen`, `Delete ${row.name}`)} onClick={() => setAction({kind:"delete",snapshot:row})}><Trash2 size={15}/></button></div></td></tr>)}</tbody></table></div>:<div className={styles.empty}>{query?t("Keine passende Sicherung gefunden.", "No matching snapshots."):t("Noch keine Sicherung vorhanden. Erstelle den ersten Wiederherstellungspunkt über „Sicherung erstellen“.", "No snapshots yet. Use Create snapshot to save your first restore point.")}</div>}
        </div>
        <p className={styles.muted}>{t("Diese Sicherungen liegen auf der Installation. Lade für die externe Aufbewahrung eine Kopie herunter.", "These snapshots are stored on the installation. Download a copy for storage elsewhere.")}{data.scheduler_enabled&&!!schedule?.last_backup_at&&<> · {t("Letzte Automatik", "Last automatic snapshot")}: {backupDate(schedule.last_backup_at,locale)}</>}</p>
      </>}
    </div>}
    {section==="restore" && <div id="backup-view-restore" role="tabpanel" aria-labelledby="backup-tab-restore" className={styles.stack}>
      <UmzugPanel/>
      <details className={styles.details}><summary>{t("Ältere JSON-Konfiguration · weitere Optionen", "Legacy JSON configuration · more options")}</summary><div><FullBackupPanel/></div></details>
    </div>}
    {section==="transfer" && <div id="backup-view-transfer" role="tabpanel" aria-labelledby="backup-tab-transfer" className={styles.stack}>
      <div className={styles.card}><h2>{t("Einzelnen Server übertragen", "Transfer one server")}</h2><p>{t("Eine Server-Konfiguration exportieren oder auf den ausgewählten Server übertragen.", "Export one server’s configuration or import it into the selected server.")}</p><label className={styles.field}>{t("Zielserver", "Destination server")}<WebsiteSelect aria-label={t("Zielserver", "Destination server")} value={guildId} disabled={busy} onChange={e => setGuildId(e.target.value)}><option value="">{t("Server auswählen", "Choose a server")}</option>{guilds.map(g => <option key={g.id} value={String(g.id)}>{g.name}</option>)}</WebsiteSelect></label></div>
      {guildId?<AdminBackupTransfer key={guildId} guildId={guildId}/>:<div className={styles.empty}>{t("Wähle einen Server für Export oder Import.", "Choose a server to export or import its configuration.")}</div>}
    </div>}
    {action && <BackupActionDialog title={action.kind==="delete"?t("Sicherung löschen?", "Delete snapshot?"):action.kind==="restore"?t("Sicherung wiederherstellen?", "Restore snapshot?"):t("Archiv herunterladen", "Download archive")} description={action.kind==="delete"?t(`„${action.snapshot?.name}“ wird entfernt. Der aktuelle Datenbestand bleibt erhalten.`, `“${action.snapshot?.name}” will be removed. Current data is preserved.`):action.kind==="restore"?t(`„${action.snapshot?.name}“ ersetzt den aktuellen Datenbestand. Zuvor wird ein Sicherheitsstand angelegt.`, `“${action.snapshot?.name}” replaces the current data. A safety snapshot is created first.`):action.snapshot?t(`Gespeicherte Sicherung: ${action.snapshot.name}`, `Saved snapshot: ${action.snapshot.name}`):t("Daten und Dateien der Installation als vollständiges ZIP-Archiv herunterladen.", "Download the installation’s data and files as a complete ZIP archive.")} confirmLabel={action.kind==="delete"?t("Sicherung löschen", "Delete snapshot"):action.kind==="restore"?t("Jetzt wiederherstellen", "Restore now"):t("Herunterladen", "Download")} requireCode={action.kind!=="delete"} onConfirm={perform} onClose={() => setAction(null)}/>}
  </section></BackupOperationContext.Provider>;
}
