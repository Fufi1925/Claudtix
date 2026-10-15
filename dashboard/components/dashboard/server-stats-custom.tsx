"use client";

import { Crown, Plus, Trash2, Volume2 } from "lucide-react";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { RolePicker } from "@/components/dashboard/pickers";
import { useWebsiteText } from "@/lib/i18n/use-website-text";
import styles from "./server-stats-custom.module.css";

export type RoleStatDraft = { id: string; name: string; emoji: string; role_id: string; enabled: boolean };
type RoleOption = { id: string; name: string; count: number | null };
const EMOJIS = ["👥", "⭐", "🎮", "🛡️", "💎", "🎨", "🏆", "🤝"];

export function roleStatsFrom(data: any): RoleStatDraft[] {
  return (data?.custom_counters || []).map((entry: any) => ({
    id: String(entry.id), name: String(entry.name), emoji: String(entry.emoji || ""),
    role_id: String(entry.role_id), enabled: Boolean(entry.enabled),
  }));
}

export function roleStatName(entry: RoleStatDraft, count: number | null) {
  return `${entry.emoji ? entry.emoji + " " : ""}${entry.name || "…"}: ${count ?? "—"}`;
}

export function ServerStatsCustom({ guildId, entries, onChange, data, saving }: {
  guildId: string; entries: RoleStatDraft[]; onChange: (next: RoleStatDraft[]) => void; data: any; saving: boolean;
}) {
  const t = useWebsiteText();
  const premium = Boolean(data.premium);
  const limit = data.custom_limit || 20;
  const roles: RoleOption[] = data.role_options || [];
  const blocked = saving || !data.can_manage_channels;
  const update = (id: string, patch: Partial<RoleStatDraft>) => onChange(entries.map(entry => entry.id === id ? { ...entry, ...patch } : entry));

  return <section className={styles.section}>
    <div className="cloudtix-security-subheading">
      <div><h2>{t("Eigene Rollen-Zähler")}</h2><p>{t("Name, Emoji und Rolle wählen. CloudTIX zählt Personen mit dieser Rolle automatisch – ohne Bots.")}</p></div>
      <span className="cloudtix-settings-badge"><Crown size={11} /> Premium</span>
    </div>
    <div className={styles.toolbar}>
      <span>{entries.length} / {limit}</span>
      <button type="button" className="cloudtix-workspace-action is-secondary" disabled={blocked || !premium || entries.length >= limit}
        onClick={() => onChange([...entries, { id: crypto.randomUUID(), name: "", emoji: "👥", role_id: "", enabled: true }])}>
        <Plus size={15} />{t("Rollen-Zähler hinzufügen")}
      </button>
    </div>
    {!premium && <div className={styles.premium}>
      <Crown size={20} /><div><strong>{t("Deine eigenen Statistiken mit Premium")}</strong><p>{t("Zeige zum Beispiel die Anzahl deines Teams, deiner Spieler oder deiner VIPs als eigenen Sprachkanal an.")}</p></div>
      <Link href={`/dashboard/guild/${guildId}/premium`} className="cloudtix-workspace-action is-secondary">{t("Premium ansehen")}</Link>
    </div>}
    {entries.length === 0 && premium && <p className={styles.empty}>{t("Noch kein eigener Zähler. Füge eine Rolle hinzu und gestalte ihren Statistikkanal.")}</p>}
    <div className={styles.list}>
      {entries.map((entry, index) => {
        const role = roles.find(option => option.id === entry.role_id);
        const saved = data.custom_counters?.find((item: any) => item.id === entry.id);
        const missing = Boolean(entry.role_id && !role);
        return <article key={entry.id} className={styles.card}>
          <header><div><span className={styles.index}>{index + 1}</span><strong data-no-translate>{entry.name || t("Neuer Rollen-Zähler")}</strong></div>
            <div className={styles.actions}>
              <Switch aria-label={t("Rollen-Zähler aktivieren")} checked={entry.enabled}
                disabled={blocked || (!premium && !entry.enabled)} onCheckedChange={enabled => update(entry.id, { enabled })} />
              <button type="button" disabled={blocked} className={styles.remove} title={t("Zähler entfernen")} aria-label={t("Zähler entfernen")}
                onClick={() => onChange(entries.filter(item => item.id !== entry.id))}><Trash2 size={16} /></button>
            </div>
          </header>
          <fieldset disabled={blocked || !premium} className={styles.fields}>
            <div className={styles.name}><label htmlFor={`stat-name-${entry.id}`}>{t("Name des Zählers")}</label>
              <input id={`stat-name-${entry.id}`} value={entry.name} maxLength={60} placeholder={t("Zum Beispiel: Teammitglieder")}
                className="cloudtix-workspace-field" onChange={event => update(entry.id, { name: event.target.value })} /></div>
            <div className={styles.icon}><label htmlFor={`stat-emoji-${entry.id}`}>{t("Emoji")}</label>
              <input id={`stat-emoji-${entry.id}`} value={entry.emoji} maxLength={24} placeholder="👥" className="cloudtix-workspace-field"
                onChange={event => update(entry.id, { emoji: event.target.value })} /></div>
            <div className={styles.role} role="group" aria-label={t("Zu zählende Rolle")}>
              <p className={styles.label}>{t("Zu zählende Rolle")}</p>
              <RolePicker guildId={guildId} value={entry.role_id} options={roles} searchable disabled={blocked || !premium}
                placeholder={t("Rolle auswählen")} onChange={id => update(entry.id, { role_id: id || "" })} />
            </div>
            <div className={styles.emojiChoices} aria-label={t("Emoji auswählen")}>
              {EMOJIS.map(icon => <button key={icon} type="button" aria-pressed={entry.emoji === icon} onClick={() => update(entry.id, { emoji: icon })}>{icon}</button>)}
              <span>{t("Normale Emojis verwenden. Custom-Emojis werden in Kanalnamen nicht als Bild angezeigt.")}</span>
            </div>
          </fieldset>
          {missing && <p className={styles.warning} role="alert">{t("Diese Rolle wurde gelöscht. Wähle eine andere Rolle oder entferne den Zähler.")}</p>}
          <div className={styles.preview}><Volume2 size={16} /><span data-no-translate>{roleStatName(entry, role?.count ?? null)}</span>
            <small>{!premium ? t("Premium pausiert") : !entry.enabled ? t("Deaktiviert") : t("Vorschau")}</small></div>
          {saved?.channel_name && <p className={styles.saved}>{t("Aktueller Kanal:")} <span data-no-translate>{saved.channel_name}</span></p>}
        </article>;
      })}
    </div>
    <p className={styles.note}>{t("Änderungen werden mit Speichern übernommen. Beim Entfernen wird nur der zugehörige Statistikkanal gelöscht.")}</p>
  </section>;
}
