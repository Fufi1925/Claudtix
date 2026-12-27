"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { WebsiteSeasonSettings } from "@/components/season/website-season-settings";
import { WebsiteSelect } from "@/components/ui/website-select";
import { normalizeAdminAccent, useAccountAccent } from "@/components/account-accent-provider";
import { Group, LoadError, Loading, Row, SaveStatus, Segmented, useAccountCopy, type SaveState } from "@/components/account-ui";

const DEFAULTS = {
  language: "de", theme: "dark", admin_accent: "white", timezone: "Europe/Berlin",
  number_format: "de-DE", date_format: "medium", start_page: "/dashboard",
};
type Preferences = typeof DEFAULTS;
type Key = keyof Preferences;
const KEYS = Object.keys(DEFAULTS) as Key[];
const TIMEZONES: [string, string, string][] = [
  ["Europe/Berlin", "Berlin", "Berlin"], ["Europe/London", "London", "London"], ["UTC", "UTC", "UTC"],
  ["America/New_York", "New York", "New York"], ["America/Los_Angeles", "Los Angeles", "Los Angeles"], ["Asia/Tokyo", "Tokio", "Tokyo"],
];

function applyTheme(theme: string) {
  const value = theme === "light" ? "light" : "dark";
  try { localStorage.setItem("dashboard-theme", value); } catch { /* active for this visit */ }
  document.documentElement.dataset.theme = value;
  document.documentElement.style.colorScheme = value;
  window.dispatchEvent(new CustomEvent("dashboard-theme-change", { detail: value }));
}

function publishPreferences(value: Preferences) {
  try {
    localStorage.setItem("account-timezone", value.timezone);
    localStorage.setItem("account-number-format", value.number_format);
    localStorage.setItem("account-date-format", value.date_format);
    localStorage.setItem("account-start-page", value.start_page);
  } catch { /* the account copy remains authoritative */ }
  window.dispatchEvent(new CustomEvent("account-preferences-change", { detail: value }));
}

function clean(data: any): Preferences {
  const next = { ...DEFAULTS };
  for (const key of KEYS) if (typeof data?.[key] === "string") next[key] = data[key];
  next.admin_accent = normalizeAdminAccent(data?.admin_accent);
  return next;
}

export function AccountPreferencesPanel({ userId }: { userId: string }) {
  const { t, api: text } = useAccountCopy();
  const { language, setLanguage } = useLanguage();
  const { previewAccent, commitAccent } = useAccountAccent();
  const [form, setForm] = useState<Preferences | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SaveState>("idle");
  const [error, setError] = useState("");
  const stored = useRef<Preferences>(DEFAULTS);
  const waiting = useRef<Partial<Preferences>>({});
  const running = useRef(false);

  const apply = useCallback((value: Preferences) => {
    setLanguage(value.language as "de" | "en");
    applyTheme(value.theme);
    commitAccent(normalizeAdminAccent(value.admin_accent));
    publishPreferences(value);
  }, [setLanguage, commitAccent]);

  useEffect(() => {
    let active = true;
    setFailed(false);
    api.getAccountPreferences(userId).then(data => {
      if (!active) return;
      stored.current = clean(data);
      setForm(stored.current);
      apply(stored.current);
    }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [userId, attempt, apply]);

  // The main navigation can switch theme and language while this panel is open.
  useEffect(() => {
    const sync = (event: Event) => {
      const theme = (event as CustomEvent<string>).detail;
      if (theme === "dark" || theme === "light") setForm(old => (old && old.theme !== theme ? { ...old, theme } : old));
    };
    window.addEventListener("dashboard-theme-change", sync);
    return () => window.removeEventListener("dashboard-theme-change", sync);
  }, []);
  useEffect(() => { setForm(old => (old && old.language !== language ? { ...old, language } : old)); }, [language]);

  /** One request at a time; later choices are merged and always win. */
  const flush = async () => {
    if (running.current) return;
    running.current = true;
    let kept = true;
    setState("saving"); setError("");
    while (Object.keys(waiting.current).length) {
      const patch = waiting.current;
      waiting.current = {};
      try {
        const saved = clean(await api.saveAccountPreferences(userId, patch));
        const missed = (Object.keys(patch) as Key[]).some(key => saved[key] !== patch[key]);
        if (missed) throw new Error("");
        stored.current = saved;
        kept = true;
        commitAccent(normalizeAdminAccent({ ...saved, ...waiting.current }.admin_accent));
        publishPreferences({ ...saved, ...waiting.current });
      } catch (reason: any) {
        // Put only the failed choices back; anything picked meanwhile is still sent.
        const next = { ...stored.current, ...waiting.current };
        setForm(next);
        apply(next);
        kept = false;
        setError(text(reason?.message) || t("Nicht gespeichert. Die vorherige Auswahl gilt weiter.", "Not saved. Your previous choice is still active."));
      }
    }
    running.current = false;
    setState(kept ? "saved" : "idle");
  };

  const set = (key: Key, value: string) => {
    if (!form || form[key] === value) return;
    setForm(old => old && { ...old, [key]: value });
    if (key === "language") setLanguage(value as "de" | "en");
    if (key === "theme") applyTheme(value);
    if (key === "admin_accent") previewAccent(normalizeAdminAccent(value));
    waiting.current = { ...waiting.current, [key]: value };
    void flush();
  };

  useEffect(() => {
    if (state !== "saved") return;
    const timer = window.setTimeout(() => setState("idle"), 2600);
    return () => window.clearTimeout(timer);
  }, [state]);

  const preview = form && (form.date_format === "iso"
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: form.timezone }).format(new Date())
    : new Intl.DateTimeFormat(form.number_format, { timeZone: form.timezone, dateStyle: form.date_format === "short" ? "short" : form.date_format === "long" ? "full" : "medium", timeStyle: "short" }).format(new Date()));

  const select = (key: Key, label: string, options: [string, string][]) => <Row label={label}>
    <WebsiteSelect aria-label={label} value={form![key]} onChange={event => set(key, event.target.value)} wrapperClassName="ct-select">
      {options.map(([value, name]) => <option key={value} value={value} translate="no">{name}</option>)}
    </WebsiteSelect>
  </Row>;

  return <>
    {failed ? <LoadError onRetry={() => setAttempt(value => value + 1)}>{t("Deine Einstellungen konnten nicht geladen werden.", "Your settings couldn’t be loaded.")}</LoadError>
      : !form ? <Loading rows={6} /> : <>
        <div className="ct-save-line">{error ? <p className="ct-error" role="alert">{error}</p> : <p>{t("Änderungen gelten sofort auf allen deinen Geräten.", "Changes apply right away on all your devices.")}</p>}<SaveStatus state={state} /></div>
        <Group title={t("Darstellung", "Appearance")} note={t("Die Akzentfarbe gilt im Admin-Dashboard für Buttons, Symbole und Diagramme.", "The accent color applies to buttons, icons and charts in the admin dashboard.")}>
          <Row label={t("Design", "Theme")}><Segmented label={t("Design", "Theme")} value={form.theme} onChange={value => set("theme", value)}
            options={[{ value: "dark", label: t("Dunkel", "Dark") }, { value: "light", label: t("Hell", "Light") }]} /></Row>
          <Row label={t("Akzentfarbe", "Accent color")}><Segmented label={t("Akzentfarbe", "Accent color")} value={form.admin_accent} onChange={value => set("admin_accent", value)}
            options={[{ value: "white", label: t("Weiß", "White") }, { value: "orange", label: "Orange" }]} /></Row>
        </Group>
        <Group title={t("Sprache und Region", "Language and region")} note={<>{t("So sieht es aus:", "Preview:")} {preview} · {new Intl.NumberFormat(form.number_format).format(1234567.89)}</>}>
          <Row label={t("Sprache", "Language")}><Segmented label={t("Sprache", "Language")} value={form.language} onChange={value => set("language", value)}
            options={[{ value: "de", label: "Deutsch" }, { value: "en", label: "English" }]} /></Row>
          {select("timezone", t("Zeitzone", "Time zone"), TIMEZONES.map(([value, de, en]) => [value, t(de, en)]))}
          {select("date_format", t("Datum", "Date"), [["short", t("Kurz", "Short")], ["medium", t("Standard", "Standard")], ["long", t("Ausführlich", "Long")], ["iso", "ISO 8601"]])}
          {select("number_format", t("Zahlen", "Numbers"), [["de-DE", t("Deutsch", "German")], ["en-GB", t("Britisch", "British")], ["en-US", t("Amerikanisch", "American")]])}
        </Group>
        <Group title={t("Nach dem Anmelden", "After signing in")}>
          {select("start_page", t("Startseite", "Start page"), [["/dashboard", "Dashboard"], ["/dashboard/guilds", t("Serverübersicht", "Server list")], ["/konto", t("Mein Konto", "My account")], ["/status", t("Bot-Status", "Bot status")]])}
        </Group>
      </>}
    <Group title={t("Jahreszeit", "Season")}><WebsiteSeasonSettings /></Group>
  </>;
}
