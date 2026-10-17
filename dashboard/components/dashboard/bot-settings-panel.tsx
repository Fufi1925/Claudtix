"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  Check,
  ChevronDown,
  Crown,
  Eye,
  EyeOff,
  Hash,
  Link2,
  Loader2,
  LockKeyhole,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";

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
  { title: string; description: string; icon: typeof Settings2 }
> = {
  Statistics: {
    title: "Statistiken",
    description: "Halte deine Server- und Nutzerzähler aktuell.",
    icon: Activity,
  },
  Logging: {
    title: "Protokolle & Meldungen",
    description: "Lege fest, wo Ereignisse, Fehler und Bug-Meldungen ankommen.",
    icon: ShieldCheck,
  },
  Premium: {
    title: "Premium",
    description:
      "Verknüpfe die Premium-Mitgliedschaft mit deinem Support-Server.",
    icon: Crown,
  },
  Branding: {
    title: "Öffentliche Links",
    description: "Deine Einladungen für Support und Bot-Installation.",
    icon: Link2,
  },
  Behaviour: {
    title: "Bot-Verhalten",
    description:
      "Passe die Grundeinstellungen für neue Server und den Bot-Status an.",
    icon: Settings2,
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
const card = "rounded-2xl border border-white/[0.08] bg-[#131313]";
const button =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40";
const field =
  "w-full rounded-xl border border-white/10 bg-black/20 px-3 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-sky-400/60 focus:ring-2 focus:ring-sky-400/10 disabled:opacity-50";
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
  const [filter, setFilter] = useState("all");
  const [revealed, setRevealed] = useState(false);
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
  if (loading)
    return (
      <div
        role="status"
        className="grid min-h-80 place-content-center justify-items-center gap-3 text-sm text-slate-400"
      >
        <Loader2 className="animate-spin text-sky-300" />
        Bot-Einstellungen werden geladen …
      </div>
    );
  if (error)
    return (
      <div role="alert" className={cn(card, "space-y-4 p-6")}>
        <h3 className="font-semibold text-white">
          Einstellungen nicht erreichbar
        </h3>
        <p className="text-sm text-red-300">{error}</p>
        <button onClick={() => void load()} className={button}>
          <RefreshCw size={14} />
          Erneut laden
        </button>
      </div>
    );
  return (
    <section className="space-y-5">
      <header className={cn(card, "overflow-hidden")}>
        <div className="flex flex-wrap items-start justify-between gap-5 p-5 sm:p-7">
          <div className="flex max-w-xl gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-sky-400/20 bg-sky-400/10 text-sky-300">
              <SlidersHorizontal size={23} />
            </span>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-sky-300">
                Globale Konfiguration
              </p>
              <h3 className="mt-1 text-xl font-semibold text-white sm:text-2xl">
                Steuere deinen Bot.
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Zähler, Protokolle, Einladungen und Verhalten – an einem Ort.
                Diese Einstellungen gelten für den gesamten Bot.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              disabled={saving || changed.length > 0}
              onClick={() => void load()}
              className={button}
              title={
                changed.length
                  ? "Änderungen zuerst speichern oder verwerfen"
                  : "Gespeicherte Werte neu laden"
              }
            >
              <RefreshCw size={14} />
              Aktualisieren
            </button>
            <DashboardPrimaryAction><button
              disabled={saving || !changed.length || invalid}
              onClick={() => void save()}
              className={cn(
                button,
                "border-sky-400/30 bg-sky-400/10 text-sky-200",
              )}
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : changed.length ? (
                <Save size={14} />
              ) : (
                <Check size={14} />
              )}
              {saving
                ? "Speichert …"
                : changed.length
                  ? "Änderungen speichern"
                  : "Alles gespeichert"}
            </button></DashboardPrimaryAction>
          </div>
        </div>
        <div className="grid grid-cols-2 divide-x divide-white/[0.06] border-t border-white/[0.06] bg-black/10 sm:grid-cols-4">
          {[
            [settings.length, "Einstellungen"],
            [
              settings.filter((s) => !s.env_override && s.value !== s.default)
                .length,
              "Individuell gesetzt",
            ],
            [
              settings.filter((s) => s.env_override).length,
              "Im Deployment verwaltet",
            ],
            [changed.length, "Offene Änderungen"],
          ].map(([value, label]) => (
            <div key={label} className="px-5 py-4">
              <strong className="text-xl font-semibold text-white">
                {value}
              </strong>
              <p className="mt-1 text-[11px] text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </header>
      <div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className={cn(card, "p-3 lg:sticky lg:top-5")}>
          <p className="px-3 pb-3 pt-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Bereiche
          </p>
          <nav
            aria-label="Einstellungsbereiche"
            className="flex gap-1 overflow-x-auto lg:flex-col"
          >
            <button
              onClick={() => setGroup("all")}
              aria-pressed={group === "all"}
              className={cn(
                button,
                "shrink-0 justify-between border-transparent",
                group === "all" && "bg-white/[0.06] text-white",
              )}
            >
              <span className="flex items-center gap-2">
                <Settings2 size={15} />
                Alle Einstellungen
              </span>
              <span className="text-slate-500">{settings.length}</span>
            </button>
            {groups.map((key) => {
              const meta = GROUPS[key];
              const Icon = meta?.icon || Settings2;
              return (
                <button
                  key={key}
                  onClick={() => setGroup(key)}
                  aria-pressed={group === key}
                  className={cn(
                    button,
                    "shrink-0 justify-between border-transparent",
                    group === key && "bg-sky-400/10 text-sky-200",
                  )}
                >
                  <span className="flex items-center gap-2">
                    <Icon size={15} />
                    {meta?.title || key}
                  </span>
                  <span className="text-slate-500">
                    {settings.filter((s) => s.group === key).length}
                  </span>
                </button>
              );
            })}
          </nav>
          <p className="hidden border-t border-white/[0.06] px-3 pt-4 text-[11px] leading-5 text-slate-500 lg:block">
            {loadedAt
              ? `Stand: ${loadedAt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`
              : ""}
            <br />
            Änderungen werden gemeinsam gespeichert.
          </p>
        </aside>
        <div className="min-w-0 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative flex-1">
              <Search
                size={16}
                className="absolute left-3 top-3.5 text-slate-500"
              />
              <input
                aria-label="Einstellungen durchsuchen"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Einstellung suchen …"
                className={cn(field, "pl-10")}
              />
            </label>
            <WebsiteSelect
              aria-label="Einstellungen filtern"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className={cn(field, "sm:w-52")}
            >
              <option value="all">Alle Werte</option>
              <option value="changed">
                Offene Änderungen ({changed.length})
              </option>
              <option value="locked">Deployment-Vorgaben</option>
            </WebsiteSelect>
          </div>
          {groups.map((key) => {
            const entries = visible.filter((s) => s.group === key);
            if (!entries.length) return null;
            const meta = GROUPS[key];
            const Icon = meta?.icon || Settings2;
            return (
              <section
                key={key}
                className={cn(card, "overflow-hidden")}
                aria-labelledby={`settings-${key}`}
              >
                <header className="flex items-start gap-3 border-b border-white/[0.06] px-5 py-5">
                  <Icon size={18} className="mt-0.5 shrink-0 text-slate-400" />
                  <div>
                    <h4
                      id={`settings-${key}`}
                      className="font-semibold text-white"
                    >
                      {meta?.title || key}
                    </h4>
                    <p className="mt-1 text-xs leading-5 text-slate-500">
                      {meta?.description ||
                        "Globale Einstellungen für diesen Bereich."}
                    </p>
                  </div>
                </header>
                <div className="divide-y divide-white/[0.06]">
                  {entries.map((setting) => {
                    const [label, description, placeholder] = COPY[
                      setting.key
                    ] || [setting.label, setting.description, setting.default];
                    const value = setting.env_override
                      ? setting.effective
                      : (draft[setting.key] ?? "");
                    const isDirty = changed.some((s) => s.key === setting.key);
                    const disabled = saving || setting.env_override;
                    const secret = setting.key === "command_log_webhook";
                    const id = `bot-setting-${setting.key}`;
                    return (
                      <div
                        key={setting.key}
                        className={cn(
                          "grid gap-4 px-5 py-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] xl:gap-8",
                          isDirty && "bg-sky-400/[0.025]",
                        )}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={id}
                              className="text-sm font-medium text-white"
                            >
                              {label}
                            </label>
                            {isDirty && (
                              <span className="rounded-md bg-sky-400/10 px-2 py-0.5 text-[10px] text-sky-300">
                                Geändert
                              </span>
                            )}
                            {setting.env_override && (
                              <span className="flex items-center gap-1 rounded-md bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">
                                <LockKeyhole size={10} />
                                Deployment
                              </span>
                            )}
                          </div>
                          <p
                            id={`${id}-help`}
                            className="mt-2 max-w-md text-xs leading-5 text-slate-500"
                          >
                            {description}
                          </p>
                        </div>
                        <div className="min-w-0">
                          {setting.kind === "bool" ? (
                            <button
                              id={id}
                              role="switch"
                              aria-checked={value === "true"}
                              aria-describedby={`${id}-help`}
                              disabled={disabled}
                              onClick={() =>
                                edit(
                                  setting.key,
                                  value === "true" ? "false" : "true",
                                )
                              }
                              className={cn(
                                "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm transition disabled:opacity-50",
                                value === "true"
                                  ? "border-sky-400/25 bg-sky-400/10 text-sky-200"
                                  : "border-white/10 text-slate-400",
                              )}
                            >
                              <span>
                                {value === "true" ? "Aktiviert" : "Deaktiviert"}
                              </span>
                              <span
                                aria-hidden="true"
                                className={cn(
                                  "flex h-5 w-9 items-center rounded-full px-0.5",
                                  value === "true"
                                    ? "justify-end bg-sky-400"
                                    : "bg-slate-700",
                                )}
                              >
                                <i className="h-4 w-4 rounded-full bg-white" />
                              </span>
                            </button>
                          ) : (
                            <div className="relative">
                              <input
                                id={id}
                                value={value}
                                onChange={(e) =>
                                  edit(setting.key, e.target.value)
                                }
                                disabled={disabled}
                                type={
                                  secret && !revealed
                                    ? "password"
                                    : setting.kind === "number"
                                      ? "number"
                                      : "text"
                                }
                                inputMode={
                                  setting.kind === "channel" ||
                                  setting.key === "premium_role"
                                    ? "numeric"
                                    : undefined
                                }
                                min={
                                  setting.kind === "number" ? 600 : undefined
                                }
                                max={
                                  setting.kind === "number" ? 86400 : undefined
                                }
                                maxLength={
                                  setting.kind === "channel" ||
                                  setting.key === "premium_role"
                                    ? 20
                                    : setting.key === "default_prefix"
                                      ? 10
                                      : 2048
                                }
                                autoComplete="off"
                                spellCheck={false}
                                placeholder={
                                  placeholder || "Nicht eingerichtet"
                                }
                                aria-invalid={!!errors[setting.key]}
                                aria-describedby={`${id}-help${errors[setting.key] ? ` ${id}-error` : ""}`}
                                className={cn(
                                  field,
                                  "pr-11",
                                  errors[setting.key] && "border-red-400/60",
                                )}
                              />
                              {secret ? (
                                <button
                                  type="button"
                                  aria-label={
                                    revealed
                                      ? "Webhook verbergen"
                                      : "Webhook anzeigen"
                                  }
                                  onClick={() => setRevealed(!revealed)}
                                  className="absolute right-3 top-3.5 text-slate-500 hover:text-white"
                                >
                                  {revealed ? (
                                    <EyeOff size={16} />
                                  ) : (
                                    <Eye size={16} />
                                  )}
                                </button>
                              ) : setting.kind === "channel" ||
                                setting.key === "premium_role" ? (
                                <Hash
                                  size={15}
                                  className="absolute right-3 top-3.5 text-slate-600"
                                />
                              ) : setting.kind === "number" ? (
                                <span className="absolute right-3 top-3.5 text-xs text-slate-500">
                                  Sek.
                                </span>
                              ) : null}
                            </div>
                          )}
                          {errors[setting.key] && (
                            <p
                              role="alert"
                              id={`${id}-error`}
                              className="mt-2 text-xs text-red-300"
                            >
                              {errors[setting.key]}
                            </p>
                          )}
                          {setting.env_override ? (
                            <p className="mt-2 text-[11px] leading-5 text-amber-200/70">
                              Dieser Wert wird im Deployment geändert und hat
                              Vorrang vor Dashboard-Werten.
                            </p>
                          ) : (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>
                                {isDirty
                                  ? "Noch nicht gespeichert"
                                  : value
                                    ? "Gespeicherter Wert"
                                    : "Nicht eingerichtet"}
                              </span>
                              {value !== setting.default && (
                                <button
                                  disabled={saving}
                                  onClick={() =>
                                    edit(setting.key, setting.default)
                                  }
                                  className="inline-flex items-center gap-1 hover:text-slate-200 disabled:opacity-40"
                                >
                                  <RotateCcw size={11} />
                                  {setting.default
                                    ? "Standard verwenden"
                                    : "Wert leeren"}
                                </button>
                              )}
                            </div>
                          )}
                          {isDirty && !secret && (
                            <div className="mt-3 flex items-start gap-2 rounded-lg bg-black/20 p-2.5 text-[11px] text-slate-500">
                              <ArrowDownRight size={13} className="shrink-0" />
                              <span className="min-w-0 break-all">
                                Aktuell wirksam:{" "}
                                <span className="text-slate-300">
                                  {setting.kind === "bool"
                                    ? setting.effective === "true"
                                      ? "Aktiviert"
                                      : "Deaktiviert"
                                    : setting.effective || "Nicht eingerichtet"}
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
          {!visible.length && (
            <div className={cn(card, "p-8 text-center")}>
              <Search size={24} className="mx-auto text-slate-600" />
              <h4 className="mt-3 font-medium text-white">
                Keine passenden Einstellungen
              </h4>
              <p className="mt-2 text-xs text-slate-500">
                Passe die Suche oder den Filter an.
              </p>
              <button
                className={cn(button, "mt-4")}
                onClick={() => {
                  setQuery("");
                  setGroup("all");
                  setFilter("all");
                }}
              >
                Alle Einstellungen zeigen
              </button>
            </div>
          )}
          {changed.length > 0 && (
            <details className={cn(card, "p-4")}>
              <summary className="flex cursor-pointer list-none items-center justify-between text-sm text-slate-300">
                {changed.length} offene Änderung
                {changed.length === 1 ? "" : "en"} ansehen
                <ChevronDown size={15} />
              </summary>
              <ul className="mt-3 space-y-2">
                {changed.map((s) => (
                  <li
                    key={s.key}
                    className="flex items-center justify-between gap-3 text-xs text-slate-500"
                  >
                    <span>{COPY[s.key]?.[0] || s.label}</span>
                    <button
                      disabled={saving}
                      onClick={() => edit(s.key, s.value)}
                      className="flex items-center gap-1 text-slate-300 hover:text-white"
                    >
                      <RotateCcw size={12} />
                      Zurücksetzen
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </div>
      <StickySaveBar
        id="botsettings-save-bar"
        count={changed.length}
        busy={saving}
        blocked={
          invalid
            ? "Bitte korrigiere die markierten Felder vor dem Speichern."
            : null
        }
        shake={guard.shake}
        onDiscard={discard}
        onSave={() => void save()}
      />
    </section>
  );
}
