"use client";

/** Globale Bot-Einstellungen. Alle Änderungen werden zusammen gespeichert. */

import React, { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { api } from "@/lib/api";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { Button, Empty, IconButton, Input, LoadError, Notice, SearchField, Section, Segmented, Skeleton, Split, Stack, Status, Toggle, Toolbar } from "./admin-ui";

type SettingEntry = {
  key: string;
  label: string;
  group: string;
  description: string;
  kind: "channel" | "text" | "bool" | "number";
  default: string;
  value: string;
  effective: string;
  env_var: string;
  env_override: boolean;
};
const GROUPS: Record<
  string,
  { title: string; description: string }
> = {
  Statistics: {
    title: "Statistiken",
    description: "Kanäle, deren Name die Zahl der Server und Nutzer zeigt.",
  },
  Logging: {
    title: "Protokolle & Meldungen",
    description: "Wohin der Bot Ereignisse, Fehler und Bug-Meldungen schickt.",
  },
  Premium: {
    title: "Premium",
    description:
      "Rolle für Premium-Mitglieder auf dem Support-Server.",
  },
  Branding: {
    title: "Öffentliche Links",
    description: "Einladungen, die Bot und Website anzeigen.",
  },
  Behaviour: {
    title: "Bot-Verhalten",
    description:
      "Grundeinstellungen für neue Server und der Bot-Status.",
  },
};
const COPY: Record<string, [string, string, string]> = {
  stats_server_channel: [
    "Serverzähler",
    "Dieser Kanal zeigt die Anzahl der Server im Kanalnamen.",
    "Discord-Kanal-ID",
  ],
  stats_user_channel: [
    "Nutzerzähler",
    "Dieser Kanal zeigt die Anzahl der Nutzer im Kanalnamen.",
    "Discord-Kanal-ID",
  ],
  stats_interval: [
    "Aktualisierungsintervall",
    "Ab 10 Minuten, damit Kanalnamen innerhalb der Discord-Limits aktualisiert werden.",
    "600",
  ],
  guild_log_channel: [
    "Server-Beitritte & Austritte",
    "Nachrichten, wenn der Bot einem Server beitritt oder ihn verlässt.",
    "Discord-Kanal-ID",
  ],
  command_log_webhook: [
    "Befehlsprotokoll",
    "Sende ausgeführte Befehle an einen Discord-Webhook. Leer lassen zum Deaktivieren.",
    "https://discord.com/api/webhooks/…",
  ],
  error_log_channel: [
    "Fehlerprotokoll",
    "Empfängt unbehandelte Fehler bei der Ausführung von Befehlen.",
    "Discord-Kanal-ID",
  ],
  report_channel: [
    "Bug-Meldungen",
    "Hier werden Meldungen aus dem /report-Befehl zugestellt.",
    "Discord-Kanal-ID",
  ],
  premium_role: [
    "Premium-Rolle",
    "Diese Rolle wird bei aktiver Mitgliedschaft auf dem Support-Server vergeben. Leer lassen ohne Rollenvergabe.",
    "Discord-Rollen-ID",
  ],
  support_server_invite: [
    "Support-Server",
    "Einladung in Hilfenachrichten und im Dashboard-Footer.",
    "https://discord.gg/…",
  ],
  bot_invite_url: [
    "Bot hinzufügen",
    "Einladungslink für die Schaltflächen zum Hinzufügen des Bots.",
    "https://discord.com/oauth2/authorize?…",
  ],
  default_prefix: [
    "Standard-Präfix",
    "Neue Server starten mit diesem Präfix. Bestehende Server behalten ihren eigenen Präfix.",
    ">",
  ],
  status_rotation: [
    "Wechselnder Bot-Status",
    "Wechselt alle 30 Sekunden zwischen den vorgesehenen Statusnachrichten.",
    "",
  ],
};
function validate(setting: SettingEntry, value: string): string {
  const raw = value.trim();
  if (raw.length > 2048)
    return "Der Wert darf höchstens 2048 Zeichen enthalten.";
  if (setting.kind === "channel" || setting.key === "premium_role")
    return raw && !/^\d{17,20}$/.test(raw)
      ? "Bitte eine gültige Discord-ID mit 17 bis 20 Ziffern verwenden."
      : "";
  if (setting.kind === "number")
    return !/^\d+$/.test(raw) || Number(raw) < 600 || Number(raw) > 86400
      ? "Bitte 600 bis 86400 Sekunden eingeben."
      : "";
  if (setting.key === "default_prefix")
    return !raw || raw.length > 10 || /\s/.test(raw)
      ? "Bitte 1 bis 10 Zeichen ohne Leerzeichen eingeben."
      : "";
  if (
    raw &&
    (setting.key.endsWith("url") ||
      ["support_server_invite", "command_log_webhook"].includes(setting.key))
  ) {
    try {
      const url = new URL(raw);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        /\s/.test(raw)
      )
        return "Bitte einen gültigen HTTPS-Link verwenden.";
      if (
        setting.key === "command_log_webhook" &&
        (![
          "discord.com",
          "discordapp.com",
          "canary.discord.com",
          "ptb.discord.com",
        ].includes(url.hostname) ||
          !url.pathname.startsWith("/api/webhooks/"))
      )
        return "Bitte die URL eines Discord-Webhooks eingeben.";
    } catch {
      return "Bitte einen gültigen HTTPS-Link verwenden.";
    }
  }
  return "";
}

export function BotSettingsPanel() {
  const locale = useWebsiteLocale();
  const [settings, setSettings] = useState<SettingEntry[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [filter, setFilter] = useState<"all" | "changed" | "locked">("all");
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const changed = settings.filter(
    (s) => !s.env_override && (draft[s.key] ?? "") !== s.value,
  );
  const guard = useSaveGuard(changed.length, "botsettings-save-bar");
  const errors = Object.fromEntries(
    changed.map((s) => [s.key, validate(s, draft[s.key] ?? "")]),
  );
  const invalid = Object.values(errors).some(Boolean);
  const groups = useMemo(
    () => Array.from(new Set(settings.map((s) => s.group))),
    [settings],
  );
  const visible = settings.filter((s) => {
    const copy = COPY[s.key];
    return (
      (group === "all" || s.group === group) &&
      (filter !== "changed" || changed.some((item) => item.key === s.key)) &&
      (filter !== "locked" || s.env_override) &&
      `${copy?.[0] || s.label} ${copy?.[1] || s.description} ${GROUPS[s.group]?.title || s.group} ${s.key} ${translateWebsiteText(copy?.[0] || s.label, "en")} ${translateWebsiteText(copy?.[1] || s.description, "en")}`
        .toLocaleLowerCase("de")
        .includes(query.toLocaleLowerCase("de").trim())
    );
  });
  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await api.getBotSettings();
      setSettings(data.settings || []);
      setDraft(
        Object.fromEntries(
          (data.settings || []).map((s: SettingEntry) => [s.key, s.value]),
        ),
      );
      setLoadedAt(new Date());
    } catch (err: any) {
      setError(
        err?.message || "Die Einstellungen konnten nicht geladen werden.",
      );
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const save = async () => {
    if (saving || invalid || !changed.length) return;
    const payload = Object.fromEntries(
      changed.map((s) => [s.key, draft[s.key].trim()]),
    );
    setSaving(true);
    try {
      await api.updateBotSettings(payload);
      setSettings((current) =>
        current.map((s) =>
          s.key in payload
            ? { ...s, value: payload[s.key], effective: payload[s.key] }
            : s,
        ),
      );
      setDraft((current) => ({ ...current, ...payload }));
      setLoadedAt(new Date());
      toast.success(
        `${changed.length} Einstellung${changed.length === 1 ? "" : "en"} gespeichert.`,
      );
    } catch (err: any) {
      toast.error(
        err?.message || "Die Änderungen konnten nicht gespeichert werden.",
      );
    } finally {
      setSaving(false);
    }
  };
  const discard = () =>
    setDraft(Object.fromEntries(settings.map((s) => [s.key, s.value])));
  const edit = (key: string, value: string) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const jump = (key: string) => {
    setQuery(""); setGroup("all"); setFilter("all");
    requestAnimationFrame(() => {
      const target = document.getElementById(`bot-setting-${key}`);
      target?.scrollIntoView({ block: "center" });
      target?.focus({ preventScroll: true });
    });
  };
  if (loading) return <Skeleton rows={7} />;
  if (error) return <LoadError message={error} onRetry={() => void load()} />;
  return (
    <>
      <Split ratio="aside">
        <nav className="adm-index adm-sticky" aria-label="Einstellungsbereiche">
          {["all", ...groups].map((key) => <button key={key} type="button" aria-current={group === key || undefined} onClick={() => setGroup(key)}>
            <span>{key === "all" ? "Alle Einstellungen" : GROUPS[key]?.title || key}</span><small>{key === "all" ? settings.length : settings.filter((s) => s.group === key).length}</small>
          </button>)}
        </nav>
        <Stack>
          <Toolbar>
            <SearchField value={query} onChange={setQuery} placeholder="Einstellung suchen" />
            <Segmented label="Auswahl" value={filter} onChange={setFilter} options={[{ value: "all", label: "Alle" }, { value: "changed", label: "Geändert", count: changed.length || undefined }, { value: "locked", label: "Fest vorgegeben" }]} />
          </Toolbar>
          {invalid && <Notice tone="bad" title="Bitte korrigiere diese Angaben">
            <ul>{changed.filter((s) => errors[s.key]).map((s) => <li key={s.key}><button type="button" className="adm-link" onClick={() => jump(s.key)}>{COPY[s.key]?.[0] || s.label}</button>: {errors[s.key]}</li>)}</ul>
          </Notice>}
          {groups.map((key) => {
            const entries = visible.filter((s) => s.group === key);
            if (!entries.length) return null;
            return <Section key={key} title={GROUPS[key]?.title || key} hint={GROUPS[key]?.description} flush>
              {entries.map((setting) => <SettingRow key={setting.key} setting={setting} value={setting.env_override ? setting.effective : (draft[setting.key] ?? "")}
                dirty={changed.some((s) => s.key === setting.key)} error={errors[setting.key]} saving={saving} onEdit={(value) => edit(setting.key, value)} />)}
            </Section>;
          })}
          {!visible.length && <Section><Empty title={filter === "changed" ? "Nichts geändert" : "Keine Einstellung gefunden"} action={<Button onClick={() => { setQuery(""); setGroup("all"); setFilter("all"); }}>Alle Einstellungen zeigen</Button>} /></Section>}
          {loadedAt && <p className="adm-small adm-muted">Stand {loadedAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}</p>}
        </Stack>
      </Split>
      <StickySaveBar
        id="botsettings-save-bar"
        count={changed.length}
        busy={saving}
        blocked={invalid ? "Bitte korrigiere zuerst die markierten Felder." : null}
        shake={guard.shake}
        onDiscard={discard}
        onSave={() => void save()}
      />
    </>
  );
}

function SettingRow({ setting, value, dirty, error, saving, onEdit }: {
  setting: SettingEntry; value: string; dirty: boolean; error?: string; saving: boolean; onEdit: (value: string) => void;
}) {
  const [revealed, setRevealed] = useState(false);
  const [label, description, placeholder] = COPY[setting.key] || [setting.label, setting.description, setting.default];
  const id = `bot-setting-${setting.key}`, secret = setting.key === "command_log_webhook", isId = setting.kind === "channel" || setting.key === "premium_role";
  const disabled = saving || setting.env_override;
  const show = (raw: string) => setting.kind === "bool" ? raw === "true" ? "An" : "Aus" : raw || "Nicht eingerichtet";
  return (
    <div className="adm-config" data-dirty={dirty || undefined}>
      <div>
        <label htmlFor={id}>{label}</label>
        <p id={`${id}-help`}>{description}</p>
        {setting.env_override && <Status tone="idle">In der Installation festgelegt, hier nicht änderbar</Status>}
      </div>
      <div>
        {setting.kind === "bool" ? <span className="adm-actions" style={{ justifyContent: "flex-end" }}><span className="adm-small adm-muted">{value === "true" ? "An" : "Aus"}</span><Toggle id={id} label={label} aria-describedby={`${id}-help`} checked={value === "true"} disabled={disabled} onChange={(next) => onEdit(String(next))} /></span>
          : <span className="adm-input-row">
            <Input id={id} value={value} onChange={(event) => onEdit(event.target.value)} disabled={disabled} type={secret && !revealed ? "password" : setting.kind === "number" ? "number" : "text"}
              inputMode={isId ? "numeric" : undefined} min={setting.kind === "number" ? 600 : undefined} max={setting.kind === "number" ? 86400 : undefined} maxLength={isId ? 20 : setting.key === "default_prefix" ? 10 : 2048}
              autoComplete="off" spellCheck={false} placeholder={placeholder || "Nicht eingerichtet"} aria-invalid={Boolean(error) || undefined} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`} />
            {setting.kind === "number" && <span className="adm-small adm-muted">Sek.</span>}
            {secret && <IconButton icon={revealed ? EyeOff : Eye} label={revealed ? "Webhook verbergen" : "Webhook anzeigen"} onClick={() => setRevealed(!revealed)} />}
          </span>}
        {error && <p role="alert" id={`${id}-error`} data-error>{error}</p>}
        {!setting.env_override && (dirty || value !== setting.default) && <div className="adm-config-note">
          <span>{dirty && !secret ? <>Bisher: <span data-no-translate={setting.kind !== "bool" && Boolean(setting.effective) || undefined}>{show(setting.effective)}</span></> : ""}</span>
          {dirty ? <button type="button" disabled={saving} onClick={() => onEdit(setting.value)}>Zurücksetzen</button> : <button type="button" disabled={saving} onClick={() => onEdit(setting.default)}>{setting.default ? "Standard verwenden" : "Wert leeren"}</button>}
        </div>}
      </div>
    </div>
  );
}
