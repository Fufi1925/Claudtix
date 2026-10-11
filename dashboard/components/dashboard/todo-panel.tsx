"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ClipboardList,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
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
  title: string;
  description: string;
  mappings: Mapping[];
}
const DEFAULTS: Settings = {
  channel_id: null,
  color: "#9CACE1",
  delete_completed: false,
  custom_embed: false,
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
  const [saved, setSaved] = useState("");
  const [channels, setChannels] = useState<DiscordChannel[]>([]);
  const [roles, setRoles] = useState<DiscordRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [toggling, setToggling] = useState(false);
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
  const save = async () => {
    setSaving(true);
    try {
      const data = await api.saveTodo(guildId, settings);
      const values = Object.fromEntries(
        Object.keys(DEFAULTS).map((key) => [key, data[key]]),
      ) as unknown as Settings;
      setSettings(values);
      setSaved(JSON.stringify(values));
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
      setToggling(false);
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
      <header className="cloudtix-workspace-page-heading">
        <div>
          <p className="cloudtix-workspace-eyebrow">AUFGABEN FÜR DEIN TEAM</p>
          <h1>To-do</h1>
          <p>
            Erstelle per <code>/todo</code> Aufgaben für eine Abteilung.
            CloudTIX veröffentlicht sie mit einem Erledigt-Button im gewählten
            Kanal.
          </p>
        </div>
        <div className="ct-todo-header-actions">
          <button
            type="button"
            className="ct-todo-module-toggle"
            role="switch"
            aria-label="To-do-Modul aktivieren"
            aria-checked={enabled}
            disabled={saving || toggling}
            onClick={toggleModule}
          >
            {toggling
              ? "Speichert …"
              : enabled
                ? "Modul aktiv"
                : "Modul aktivieren"}
            <span
              className="ct-todo-switch"
              aria-hidden="true"
              data-enabled={enabled}
            >
              <span>{enabled ? <Check size={12} /> : "×"}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={saving || toggling || !dirty}
            onClick={save}
            className="cloudtix-workspace-action"
          >
            <Save size={16} />
            {saving ? "Speichert …" : "Speichern"}
          </button>
        </div>
      </header>
      {!enabled && (
        <p className="ct-muted" role="status">
          Das Modul ist pausiert. Du kannst es vollständig einrichten; /todo und
          Erledigt-Buttons werden erst nach der Aktivierung verwendet.
        </p>
      )}
      <fieldset disabled={saving || toggling} className="ct-todo-form">
        <section className="ct-overview-card ct-todo-fields">
          <label>
            TO-DO-KANAL
            <select
              value={settings.channel_id || ""}
              onChange={(e) => patch({ channel_id: e.target.value || null })}
            >
              <option value="">Kanal auswählen</option>
              {channels.map((channel) => (
                <option value={channel.id} key={channel.id}>
                  #{channel.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            EMBED-FARBE
            <div className="ct-todo-color">
              <input
                type="color"
                value={settings.color}
                aria-label="Embed-Farbe"
                onChange={(e) => patch({ color: e.target.value.toUpperCase() })}
              />
              <span>{settings.color}</span>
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
          </section>
          <section className="ct-overview-card">
            <h2>Aufgabenkarte</h2>
            <Toggle
              title="Eigenes Embed verwenden"
              description="Gestalte Titel und Nachricht deiner Aufgabenkarte selbst."
              checked={settings.custom_embed}
              onChange={(value) => patch({ custom_embed: value })}
              disabled={saving}
            />
          </section>
        </div>
        {settings.custom_embed && (
          <section className="ct-overview-card ct-todo-fields">
            <label>
              TITEL
              <input
                maxLength={200}
                value={settings.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <label>
              NACHRICHT
              <textarea
                maxLength={2000}
                rows={4}
                value={settings.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
              <small>
                Platzhalter: {"{task}"} (Pflicht), {"{department}"},{" "}
                {"{creator}"}
              </small>
            </label>
          </section>
        )}
        <section className="ct-overview-card">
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
                    <select
                      value={mapping.creator_role_id}
                      onChange={(e) =>
                        patch({
                          mappings: settings.mappings.map((item, i) =>
                            i === index
                              ? { ...item, creator_role_id: e.target.value }
                              : item,
                          ),
                        })
                      }
                    >
                      <option value="">Rolle auswählen</option>
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div>
                    <p className="ct-todo-label">ZUWEISBARE ABTEILUNGEN</p>
                    <div className="ct-todo-role-list">
                      {roles.map((role) => (
                        <label key={role.id}>
                          <input
                            type="checkbox"
                            disabled={
                              !mapping.department_role_ids.includes(role.id) &&
                              mapping.department_role_ids.length >= 25
                            }
                            checked={mapping.department_role_ids.includes(
                              role.id,
                            )}
                            onChange={(e) =>
                              patch({
                                mappings: settings.mappings.map((item, i) =>
                                  i === index
                                    ? {
                                        ...item,
                                        department_role_ids: e.target.checked
                                          ? [
                                              ...item.department_role_ids,
                                              role.id,
                                            ]
                                          : item.department_role_ids.filter(
                                              (id) => id !== role.id,
                                            ),
                                      }
                                    : item,
                                ),
                              })
                            }
                          />
                          <span data-no-translate>{role.name}</span>
                        </label>
                      ))}
                    </div>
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
          <div
            className="ct-todo-preview"
            style={{ borderLeftColor: settings.color }}
          >
            <strong>
              {settings.custom_embed
                ? settings.title
                    .replaceAll("{department}", "Support")
                    .replaceAll("{creator}", "Dein Team")
                    .replaceAll("{task}", "Ticket-Anleitung aktualisieren")
                : "Neue Aufgabe"}
            </strong>
            <p>
              {settings.custom_embed
                ? settings.description
                    .replaceAll("{task}", "Ticket-Anleitung aktualisieren")
                    .replaceAll("{department}", "Support")
                    .replaceAll("{creator}", "Dein Team")
                : "Ticket-Anleitung aktualisieren"}
            </p>
            <div>
              <span>
                <b>Abteilung</b>@Support
              </span>
              <span>
                <b>Erstellt von</b>@Dein Team
              </span>
            </div>
            <small>CloudTIX · To-do</small>
          </div>
          <span className="ct-todo-preview-button">
            <Check size={14} />
            Erledigt
          </span>
          <p className="ct-muted">
            Erledigen können die Abteilung, der Ersteller oder Mitglieder mit
            „Server verwalten“. Die Vorschau sendet keine Nachricht.
          </p>
        </section>
      </fieldset>
      {dirty && (
        <p className="ct-muted" role="status">
          Du hast ungespeicherte Änderungen.
        </p>
      )}
    </div>
  );
}
