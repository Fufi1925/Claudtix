"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import React, { useState } from "react";
import { Boxes, Check, Folder, Hash, Search, Settings2, Users, Volume2 } from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { translateWebsiteText } from "@/lib/i18n/dom-translations";
import styles from "./template-workspace.module.css";

export type Feature = { key: string; label: string; entries: number; group?: string; tables?: string[] };
export type Options = { roles: boolean; channels: boolean; permissions: boolean; features: boolean; wipe: boolean };
export type TemplateEntry = { id: number; name: string; description: string; visibility: string; locked: boolean; blocked?: boolean; blocked_reason?: string; mine?: boolean; author_name?: string; uses: number; created_at: number; summary: { channels?: number; categories?: number; roles?: number; features?: number }; payload?: any; votes?: { up: number; down: number; own: number } };
export const DEFAULT_OPTIONS: Options = { roles: true, channels: true, permissions: true, features: true, wipe: false };
const names: Record<string, [string, string]> = {
  welcome: ["Willkommen", "Welcome"], leave: ["Abschied", "Goodbye"], joindm: ["Willkommens-DM", "Welcome DM"], autorole: ["Autorollen", "Auto roles"],
  applications: ["Bewerbungen", "Applications"], verification: ["Verifizierung & Sicherheit", "Verification & security"], automod: ["Automod", "Auto moderation"], antinuke: ["Anti-Nuke", "Anti-Nuke"], logging: ["Protokolle", "Logging"],
  leveling: ["Leveling", "Leveling"], autoreact: ["Auto-Reaktionen", "Auto reactions"], autoresponder: ["Auto-Antworten", "Auto replies"], teamlist: ["Teamliste", "Team list"], teamupdate: ["Team-Update", "Team updates"],
  vanityroles: ["Status-Rollen", "Status roles"], customroles: ["Eigene Rollen", "Custom roles"], invcrole: ["Sprachkanal-Rollen", "Voice roles"], noprefix: ["Ohne Präfix", "No prefix"], nickname: ["Nickname-Regeln", "Nickname rules"],
  j2c: ["Join to Create", "Join to Create"], anonchat: ["Anonymer Chat", "Anonymous chat"], tickets: ["Tickets & Nutzerauswahl", "Tickets & user selection"], supportqueue: ["Support-Warteraum", "Support waiting room"], honeypot: ["Honeypot", "Honeypot"],
  music: ["Musik", "Music"], prefix: ["Befehlspräfix", "Command prefix"], settings: ["Server-Einstellungen", "Server settings"], invites: ["Einladungs-Logs", "Invite logs"],
  sticky: ["Sticky-Nachrichten", "Sticky messages"], "activity-check": ["Aktivitäts-Check", "Activity check"], shifts: ["Schichtsystem", "Shifts"], "server-stats": ["Server-Statistiken", "Server stats"], "custom-commands": ["Eigene Befehle", "Custom commands"], booster: ["Booster", "Boosters"], nightmode: ["Nachtmodus", "Night mode"], jail: ["Jail", "Jail"],
};
export function useTemplateLocale() {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "en" ? en : de;
  return { language, t, message: (value: string) => translateWebsiteText(value, language), label: (feature: Feature) => names[feature.key]?.[language === "en" ? 1 : 0] || feature.label };
}
export function Stats({ counts }: { counts: { channels?: number; categories?: number; roles?: number; features?: number } }) {
  const { t } = useTemplateLocale();
  return <div className={styles.stats}>{[
    [Hash, counts.channels || 0, t("Kanäle", "Channels")], [Folder, counts.categories || 0, t("Kategorien", "Categories")], [Users, counts.roles || 0, t("Rollen", "Roles")], [Settings2, counts.features || 0, t("Funktionen", "Modules")],
  ].map(([Icon, count, label]: any) => <div className={styles.stat} key={label}><Icon size={16} /><strong>{count}</strong><span>{label}</span></div>)}</div>;
}
export function Option({ checked, onChange, title, hint, disabled = false }: { checked: boolean; onChange: (v: boolean) => void; title: string; hint: string; disabled?: boolean }) {
  return <label className={styles.option}><DashboardToggle checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /><span><strong>{title}</strong><small>{hint}</small></span></label>;
}
export function FeaturePicker({ features, chosen, onChange, disabled = false }: { features: Feature[]; chosen: Record<string, boolean>; onChange: (next: Record<string, boolean>) => void; disabled?: boolean }) {
  const { t, label } = useTemplateLocale();
  const [query, setQuery] = useState("");
  const visible = features.filter(item => `${label(item)} ${item.group || ""}`.toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()));
  const groups = [...new Set(visible.map(item => item.group || "Sonstiges"))];
  const groupLabel = (name: string) => ({ Begrüßung: t("Begrüßung", "Welcome"), Sicherheit: t("Sicherheit", "Security"), Mitmachen: t("Community & Team", "Community & team"), Rollen: t("Rollen", "Roles"), Kanäle: t("Kanäle & Support", "Channels & support"), Sonstiges: t("Weitere Funktionen", "More modules") }[name] || name);
  const many = (items: Feature[], value: boolean) => onChange({ ...chosen, ...Object.fromEntries(items.map(item => [item.key, value])) });
  if (!features.length) return <div className={styles.empty}><Boxes size={23} /><p className={styles.hint}>{t("Keine gespeicherten Modul-Einstellungen vorhanden.", "No saved module settings found.")}</p></div>;
  return <div className={styles.features}>
    <div className={styles.featureHead}><span className={styles.badge}>{features.filter(f => chosen[f.key]).length}/{features.length} {t("ausgewählt", "selected")}</span><div className={styles.toolbar}><button type="button" className={styles.textButton} disabled={disabled} onClick={() => many(features, true)}>{t("Alle", "All")}</button><button type="button" className={styles.textButton} disabled={disabled} onClick={() => many(features, false)}>{t("Keine", "None")}</button></div></div>
    <label className={styles.search}><Search size={15} /><input className={styles.input} value={query} onChange={e => setQuery(e.target.value)} placeholder={t("Funktion suchen …", "Search modules …")} aria-label={t("Funktion suchen", "Search modules")} /></label>
    {groups.map((group, index) => { const items = visible.filter(f => (f.group || "Sonstiges") === group); return <details className={styles.group} key={group} open={index < 2 || !!query}><summary>{groupLabel(group)}<span>{items.filter(f => chosen[f.key]).length}/{items.length}</span></summary><div className={styles.groupActions}><button type="button" className={styles.textButton} disabled={disabled} onClick={() => many(items, true)}>{t("Gruppe auswählen", "Select group")}</button><button type="button" className={styles.textButton} disabled={disabled} onClick={() => many(items, false)}>{t("Abwählen", "Deselect")}</button></div>{items.map(feature => <label key={feature.key} className={styles.feature}><DashboardToggle checked={!!chosen[feature.key]} disabled={disabled} onChange={e => onChange({ ...chosen, [feature.key]: e.target.checked })} /><span>{label(feature)}</span><small>{feature.entries} {t("Einträge", "entries")}</small></label>)}</details>; })}
    {!visible.length && <p className={styles.hint}>{t("Keine Funktion gefunden.", "No matching modules.")}</p>}
  </div>;
}
export function Structure({ payload }: { payload: any }) {
  const { t } = useTemplateLocale();
  const categories = (payload?.categories || []).map((c: any) => typeof c === "string" ? c : c.name);
  const channels: any[] = payload?.channels || [];
  const groups = [...new Set(["", ...categories, ...channels.map(c => c.category || "")])].filter(name => categories.includes(name) || channels.some(c => (c.category || "") === name));
  return <div className={styles.stack}>
    <div className={styles.structure}>{groups.map((group: any, index) => <details key={`${group}-${index}`} open={index === 0}><summary>{group || t("Ohne Kategorie", "Uncategorized")} · {channels.filter(c => (c.category || "") === group).length}</summary><ul className={styles.list}>{channels.filter(c => (c.category || "") === group).map((channel, i) => <li key={`${channel.name}-${i}`}>{channel.kind === "voice" ? <Volume2 size={13} /> : <Hash size={13} />}<span>{channel.name}</span></li>)}</ul></details>)}</div>
    {!!payload?.roles?.length && <div className={styles.tags}>{payload.roles.map((role: any, index: number) => <span key={`${role.name}-${index}`} className={styles.role}><i style={{ background: /^#[a-f\d]{6}$/i.test(role.colour || "") ? role.colour : "#999" }} />{role.name}</span>)}</div>}
  </div>;
}
export function Steps({ current, reached, onGo, running = false }: { current: number; reached: number; onGo: (step: number) => void; running?: boolean }) {
  const { t } = useTemplateLocale();
  const labels = [t("Übersicht", "Overview"), t("Auswahl", "Selection"), t("Prüfung", "Review"), t("Übernehmen", "Apply")];
  return <ol className={styles.steps} aria-label={t("Übernahme in vier Schritten", "Apply in four steps")}>{labels.map((label, i) => <li key={label}><button type="button" aria-current={current === i + 1 ? "step" : undefined} disabled={running || i + 1 >= 4 || i + 1 > reached || current === i + 1} onClick={() => onGo(i + 1)}><b>{i + 1 < current ? <Check size={13} /> : i + 1}</b><span>{label}</span></button></li>)}</ol>;
}
