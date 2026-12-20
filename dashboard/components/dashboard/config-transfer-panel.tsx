"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Download,
  FileJson,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { WebsiteSelect } from "@/components/ui/website-select";
import { AnimatedCollapse } from "@/components/ui/animated-collapse";
import { useDashboardConfirmation } from "./dashboard-confirmation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import styles from "./config-transfer.module.css";

type Group = {
  id: string;
  label: string;
  rows: number;
  personal?: boolean;
  fields: Array<{ key: string; label: string; required?: boolean }>;
};
type Selection = Record<string, string[]>;
type FileItem = { id: string; label: string; created_at: number; code: string | null; bytes: number };
type Reference = {
  id: string;
  name: string;
  kind: "channels" | "roles";
  type?: number | null;
  category?: string;
  contexts: string[];
  target_id: string | null;
  method: string;
};
type Plan = {
  references: Reference[];
  targets: {
    channels: Array<{ id: string; name: string; type: number; category?: string }>;
    roles: Array<{ id: string; name: string }>;
  };
  ai_state: string;
  notice: string;
};
type Flow =
  | "export-loading"
  | "export-select"
  | "export-code"
  | "export-ready"
  | "import-source"
  | "import-select"
  | "import-map"
  | "result"
  | "deleted"
  | null;
const all = (groups: Group[]): Selection =>
  Object.fromEntries(groups.map((group) => [group.id, group.fields.map((field) => field.key)]));

function TransferDialog({
  title,
  busy,
  loadingSettings,
  onClose,
  children,
  footer,
}: {
  title: string;
  busy: boolean;
  loadingSettings: boolean;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const en = useLanguage().language === "en";
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current,
      previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
    dialog?.querySelector<HTMLElement>("." + styles.body)?.scrollTo({ top: 0 });
  }, [title]);
  return createPortal(
    <dialog
      ref={ref}
      className={`${styles.dialog} ct-user-dashboard`}
      data-user-dashboard="true"
      aria-labelledby="transfer-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
    >
      <header>
        <div>
          <p>{en ? "CLOUDTIX / SETTINGS" : "CLOUDTIX / KONFIGURATION"}</p>
          <h2 id="transfer-dialog-title" tabIndex={-1}>
            {title}
          </h2>
        </div>
        <button
          type="button"
          aria-label={en ? "Close dialog" : "Dialog schließen"}
          disabled={busy}
          onClick={onClose}
        >
          <X size={19} />
        </button>
      </header>
      <div className={styles.body}>{children}</div>
      {!loadingSettings && (
        <footer>
          {busy && (
            <span role="status">
              <Loader2 size={15} className="animate-spin" /> {en ? "Working…" : "Wird verarbeitet …"}
            </span>
          )}
          <div className={styles.actions}>{footer}</div>
        </footer>
      )}
    </dialog>,
    document.body,
  );
}

function SettingsSelection({
  groups,
  value,
  onChange,
  disabled,
}: {
  groups: Group[];
  value: Selection;
  onChange: (value: Selection) => void;
  disabled: boolean;
}) {
  const en = useLanguage().language === "en";
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={styles.groups}>
      <div className={styles.actions}>
        <button type="button" disabled={disabled} onClick={() => onChange(all(groups))}>
          {en ? "Select all" : "Alle auswählen"}
        </button>
        <button type="button" disabled={disabled} onClick={() => onChange({})}>
          {en ? "Deselect all" : "Alle abwählen"}
        </button>
      </div>
      <button
        type="button"
        className={`${styles.expand} ct-collapse-trigger`}
        aria-expanded={expanded}
        aria-controls="transfer-setting-fields"
        onClick={() => setExpanded((current) => !current)}
      >
        <span>{en ? "Expand and select individual settings" : "Erweitern · einzelne Einstellungen auswählen"}</span>
        <ChevronDown size={16} className={expanded ? "rotate-180" : ""} />
      </button>
      <div id="transfer-setting-fields" className={styles.groupList}>
        {groups.map((group) => (
          <article key={group.id} className={styles.group}>
            <label className={styles.switch}>
              <span>
                <strong>{group.label}</strong>
                <small>
                  {group.personal ? (en ? "Member data · " : "Mitgliederdaten · ") : ""}
                  {group.fields.length} {en ? "settings" : "Einstellungen"} · {group.rows}{" "}
                  {en ? "entries" : "Einträge"}
                </small>
              </span>
              <span>{value[group.id] ? (en ? "Yes" : "Ja") : en ? "No" : "Nein"}</span>
              <DashboardToggle
                aria-label={en ? `Include ${group.label}` : `${group.label} übernehmen`}
                checked={Boolean(value[group.id])}
                disabled={disabled}
                onChange={(event) => {
                  const next = { ...value };
                  if (event.target.checked) next[group.id] = group.fields.map((field) => field.key);
                  else delete next[group.id];
                  onChange(next);
                }}
              />
            </label>
            <AnimatedCollapse
              open={expanded && Boolean(value[group.id])}
              id={`transfer-fields-${group.id.replace(/[^a-zA-Z0-9]/g, "-")}`}
            >
              <fieldset disabled={disabled || !expanded} className={styles.fields}>
                {group.fields.map((field) => (
                  <label key={field.key} className={styles.switch}>
                    <span>
                      {field.label}
                      {field.required && (
                        <small>{en ? "Required for mapping" : "Für die Zuordnung erforderlich"}</small>
                      )}
                    </span>
                    <DashboardToggle
                      aria-label={`${group.label}: ${field.label}`}
                      checked={value[group.id]?.includes(field.key) ?? false}
                      disabled={field.required || disabled}
                      onChange={(event) => {
                        const next = { ...value };
                        const selected = event.target.checked
                          ? [...new Set([...(next[group.id] || []), field.key])]
                          : (next[group.id] || []).filter((key) => key !== field.key);
                        if (
                          !selected.length ||
                          (group.fields.some((item) => !item.required) &&
                            selected.every((key) => group.fields.find((item) => item.key === key)?.required))
                        )
                          delete next[group.id];
                        else next[group.id] = selected;
                        onChange(next);
                      }}
                    />
                  </label>
                ))}
              </fieldset>
            </AnimatedCollapse>
          </article>
        ))}
      </div>
      {!groups.length && (
        <p className={styles.muted}>
          {en ? "There are no settings to transfer yet." : "Noch keine übertragbaren Einstellungen vorhanden."}
        </p>
      )}
      <span className={styles.muted}>
        {Object.keys(value).length} {en ? "sections selected" : "Bereiche ausgewählt"}
      </span>
    </div>
  );
}

export function ConfigTransferPanel({ guildId, guildName }: { guildId: string; guildName?: string }) {
  const { language } = useLanguage();
  const en = language === "en";
  const confirm = useDashboardConfirmation();
  const [flow, setFlow] = useState<Flow>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState<FileItem[]>([]);
  const [libraryError, setLibraryError] = useState("");
  const [groups, setGroups] = useState<Group[]>([]);
  const [selection, setSelection] = useState<Selection>({});
  const [users, setUsers] = useState(false);
  const [withCode, setWithCode] = useState(false);
  const [name, setName] = useState(guildName || (en ? "Server configuration" : "Server-Konfiguration"));
  const [created, setCreated] = useState<FileItem | null>(null);
  const [code, setCode] = useState("");
  const [source, setSource] = useState<any>(null);
  const [autoAi, setAutoAi] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [result, setResult] = useState<any>(null);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const catalogPreview = useRef<{ guildId: string; promise: Promise<Group[]>; expires: number } | null>(null);
  const getExportGroups = useCallback(
    (includeUsers = false) => {
      if (includeUsers) return api.getTransferCatalog(guildId, true).then((data) => data.groups as Group[]);
      const cached = catalogPreview.current;
      if (cached?.guildId === guildId && cached.expires > Date.now()) return cached.promise;
      const promise = api.getTransferCatalog(guildId, false).then((data) => data.groups as Group[]);
      const entry = { guildId, promise, expires: Infinity };
      catalogPreview.current = entry;
      void promise.then(
        () => {
          entry.expires = Date.now() + 20_000;
        },
        () => {
          if (catalogPreview.current === entry) catalogPreview.current = null;
        },
      );
      return promise;
    },
    [guildId],
  );
  const alive = useRef(true),
    acting = useRef(false),
    generation = useRef(0),
    requestId = useRef("");
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      generation.current++;
    };
  }, []);
  const refresh = useCallback(async () => {
    setLoadingLibrary(true);
    try {
      const data = await api.getTransferLibrary(guildId);
      if (alive.current) {
        setFiles(data.files);
        setLibraryError("");
      }
    } catch (err: any) {
      if (alive.current)
        setLibraryError(
          err?.rawDetail === "Not Found"
            ? en
              ? "Restart the main bot with the current startup package to export or import."
              : "Für Export / Import bitte den Hauptbot mit dem aktuellen Startpaket neu starten."
            : err.message || (en ? "Couldn’t load files." : "Dateien konnten nicht geladen werden."),
        );
    } finally {
      if (alive.current) setLoadingLibrary(false);
    }
  }, [guildId, en]);
  useEffect(() => {
    void refresh();
    void getExportGroups().catch(() => {});
  }, [refresh, getExportGroups]);
  const run = async (work: () => Promise<any>, done: (value: any) => void) => {
    if (acting.current) return;
    acting.current = true;
    const id = ++generation.current;
    setBusy(true);
    setError("");
    try {
      const value = await work();
      if (alive.current && id === generation.current) done(value);
    } catch (err: any) {
      if (alive.current && id === generation.current) {
        if (err?.status === 410) {
          setFlow("deleted");
          void refresh();
        } else
          setError(
            err?.rawDetail === "Not Found"
              ? en
                ? "Restart the main bot with the current startup package."
                : "Bitte den Hauptbot mit dem aktuellen Startpaket neu starten."
              : err?.message || (en ? "Something went wrong. Try again." : "Die Aktion ist fehlgeschlagen."),
          );
      }
    } finally {
      acting.current = false;
      if (alive.current && id === generation.current) setBusy(false);
    }
  };
  const close = () => {
    if (!acting.current) {
      generation.current++;
      setFlow(null);
      setError("");
    }
  };
  const loadExport = () => {
    setFlow("export-loading");
    void run(
      () => getExportGroups(),
      (data: Group[]) => {
        setGroups(data);
        setSelection(all(data));
        setFlow("export-select");
      },
    );
  };
  const startExport = () => {
    setGroups([]);
    setSelection({});
    setUsers(false);
    setWithCode(false);
    setCreated(null);
    requestId.current = crypto.randomUUID();
    loadExport();
  };
  const startImport = () => {
    setCode("");
    setSource(null);
    setPlan(null);
    setResult(null);
    setAutoAi(false);
    setError("");
    setFlow("import-source");
  };
  const download = async (item: FileItem) =>
    run(
      async () => {
        const value = await api.getTransferFile(guildId, item.id);
        const blob = new Blob([JSON.stringify(value)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `cloudtix-${item.id.slice(0, 12)}.json`;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      () => toast.success(en ? "Export downloaded." : "Exportdatei heruntergeladen."),
    );
  const onFile = async (file: File) => {
    if (file.size > 2 * 1024 * 1024 + 8192) {
      setError(
        en
          ? "Choose a configuration file of up to 2 MiB."
          : "Die Datei ist zu groß. Maximal 2 MiB Konfiguration sind möglich.",
      );
      return;
    }
    await run(
      async () => {
        const source = { file_text: await file.text() };
        return { resolved: await api.resolveTransfer(guildId, source), source };
      },
      (value) => {
        setSource(value.source);
        setGroups(value.resolved.groups);
        setSelection(all(value.resolved.groups.filter((group: Group) => !group.personal)));
        setFlow("import-select");
      },
    );
  };
  const resolvedCount = plan?.references.filter((item) => mapping[item.id]).length || 0;
  const ready = !!plan && plan.references.every((item) => mapping[item.id]);
  const titles: Record<Exclude<Flow, null>, string> = {
    "export-loading": en ? "Loading settings" : "Einstellungen werden geladen",
    "export-select": en ? "Choose settings to export" : "Export auswählen",
    "export-code": en ? "File and import code" : "Datei & Import-Code",
    "export-ready": en ? "Export created" : "Export erstellt",
    "import-source": en ? "Import a file or code" : "Datei oder Code importieren",
    "import-select": en ? "Choose settings to import" : "Einstellungen übernehmen",
    "import-map": en ? "Review assignments" : "Zuordnung prüfen",
    result: en ? "Import complete" : "Import abgeschlossen",
    deleted: en ? "File deleted" : "Datei gelöscht",
  };
  const back = (next: Flow) => {
    setError("");
    setFlow(next);
  };
  const selected = Object.keys(selection).length > 0;
  return (
    <section className={styles.root} data-user-dashboard="true">
      <div className={styles.intro}>
        <div>
          <p className={styles.eyebrow}>{en ? "SETTINGS" : "KONFIGURATION"}</p>
          <h2>{en ? "Export and import" : "Exportieren & importieren"}</h2>
          <p>
            {en
              ? "Choose which settings to transfer. All other settings stay as they are."
              : "Übertrage die Einstellungen, die du brauchst. Andere Einstellungen bleiben beim Import erhalten."}
          </p>
        </div>
      </div>
      <div className={styles.cards}>
        <article className={styles.card}>
          <Download size={22} />
          <h3>{en ? "Create an export" : "Export erstellen"}</h3>
          <p>
            {en
              ? "Choose modules and settings to save in a file. You can also create an import code."
              : "Module und einzelne Einstellungen auswählen. Als Datei speichern und optional einen Import-Code erstellen."}
          </p>
          <button type="button" className={styles.primary} disabled={busy} onClick={startExport}>
            <Plus size={16} /> {en ? "Export" : "Exportieren"}
          </button>
        </article>
        <article className={styles.card}>
          <Upload size={22} />
          <h3>{en ? "Import settings" : "Konfiguration importieren"}</h3>
          <p>
            {en
              ? "Upload a file or enter a code. Review settings and channel assignments before importing."
              : "Datei hochladen oder Code eingeben. Auswahl und Kanalzuordnung vor dem Übernehmen prüfen."}
          </p>
          <button type="button" disabled={busy} onClick={startImport}>
            <Upload size={16} /> {en ? "Import" : "Importieren"}
          </button>
        </article>
      </div>
      <section className={styles.library}>
        <header>
          <div>
            <h3>{en ? "Your exports" : "Deine Exportdateien"}</h3>
            <p>{en ? "Manage files and codes for this server." : "Dateien und Codes dieses Servers verwalten."}</p>
          </div>
          <button
            type="button"
            aria-label={en ? "Refresh exports" : "Exportdateien neu laden"}
            disabled={busy || loadingLibrary}
            onClick={() => void refresh()}
          >
            <RefreshCw size={16} />
          </button>
        </header>
        {loadingLibrary && (
          <p role="status" className={styles.muted}>
            {en ? "Loading files…" : "Dateien werden geladen …"}
          </p>
        )}
        {libraryError && (
          <p role="alert" className={styles.error}>
            {libraryError}
          </p>
        )}
        {!loadingLibrary && !libraryError && !files.length && (
          <div className={styles.empty}>
            <FileJson size={26} />
            <p>
              {en
                ? "Your first export will appear here."
                : "Noch keine Exportdateien. Erstelle deinen ersten Export."}
            </p>
          </div>
        )}
        {files.map((file) => (
          <article key={file.id} className={styles.file}>
            <FileJson size={20} />
            <div>
              <strong data-no-translate>{file.label}</strong>
              <small>
                {new Date(file.created_at * 1000).toLocaleString(language === "en" ? "en-GB" : "de-DE")} ·{" "}
                {Math.max(1, Math.round(file.bytes / 1024))} KB
              </small>
              {file.code ? (
                <div className={styles.code}>
                  <code>{file.code}</code>
                  <button
                    type="button"
                    aria-label={en ? `Copy code for ${file.label}` : `Code für ${file.label} kopieren`}
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(file.code!)
                        .then(() => toast.success(en ? "Code copied." : "Code kopiert."))
                        .catch(() =>
                          toast.error(en ? "Couldn’t copy the code." : "Code konnte nicht kopiert werden."),
                        )
                    }
                  >
                    <Copy size={14} />
                  </button>
                </div>
              ) : (
                <small>{en ? "No import code" : "Ohne Import-Code"}</small>
              )}
            </div>
            <div className={styles.actions}>
              <button
                type="button"
                aria-label={en ? `Download ${file.label}` : `${file.label} herunterladen`}
                disabled={busy}
                onClick={() => void download(file)}
              >
                <Download size={16} />
              </button>
              <button
                type="button"
                aria-label={en ? `Delete ${file.label}` : `${file.label} löschen`}
                disabled={busy}
                onClick={async () => {
                  if (
                    await confirm({
                      title: en ? "Delete this export?" : "Exportdatei löschen?",
                      message: en
                        ? "This blocks future imports of the file and code in CloudTIX. Previous imports stay in place."
                        : "Datei und Code werden für zukünftige CloudTIX-Importe gesperrt. Bereits importierte Einstellungen bleiben erhalten.",
                      destructive: true,
                      confirmLabel: en ? "Delete" : "Löschen",
                    })
                  )
                    void run(
                      () => api.deleteTransfer(guildId, file.id),
                      () => {
                        void refresh();
                        toast.success(en ? "Export deleted." : "Exportdatei gelöscht.");
                      },
                    );
                }}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </article>
        ))}
        <p className={styles.muted}>
          {en
            ? "Deleting an export blocks the file and its code in CloudTIX. Copies already saved on other devices will remain there."
            : "Löschen sperrt die Datei und ihren Code im CloudTIX-Import. Bereits heruntergeladene Inhalte können nicht von fremden Geräten entfernt werden."}
        </p>
        {error && !flow && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
      </section>
      {flow && (
        <TransferDialog
          title={titles[flow]}
          busy={busy}
          loadingSettings={flow === "export-loading" && busy}
          onClose={close}
          footer={
            <>
              {flow === "export-loading" && !busy && error && (
                <button type="button" className={styles.primary} onClick={loadExport}>
                  {en ? "Try again" : "Erneut versuchen"}
                </button>
              )}
              {flow === "export-select" && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy || !selected}
                  onClick={() => back("export-code")}
                >
                  {en ? "Continue" : "Weiter"} <ArrowRight size={15} />
                </button>
              )}
              {flow === "export-code" && (
                <>
                  <button type="button" disabled={busy} onClick={() => back("export-select")}>
                    <ArrowLeft size={15} /> {en ? "Back" : "Zurück"}
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || !selected}
                    onClick={() =>
                      void run(
                        () =>
                          api.createTransfer(guildId, {
                            selection,
                            include_user_data: users,
                            with_code: withCode,
                            label: name,
                            request_id: requestId.current,
                          }),
                        (value) => {
                          setCreated(value);
                          setFlow("export-ready");
                          void refresh();
                        },
                      )
                    }
                  >
                    {en ? "Create an export" : "Export erstellen"} <Check size={15} />
                  </button>
                </>
              )}
              {flow === "export-ready" && (
                <>
                  <button type="button" disabled={busy} onClick={close}>
                    {en ? "Done" : "Fertig"}
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || !created}
                    onClick={() => created && void download(created)}
                  >
                    <Download size={15} /> {en ? "Download file" : "Datei herunterladen"}
                  </button>
                </>
              )}
              {flow === "import-source" && (
                <button
                  type="button"
                  className={styles.primary}
                  disabled={busy || !code.trim()}
                  onClick={() =>
                    void run(
                      () => api.resolveTransfer(guildId, { code: code.trim() }),
                      (value) => {
                        setSource({ code: code.trim() });
                        setGroups(value.groups);
                        setSelection(all(value.groups.filter((group: Group) => !group.personal)));
                        setFlow("import-select");
                      },
                    )
                  }
                >
                  {en ? "Use code" : "Code verwenden"} <ArrowRight size={15} />
                </button>
              )}
              {flow === "import-select" && (
                <>
                  <button type="button" disabled={busy} onClick={() => back("import-source")}>
                    <ArrowLeft size={15} /> {en ? "Back" : "Zurück"}
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || !selected}
                    onClick={() =>
                      void run(
                        () => api.planTransfer(guildId, { source, selection, auto_ai: autoAi }),
                        (value) => {
                          setPlan(value);
                          setMapping(
                            Object.fromEntries(
                              value.references
                                .filter((item: Reference) => item.target_id)
                                .map((item: Reference) => [item.id, item.target_id]),
                            ),
                          );
                          setFlow("import-map");
                        },
                      )
                    }
                  >
                    {en ? "Review assignments" : en ? "Review assignments" : "Zuordnung prüfen"}{" "}
                    <ArrowRight size={15} />
                  </button>
                </>
              )}
              {flow === "import-map" && (
                <>
                  <button type="button" disabled={busy} onClick={() => back("import-select")}>
                    <ArrowLeft size={15} /> {en ? "Back" : "Zurück"}
                  </button>
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy || !ready}
                    onClick={() =>
                      void run(
                        () => api.applyTransfer(guildId, { source, selection, mapping }),
                        (value) => {
                          setResult(value);
                          setFlow("result");
                        },
                      )
                    }
                  >
                    {en ? "Import selected settings" : "Auswahl importieren"} <Check size={15} />
                  </button>
                </>
              )}
              {(flow === "result" || flow === "deleted") && (
                <button type="button" className={styles.primary} onClick={close}>
                  {en ? "Done" : "Verstanden"}
                </button>
              )}
            </>
          }
        >
          {error && (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          )}
          {flow === "export-loading" && busy && (
            <div
              className={styles.loader}
              role="status"
              aria-label={en ? "Loading settings" : "Einstellungen werden geladen"}
            >
              <Loader2 size={28} className="animate-spin" aria-hidden="true" />
            </div>
          )}
          {flow === "export-select" && (
            <>
              <p>
                {en
                  ? "Choose the sections to export. Expand a section to select individual settings."
                  : "Wähle mit Ja oder Nein, welche Bereiche in die Datei kommen. Unter „Erweitern“ wählst du einzelne Einstellungen."}
              </p>
              <label className={styles.switch}>
                <span>
                  {en ? "Include member data" : "Mitgliederdaten einschließen"}
                  <small>
                    {en
                      ? "Optionally include XP, warnings and ticket counts. Credentials and global permissions stay private."
                      : "Optional: XP, Warnungen und Ticketzähler. Zugangsdaten und globale Rechte werden nicht exportiert."}
                  </small>
                </span>
                <DashboardToggle
                  aria-label={en ? "Include member data" : "Mitgliederdaten einschließen"}
                  checked={users}
                  disabled={busy}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    void run(
                      () => getExportGroups(checked),
                      (value: Group[]) => {
                        setUsers(checked);
                        setGroups(value);
                        setSelection(all(value));
                      },
                    );
                  }}
                />
              </label>
              <SettingsSelection groups={groups} value={selection} onChange={setSelection} disabled={busy} />
            </>
          )}
          {flow === "export-code" && (
            <>
              <label className={styles.field}>
                {en ? "File name" : "Bezeichnung"}
                <input
                  maxLength={100}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={busy}
                />
              </label>
              <label className={styles.switch}>
                <span>
                  {en ? "Create import code" : "Import-Code erstellen"}
                  <small>
                    {en
                      ? "Anyone with the code can import these settings on another server."
                      : "Mit dem Code können die ausgewählten Einstellungen auf einem anderen Server importiert werden."}
                  </small>
                </span>
                <span>{withCode ? (en ? "Yes" : "Ja") : en ? "No" : "Nein"}</span>
                <DashboardToggle
                  aria-label={en ? "Create import code" : "Import-Code erstellen"}
                  checked={withCode}
                  disabled={busy}
                  onChange={(event) => setWithCode(event.target.checked)}
                />
              </label>
              <p className={styles.muted}>
                {en
                  ? "The file will appear in your exports with just the settings you selected."
                  : "Die Datei wird in deiner Liste gespeichert. Nur die ausgewählten Einstellungen werden aufgenommen."}
              </p>
            </>
          )}
          {flow === "export-ready" && created && (
            <>
              <p>
                <Check size={18} className={styles.inline} />{" "}
                {en
                  ? "Your export is ready in the file list."
                  : "Der Export wurde erstellt und deiner Dateiliste hinzugefügt."}
              </p>
              {created.code && (
                <div className={styles.code}>
                  <code>{created.code}</code>
                  <button
                    type="button"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(created.code!)
                        .then(() => toast.success(en ? "Code copied." : "Code kopiert."))
                        .catch(() =>
                          toast.error(en ? "Couldn’t copy the code." : "Code konnte nicht kopiert werden."),
                        )
                    }
                  >
                    <Copy size={15} /> {en ? "Copy" : "Kopieren"}
                  </button>
                </div>
              )}
              <p className={styles.muted}>
                {en
                  ? "Download the file or use the optional code."
                  : "Lade die Datei herunter oder verwende den optionalen Code."}
              </p>
            </>
          )}
          {flow === "import-source" && (
            <>
              <label className={styles.upload}>
                <FileJson size={25} />
                <span>{en ? "Choose export file" : "Exportdatei auswählen"}</span>
                <small id="ct-import-formats">
                  {en
                    ? "CloudTIX JSON file, including earlier configuration exports"
                    : "CloudTIX-JSON-Datei, auch bisherige Konfigurationsexporte"}
                </small>
                <input
                  className="sr-only"
                  type="file"
                  aria-describedby="ct-import-formats"
                  accept=".json,application/json"
                  aria-label={en ? "Choose export file" : "Exportdatei auswählen"}
                  disabled={busy}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void onFile(file);
                    event.target.value = "";
                  }}
                />
              </label>
              <div className={styles.separator}>{en ? "or" : "oder"}</div>
              <label className={styles.field}>
                {en ? "Import code" : "Import-Code"}
                <input
                  placeholder="CT-…"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  disabled={busy}
                  autoComplete="off"
                  spellCheck={false}
                />
              </label>
            </>
          )}
          {flow === "import-select" && (
            <>
              <p>
                {en
                  ? "Select the settings to import. Everything else stays as it is."
                  : "Wähle nur die Einstellungen, die du übernehmen möchtest. Andere Werte bleiben erhalten."}
              </p>
              <SettingsSelection groups={groups} value={selection} onChange={setSelection} disabled={busy} />
              <label className={styles.switch}>
                <span>
                  <Sparkles size={16} className={styles.inline} /> {en ? "Match channels with AI" : "Auto AI Fix"}
                  <small>
                    {en
                      ? "AI uses your channel list and module references to suggest matches. Message content stays private."
                      : "Sucht passende vorhandene Kanäle für die importierten Module. Die KI erhält Kanalstruktur und Modulbezug, keine Nachrichteninhalte."}
                  </small>
                </span>
                <DashboardToggle
                  aria-label={en ? "Match channels with AI" : "Auto AI Fix"}
                  checked={autoAi}
                  disabled={busy}
                  onChange={(event) => setAutoAi(event.target.checked)}
                />
              </label>
            </>
          )}
          {flow === "import-map" && plan && (
            <>
              <p>
                {resolvedCount} {en ? "of" : "von"} {plan.references.length}{" "}
                {en
                  ? "assignments ready. Review them before importing."
                  : "Zuordnungen vorbereitet. Prüfe die Vorschläge vor dem Import."}
              </p>
              {plan.notice && (
                <p role="status" className={styles.error}>
                  {plan.notice}
                </p>
              )}
              {plan.ai_state === "used" && (
                <p className={styles.muted}>
                  {en
                    ? "Review the AI suggestions and change any assignment."
                    : "KI-Vorschläge sind vorbereitet. Du kannst jede Zuordnung ändern."}
                </p>
              )}
              {!plan.references.length && (
                <p className={styles.muted}>
                  {en
                    ? "Your selection has no channel or role references."
                    : "Diese Auswahl enthält keine Kanal- oder Rollenverweise."}
                </p>
              )}
              {plan.references.map((item) => (
                <div key={item.id} className={styles.mapping}>
                  <div>
                    <strong>
                      {item.kind === "roles" ? (en ? "Role" : "Rolle") : en ? "Channel" : "Kanal"}:{" "}
                      <span data-no-translate>{item.name}</span>
                    </strong>
                    <small>{item.contexts.slice(0, 2).join(" · ")}</small>
                    <small>
                      {item.method === "ai"
                        ? en
                          ? "AI suggestion"
                          : "KI-Vorschlag"
                        : item.target_id
                          ? en
                            ? "Match found"
                            : "Passender Eintrag gefunden"
                          : en
                            ? "Choose a match"
                            : "Auswahl erforderlich"}
                    </small>
                  </div>
                  <WebsiteSelect
                    aria-label={en ? `Assign ${item.name}` : `Zuordnung für ${item.name}`}
                    value={mapping[item.id] || ""}
                    disabled={busy}
                    searchable
                    onChange={(event) => setMapping((current) => ({ ...current, [item.id]: event.target.value }))}
                  >
                    <option value="">{en ? "Choose a match" : "Passenden Eintrag wählen"}</option>
                    {plan.targets[item.kind]
                      .filter(
                        (target) =>
                          item.kind === "roles" ||
                          item.type == null ||
                          ("type" in target &&
                            (target.type === item.type ||
                              ([0, 5].includes(item.type) && [0, 5].includes(Number(target.type))))),
                      )
                      .map((target) => (
                        <option key={target.id} value={target.id} translate="no">
                          {"category" in target && target.category ? `${target.category} / ` : ""}
                          {target.name} · {target.id.slice(-5)}
                        </option>
                      ))}
                  </WebsiteSelect>
                </div>
              ))}
              <p className={styles.muted}>
                {en
                  ? "Only the settings you selected will change. Discord channels stay in place."
                  : "Es werden keine Discord-Kanäle erstellt oder gelöscht. Nur ausgewählte Konfigurationswerte werden übernommen."}
              </p>
            </>
          )}
          {flow === "result" && result && (
            <>
              <p>
                <Check size={18} className={styles.inline} /> {result.rows_written}{" "}
                {en ? "entries imported across" : "Einträge in"} {result.databases_written}{" "}
                {en ? "databases." : "Datenbanken übernommen."}
              </p>
              {result.errors?.length > 0 && (
                <div role="alert" className={styles.error}>
                  <strong>
                    {en ? "Some settings could not be imported." : "Nicht alles konnte übernommen werden."}
                  </strong>
                  {result.errors.map((message: string) => (
                    <p key={message}>{message}</p>
                  ))}
                </div>
              )}
              <p>{en ? "Your other settings are unchanged." : "Deine übrigen Einstellungen bleiben erhalten."}</p>
            </>
          )}
          {flow === "deleted" && (
            <p>
              {en
                ? "This export was deleted. Its file and code can no longer be used. Choose a new export."
                : "Diese Datei wurde gelöscht. Der zugehörige Code und der Import sind gesperrt. Bitte eine neue Exportdatei verwenden."}
            </p>
          )}
        </TransferDialog>
      )}
    </section>
  );
}
