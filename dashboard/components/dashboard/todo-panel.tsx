"use client";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  ClipboardList,
  Loader2,
  Plus,
  Power,
  Save,
  Send,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { ChannelPicker, RolePicker, MultiRolePicker } from "./pickers";
import {
  TaskCardEditor,
  TaskCardPreview,
  defaultTaskCard,
  type TaskCard,
} from "./todo-card-editor";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import type { DiscordChannel, DiscordRole } from "@/types/api";

interface Mapping {
  creator_role_id: string;
  department_role_ids: string[];
}
interface Settings {
  channel_id: string | null;
  color: string;
  delete_completed: boolean;
  custom_embed: boolean;
  delete_delay_minutes: number;
  card: TaskCard | null;
  title: string;
  description: string;
  mappings: Mapping[];
}
const DEFAULTS: Settings = {
  channel_id: null,
  color: "#9CACE1",
  delete_completed: false,
  custom_embed: false,
  delete_delay_minutes: 0,
  card: null,
  title: "Neue Aufgabe",
  description: "{task}",
  mappings: [],
};
function Toggle({
  title,
  description,
  checked,
  onChange,
  disabled,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled: boolean;
}) {
  return (
    <div className="ct-todo-option">
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={title}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="ct-todo-switch"
      >
        <span>{checked ? <Check size={12} /> : "×"}</span>
      </button>
    </div>
  );
}
export function TodoPanel({ guildId }: { guildId: string }) {
  useWebsiteLocale();
  const [settings, setSettings] = useState<Settings>(DEFAULTS);
  const [savedValues, setSavedValues] = useState<Settings | null>(null);
  const [saved, setSaved] = useState("");
  const [channels, setChannels] = useState<DiscordChannel[]>([]);
  const [roles, setRoles] = useState<DiscordRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [delayUnit, setDelayUnit] = useState<"minutes" | "hours">("minutes");
  const [sending, setSending] = useState(false);
  const [sendTitle, setSendTitle] = useState("Neue Aufgabe");
  const [sendTask, setSendTask] = useState("");
  const [sendDepartment, setSendDepartment] = useState<string | null>(null);
  const [sentUrl, setSentUrl] = useState<string | null>(null);
  const [sendError, setSendError] = useState("");
  const sendGuard = useRef(false);
  const toggleGuard = useRef(false);
  const sendRequest = useRef<{ id: string; body: string } | null>(null);
  const mappingsRef = useRef<HTMLElement>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      api.getTodo(guildId),
      api.getChannels(guildId),
      api.getRoles(guildId),
    ])
      .then(([data, channelData, roleData]) => {
        if (!active) return;
        const values = Object.fromEntries(
          Object.keys(DEFAULTS).map((key) => [
            key,
            data[key] ?? DEFAULTS[key as keyof Settings],
          ]),
        ) as unknown as Settings;
        setEnabled(data.enabled !== false);
        setSettings(values);
        setSaved(JSON.stringify(values));
        setSavedValues(JSON.parse(JSON.stringify(values)));
        // The guild channel API serializes Discord channel types as numbers.
        // Text (0) and announcement (5) channels both support task messages.
        setChannels(
          channelData.filter((channel) =>
            ["0", "5", "text", "news"].includes(String(channel.type)),
          ),
        );
        setRoles(
          roleData.filter((role) => role.id !== guildId && !role.managed),
        );
      })
      .catch((err) => {
        if (active)
          setError(
            err.message ||
              "Die To-do-Einstellungen konnten nicht geladen werden.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [guildId, revision]);
  const patch = (value: Partial<Settings>) =>
    setSettings((current) => ({ ...current, ...value }));
  const dirty = JSON.stringify(settings) !== saved;
  const departmentIds = new Set(
    settings.mappings.flatMap((mapping) => mapping.department_role_ids),
  );
  const sendBlockedReason =
    saving || toggling
      ? "Warte, bis die Einstellungen gespeichert sind."
      : sending
        ? "Die Aufgabe wird gesendet …"
        : dirty
          ? "Speichere zuerst deine geänderten Einstellungen."
          : !enabled
            ? "Aktiviere zuerst das To-do-Modul."
            : !settings.channel_id
              ? "Wähle zuerst einen To-do-Kanal und speichere ihn."
              : !roles.length
                ? "Keine auswählbaren Serverrollen vorhanden. Erstelle zuerst eine Abteilungsrolle in Discord und lade die Einstellungen neu."
                : !departmentIds.size
                  ? "Ordne zuerst eine Abteilung einer Ersteller-Rolle zu und speichere die Einstellungen."
                  : !sendDepartment
                    ? "Wähle eine Abteilung für deine Aufgabe."
                    : !departmentIds.has(sendDepartment)
                      ? "Diese Abteilung ist noch keiner Ersteller-Rolle zugeordnet. Ergänze die Rollen-Zuordnung und speichere sie."
                      : !sendTask.trim()
                        ? "Trage einen Aufgabentext ein."
                        : "";
  const save = async () => {
    setSaving(true);
    try {
      const data = await api.saveTodo(guildId, settings);
      const values = Object.fromEntries(
        Object.keys(DEFAULTS).map((key) => [key, data[key]]),
      ) as unknown as Settings;
      setSettings(values);
      setSaved(JSON.stringify(values));
      setSavedValues(JSON.parse(JSON.stringify(values)));
      toast.success("To-do-Einstellungen gespeichert.");
    } catch (err: any) {
      toast.error(
        err.message ||
          "Speichern fehlgeschlagen. Deine Eingaben bleiben erhalten.",
      );
    } finally {
      setSaving(false);
    }
  };
  const toggleModule = async () => {
    if (toggleGuard.current || saving || sending) return;
    toggleGuard.current = true;
    setToggling(true);
    try {
      const data = await api.setGuildModuleState(guildId, "todo", !enabled);
      setEnabled(data.enabled);
      window.dispatchEvent(
        new CustomEvent("guild-module-state", {
          detail: { guildId, module: "todo", enabled: data.enabled },
        }),
      );
      toast.success(
        data.enabled
          ? "To-do-Modul aktiviert."
          : "To-do-Modul deaktiviert. Die Einstellungen bleiben erhalten.",
      );
    } catch (err: any) {
      toast.error(
        err.message || "Modulstatus konnte nicht gespeichert werden.",
      );
    } finally {
      toggleGuard.current = false;
      setToggling(false);
    }
  };
  const send = async () => {
    if (
      sendGuard.current ||
      sendBlockedReason ||
      !settings.channel_id ||
      !sendDepartment ||
      !settings.mappings.some((mapping) =>
        mapping.department_role_ids.includes(sendDepartment),
      ) ||
      !sendTask.trim()
    )
      return;
    const payload = {
      department_id: sendDepartment,
      expected_channel_id: settings.channel_id,
      title: sendTitle.trim() || "Neue Aufgabe",
      task: sendTask.trim(),
    };
    const body = JSON.stringify(payload);
    if (!sendRequest.current || sendRequest.current.body !== body)
      sendRequest.current = { id: crypto.randomUUID(), body };
    sendGuard.current = true;
    setSendError("");
    setSentUrl(null);
    setSending(true);
    try {
      const result = await api.sendTodo(guildId, {
        ...payload,
        request_id: sendRequest.current.id,
      });
      if (result.status !== "success")
        throw new Error("Die Zustellung konnte nicht bestätigt werden.");
      setSentUrl(
        /^https:\/\/discord\.com\/channels\/\d+\/\d+\/\d+$/.test(result.url)
          ? result.url
          : null,
      );
      setSendTask("");
      sendRequest.current = null;
      toast.success("Aufgabe im To-do-Kanal gesendet.");
    } catch (err: any) {
      if ([400, 401, 403, 404, 422].includes(err.status))
        sendRequest.current = null;
      const message =
        err.message ||
        "Die Zustellung konnte nicht bestätigt werden. Prüfe den To-do-Kanal.";
      setSendError(message);
      toast.error(message);
    } finally {
      sendGuard.current = false;
      setSending(false);
    }
  };
  if (loading)
    return (
      <div className="ct-overview-card flex justify-center p-10">
        <Loader2
          className="animate-spin"
          aria-label="To-do-Einstellungen laden"
        />
      </div>
    );
  if (error)
    return (
      <div role="alert" className="ct-overview-card">
        <p>{error}</p>
        <button
          type="button"
          className="cloudtix-workspace-action mt-4"
          onClick={() => setRevision((value) => value + 1)}
        >
          Erneut laden
        </button>
      </div>
    );
  return (
    <div className="ct-todo-page">
      <section
        className="cloudtix-workspace-module-state ct-todo-module-state flex flex-col gap-4 sm:flex-row sm:items-center"
        data-enabled={String(enabled)}
        aria-label="To-do-Modulstatus"
        aria-live="polite"
        aria-busy={toggling}
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <span
            className={`grid shrink-0 place-items-center rounded-xl ${enabled ? "text-emerald-300" : "text-slate-400"}`}
          >
            {enabled ? <Check size={20} /> : <Power size={20} />}
          </span>
          <div className="min-w-0">
            <p>To-do {enabled ? "aktiviert" : "deaktiviert"}</p>
            <p>
              {enabled
                ? "Das Modul ist freigegeben. Die Einstellungen darunter bestimmen, wie es ausgeführt wird."
                : "Die Funktion wird auf diesem Server nicht ausgeführt. Deine Einstellungen bleiben erhalten und können weiter bearbeitet werden."}
            </p>
          </div>
        </div>
        <button
          type="button"
          disabled={saving || toggling || sending}
          onClick={toggleModule}
        >
          {toggling ? (
            <>
              <Loader2 size={14} className="animate-spin" /> Speichert …
            </>
          ) : enabled ? (
            "Deaktivieren"
          ) : (
            "Aktivieren"
          )}
        </button>
      </section>
      <header className="cloudtix-workspace-page-heading">
        <DashboardHeadingContent><div>
          <p className="cloudtix-workspace-eyebrow">AUFGABEN FÜR DEIN TEAM</p>
          <h1>To-do</h1>
          <p>
            Erstelle per <code>/todo</code> Aufgaben für eine Abteilung.
            CloudTIX veröffentlicht sie mit einem Erledigt-Button im gewählten
            Kanal.
          </p>
        </div></DashboardHeadingContent>
        <div className="ct-todo-header-actions">
          <DashboardPrimaryAction><button
            type="button"
            disabled={saving || toggling || sending || !dirty}
            onClick={save}
            className="cloudtix-workspace-action"
          >
            {saving ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            {saving ? "Speichert …" : "Speichern"}
          </button></DashboardPrimaryAction>
        </div>
      </header>
      <fieldset
        disabled={saving || toggling || sending}
        className="ct-todo-form"
      >
        <section className="ct-overview-card ct-todo-fields">
          <label>
            TO-DO-KANAL
            <ChannelPicker
              guildId={guildId}
              value={settings.channel_id}
              onChange={(channel_id) => patch({ channel_id })}
              placeholder="To-do-Kanal auswählen"
              searchable
              options={channels}
              channelTypes={["0", "5", "text", "news"]}
              disabled={saving || toggling || sending}
            />
          </label>
          <label>
            EMBED-FARBE
            <div className="ct-todo-color">
              <input
                type="color"
                value={
                  /^#[0-9a-f]{6}$/i.test(settings.color)
                    ? settings.color
                    : "#9CACE1"
                }
                aria-label="Embed-Farbe"
                onChange={(e) => patch({ color: e.target.value.toUpperCase() })}
              />
              <input
                aria-label="Embed-Farbe als Hex-Code"
                maxLength={7}
                value={settings.color}
                onChange={(e) => patch({ color: e.target.value.toUpperCase() })}
              />
            </div>
          </label>
        </section>
        <div className="ct-overview-grid">
          <section className="ct-overview-card">
            <h2>Automatisch löschen</h2>
            <Toggle
              title="Erledigte To-dos löschen"
              description="Beim Abschließen wird die Aufgabenkarte aus Discord entfernt und der gespeicherte Eintrag gelöscht."
              checked={settings.delete_completed}
              onChange={(value) => patch({ delete_completed: value })}
              disabled={saving}
            />
            {settings.delete_completed && (
              <div className="ct-todo-delay">
                <label>
                  VERZÖGERUNG
                  <input
                    type="number"
                    min={0}
                    max={delayUnit === "hours" ? 168 : 10080}
                    step={delayUnit === "hours" ? 1 / 60 : 1}
                    value={
                      settings.delete_delay_minutes /
                      (delayUnit === "hours" ? 60 : 1)
                    }
                    onChange={(e) =>
                      patch({
                        delete_delay_minutes: Math.max(
                          0,
                          Math.min(
                            10080,
                            Math.round(
                              Number(e.target.value) *
                                (delayUnit === "hours" ? 60 : 1),
                            ),
                          ),
                        ),
                      })
                    }
                  />
                </label>
                <div className="cloudtix-workspace-segmented">
                  {(["minutes", "hours"] as const).map((unit) => (
                    <button
                      type="button"
                      key={unit}
                      aria-pressed={unit === delayUnit}
                      onClick={() => setDelayUnit(unit)}
                    >
                      {unit === "minutes" ? "Minuten" : "Stunden"}
                    </button>
                  ))}
                </div>
                <p className="ct-muted">
                  {settings.delete_delay_minutes
                    ? `Erledigte Aufgaben verschwinden nach ${settings.delete_delay_minutes} Minuten.`
                    : "Erledigte Aufgaben verschwinden sofort."}
                </p>
              </div>
            )}
          </section>
          <section className="ct-overview-card">
            <h2>Aufgabenkarte</h2>
            <Toggle
              title="Eigenes Embed verwenden"
              description="Gestalte eine eigene Aufgabenkarte als Embed oder Components-V2-Layout."
              checked={settings.custom_embed}
              onChange={(value) => patch({ custom_embed: value })}
              disabled={saving}
            />
            <div className="ct-todo-card-summary">
              <div>
                <strong>Aufgabenkarte</strong>
                <span>
                  {!settings.card
                    ? "STANDARD"
                    : settings.card.kind === "v2"
                      ? "COMPONENTS V2"
                      : "EMBED"}
                </span>
              </div>
              <p>
                {settings.card?.kind === "v2"
                  ? settings.card.blocks?.find((block) => block.type === "text")
                      ?.text
                  : settings.card?.embed?.title || settings.title}
              </p>
              <div className="ct-todo-header-actions">
                <button
                  type="button"
                  className="cloudtix-workspace-action"
                  onClick={() => setEditorOpen(true)}
                >
                  {settings.card
                    ? "Nachricht bearbeiten"
                    : "Nachricht anpassen"}
                </button>
                {settings.card && (
                  <button
                    type="button"
                    className="cloudtix-workspace-action is-secondary"
                    onClick={() =>
                      patch({
                        card: null,
                        title: "Neue Aufgabe",
                        description: "{task}",
                        custom_embed: false,
                      })
                    }
                  >
                    Auf Standard zurücksetzen
                  </button>
                )}
              </div>
            </div>
          </section>
        </div>
        <section
          className="ct-overview-card"
          ref={mappingsRef}
          tabIndex={-1}
          aria-label="Rollen-Zuordnung"
        >
          <h2>Rollen-Zuordnung</h2>
          <p className="ct-muted">
            Lege fest, welche Ersteller-Rolle Aufgaben für welche Abteilungen
            erstellen darf. Nur Mitglieder einer zugeordneten Ersteller-Rolle
            können <code>/todo</code> für die ausgewählten Abteilungen nutzen.
          </p>
          <div className="ct-todo-mappings">
            {settings.mappings.map((mapping, index) => (
              <div className="ct-todo-mapping" key={index}>
                <div className="ct-todo-fields">
                  <label>
                    ERSTELLER-ROLLE
                    <RolePicker
                      guildId={guildId}
                      options={roles}
                      excludeIds={settings.mappings
                        .filter((_, i) => i !== index)
                        .map((item) => item.creator_role_id)
                        .filter(Boolean)}
                      searchable
                      excludeManaged
                      value={mapping.creator_role_id}
                      placeholder="Ersteller-Rolle auswählen"
                      disabled={saving || toggling || sending}
                      onChange={(id) =>
                        patch({
                          mappings: settings.mappings.map((item, i) =>
                            i === index
                              ? { ...item, creator_role_id: id || "" }
                              : item,
                          ),
                        })
                      }
                    />
                  </label>
                  <div>
                    <p className="ct-todo-label">ZUWEISBARE ABTEILUNGEN</p>
                    <MultiRolePicker
                      guildId={guildId}
                      options={roles}
                      searchable
                      excludeManaged
                      maxSelected={25}
                      value={mapping.department_role_ids}
                      placeholder="Zuweisbare Rollen auswählen"
                      disabled={saving || toggling || sending}
                      onChange={(ids) =>
                        patch({
                          mappings: settings.mappings.map((item, i) =>
                            i === index
                              ? { ...item, department_role_ids: ids }
                              : item,
                          ),
                        })
                      }
                    />
                  </div>
                </div>
                <button
                  className="ct-todo-remove"
                  type="button"
                  onClick={() =>
                    patch({
                      mappings: settings.mappings.filter((_, i) => i !== index),
                    })
                  }
                >
                  <Trash2 size={14} />
                  Zuordnung entfernen
                </button>
              </div>
            ))}
            {!settings.mappings.length && (
              <p className="ct-muted">
                Noch keine Zuordnung vorhanden. Füge eine Ersteller-Rolle und
                ihre Abteilungen hinzu.
              </p>
            )}
            <button
              type="button"
              className="cloudtix-workspace-action is-secondary"
              disabled={settings.mappings.length >= 25}
              onClick={() =>
                patch({
                  mappings: [
                    ...settings.mappings,
                    { creator_role_id: "", department_role_ids: [] },
                  ],
                })
              }
            >
              <Plus size={16} />
              Zuordnung hinzufügen
            </button>
          </div>
        </section>
        <section className="ct-overview-card">
          <h2>So sieht deine Aufgabe aus</h2>
          <div className="mt-5">
            <TaskCardPreview
              card={
                settings.custom_embed
                  ? settings.card || {
                      kind: "embed",
                      embed: {
                        title: settings.title,
                        description: settings.description,
                        footer_text: "CloudTIX · To-do",
                      },
                    }
                  : defaultTaskCard()
              }
              color={settings.color}
            />
          </div>
          <p className="ct-muted">
            Erledigen können die Abteilung, der Ersteller oder Mitglieder mit
            „Server verwalten“. Die Vorschau sendet keine Nachricht.
          </p>
        </section>
        <section className="ct-overview-card">
          <h2>Aufgabe in den Kanal senden</h2>
          <p className="ct-muted">
            Veröffentliche eine echte Aufgabe mit der gespeicherten
            Aufgabenkarte im ausgewählten To-do-Kanal.
          </p>
          <div className="ct-todo-send-form">
            <label>
              TITEL
              <input
                maxLength={200}
                value={sendTitle}
                onChange={(e) => {
                  setSendTitle(e.target.value);
                  setSentUrl(null);
                }}
              />
            </label>
            <label>
              AUFGABE
              <textarea
                rows={4}
                maxLength={1500}
                value={sendTask}
                onChange={(e) => {
                  setSendTask(e.target.value);
                  setSentUrl(null);
                }}
                placeholder="Was soll erledigt werden?"
              />
            </label>
            <label>
              ABTEILUNG
              <RolePicker
                guildId={guildId}
                options={roles}
                searchable
                excludeManaged
                value={sendDepartment}
                onChange={(id) => {
                  setSendDepartment(id);
                  setSentUrl(null);
                }}
                disabled={saving || toggling || sending}
                placeholder="Abteilung auswählen"
              />
            </label>
            {(!departmentIds.size ||
              (sendDepartment && !departmentIds.has(sendDepartment))) && (
              <div className="ct-todo-department-hint">
                <p className="ct-muted">
                  Wähle eine Serverrolle als Abteilung. Damit du Aufgaben für
                  sie senden kannst, muss sie einer deiner Ersteller-Rollen
                  zugeordnet sein.
                </p>
                <button
                  type="button"
                  className="cloudtix-workspace-action is-secondary"
                  onClick={() => {
                    mappingsRef.current?.scrollIntoView({
                      block: "center",
                      behavior: window.matchMedia(
                        "(prefers-reduced-motion: reduce)",
                      ).matches
                        ? "auto"
                        : "smooth",
                    });
                    mappingsRef.current?.focus({ preventScroll: true });
                  }}
                >
                  Rollen-Zuordnung einrichten
                </button>
              </div>
            )}
            <div className="ct-todo-send-footer">
              <div className="ct-todo-send-status">
                <p className="ct-muted">
                  {settings.channel_id
                    ? `Ziel: #${channels.find((channel) => channel.id === settings.channel_id)?.name || settings.channel_id}`
                    : "Noch kein To-do-Kanal ausgewählt."}
                </p>
                <p id="todo-send-status" className="ct-muted" role="status">
                  {sendBlockedReason || "Bereit zum Senden."}
                </p>
              </div>
              <button
                type="button"
                className="cloudtix-workspace-action"
                disabled={Boolean(sendBlockedReason)}
                aria-describedby="todo-send-status"
                onClick={send}
              >
                {sending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Send size={16} />
                )}
                {sending ? "Sendet …" : "Senden"}
              </button>
            </div>
            {sentUrl && (
              <a
                href={sentUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="ct-muted underline"
              >
                Gesendete Nachricht in Discord öffnen
              </a>
            )}
            {sendError && (
              <p className="ct-todo-send-error" role="alert">
                {sendError} Dein Entwurf bleibt erhalten.
              </p>
            )}
          </div>
        </section>
      </fieldset>
      {editorOpen && (
        <TaskCardEditor
          initial={
            settings.card || {
              kind: "embed",
              embed: {
                title: settings.title,
                description: settings.description,
                footer_text: "CloudTIX · To-do",
              },
            }
          }
          color={settings.color}
          onClose={() => setEditorOpen(false)}
          onApply={(card, color) => {
            patch({ card, color, custom_embed: true });
            setEditorOpen(false);
          }}
        />
      )}
      {dirty && (
        <div className="ct-todo-savebar" role="status">
          <div>
            <strong>Du hast ungespeicherte Änderungen</strong>
            <p>Speichere deine Einstellungen, bevor du eine Aufgabe sendest.</p>
          </div>
          <div className="ct-todo-header-actions">
            <button
              type="button"
              className="cloudtix-workspace-action is-secondary"
              disabled={saving || toggling || sending}
              onClick={() => {
                if (savedValues)
                  setSettings(JSON.parse(JSON.stringify(savedValues)));
              }}
            >
              Verwerfen
            </button>
            <button
              type="button"
              className="cloudtix-workspace-action"
              disabled={saving || toggling || sending}
              onClick={save}
            >
              {saving ? "Speichert …" : "Speichern"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
