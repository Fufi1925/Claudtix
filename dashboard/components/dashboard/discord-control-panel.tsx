"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { SettingsFormActions } from "./settings-form-actions";
import { DashboardHeadingContent } from "./dashboard-page-header";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";
import { api } from "@/lib/api";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import type { DiscordControlOverview, DiscordControlSettings } from "@/lib/discord-control";
import styles from "./claudex.module.css";
import local from "./discord-control.module.css";

type CopyField = "sticky_title" | "sticky_text" | "review_title" | "review_text";

export function DiscordControlPanel({ guildId }: { guildId: string }) {
  const { language } = useLanguage();
  const t = (de: string, en: string) => language === "de" ? de : en;
  const [data, setData] = useState<DiscordControlOverview | null>(null);
  const [draft, setDraft] = useState<DiscordControlSettings | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.discordControl(guildId, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      setData(result);
      setDraft(result.settings);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Request failed.");
    });
    return () => controller.abort();
  }, [guildId, retry]);

  function update<K extends keyof DiscordControlSettings>(key: K, value: DiscordControlSettings[K]) {
    setDraft(current => current && { ...current, [key]: value });
    setStatus("");
  }

  async function save() {
    if (!draft || busy || !dirty || !canSave) return;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const result = await api.saveDiscordControl(guildId, draft);
      setData(result);
      setDraft(result.settings);
      setStatus(result.warning || t("Einstellungen gespeichert.", "Settings saved."));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t("Speichern fehlgeschlagen.", "Save failed."));
    } finally {
      setBusy(false);
    }
  }

  function copyField(key: CopyField, label: string, placeholder: string) {
    if (!draft) return null;
    return <label>{label}
      {key.endsWith("_title")
        ? <input value={draft[key]} placeholder={placeholder} maxLength={80} onChange={event => update(key, event.target.value)} />
        : <textarea value={draft[key]} placeholder={placeholder} maxLength={500} onChange={event => update(key, event.target.value)} />}
    </label>;
  }

  const title = t("Discord Kontrolle", "Discord Check");
  const presetSticky = t("Schreib deinen Roblox-@Benutzernamen in diesen Kanal.", "Post your Roblox @username in this channel.");
  const presetReview = t("Ein Teammitglied prüft die Anfrage.", "A team member will review this request.");
  const dirty = Boolean(draft && JSON.stringify(draft) !== JSON.stringify(data?.settings));
  const canSave = Boolean(draft && (!draft.enabled || (draft.channel_id && draft.team_role_ids.length)));
  return (
    <section className={`${styles.page} ${local.page}`} data-no-translate="true" aria-busy={busy}>
      <DashboardHeadingContent>
        <header className={styles.intro}>
          <div>
            <h1>{title}</h1>
            <p>{t("Lass dein Team Roblox-Profile aus einem Discord-Kanal prüfen.", "Have your team review Roblox profiles from a Discord channel.")}</p>
          </div>
        </header>
      </DashboardHeadingContent>
      {error && !dirty && <div className={styles.error} role="alert">{error}</div>}
      <div role="status">{status && <p className={styles.success}>{status}</p>}</div>
      {!data && (error
        ? <button className={styles.secondary} onClick={() => { setError(""); setRetry(value => value + 1); }}>{t("Erneut laden", "Try again")}</button>
        : <p className={styles.loading} role="status">{t("Einstellungen werden geladen …", "Loading settings…")}</p>)}
      {data && draft && <div className={styles.grid}>
        <form className={styles.card} onSubmit={event => { event.preventDefault(); void save(); }}>
          <h2>{t("Kanal und Team", "Channel and team")}</h2>
          <fieldset className={local.fields} disabled={busy}>
            <label className={`${styles.toggle} ${local.toggle}`}>
              <DashboardToggle checked={draft.enabled} onChange={event => update("enabled", event.target.checked)} />
              {t("Discord Kontrolle aktivieren", "Enable Discord Check")}
            </label>
            <label>{t("Textkanal", "Text channel")}
              <WebsiteSelect value={draft.channel_id ?? ""} onChange={event => update("channel_id", event.target.value || null)}>
                <option value="">{t("Textkanal auswählen", "Select a text channel")}</option>
                {data.channels.map(channel => <option key={channel.id} translate="no" value={channel.id}>#{channel.name}</option>)}
              </WebsiteSelect>
            </label>
            <label>{t("Teamrolle hinzufügen", "Add a review role")}
              <WebsiteSelect value="" disabled={draft.team_role_ids.length >= 5} onChange={event => {
                if (event.target.value) update("team_role_ids", [...draft.team_role_ids, event.target.value]);
              }}>
                <option value="">{t("Rolle auswählen", "Select a role")}</option>
                {data.roles.filter(role => !draft.team_role_ids.includes(role.id)).map(role => <option key={role.id} translate="no" value={role.id}>{role.name}</option>)}
              </WebsiteSelect>
              <small>{t("Bis zu fünf Rollen. Diese Rollen werden benachrichtigt und dürfen entscheiden.", "Up to five roles. These roles are notified and can decide the review.")}</small>
            </label>
            {draft.team_role_ids.length > 0 && <ul className={local.roles}>
              {draft.team_role_ids.map(id => {
                const name = data.roles.find(role => role.id === id)?.name ?? t("Entfernte Rolle", "Deleted role");
                return <li key={id}><span>{name}</span>
                  <button type="button" className={styles.secondary} aria-label={t(`Rolle ${name} entfernen`, `Remove role ${name}`)} onClick={() => update("team_role_ids", draft.team_role_ids.filter(role => role !== id))}>
                    {t("Entfernen", "Remove")}
                  </button>
                </li>;
              })}
            </ul>}
            <label>{t("Reaktion nach Annahme", "Approval reaction")}
              <WebsiteSelect value={draft.reaction_emoji_id ?? ""} onChange={event => update("reaction_emoji_id", event.target.value || null)}>
                <option value="">{t("✅ Grüner Haken", "✅ Green check mark")}</option>
                {data.emojis.map(emoji => <option key={emoji.id} translate="no" value={emoji.id}>:{emoji.name}:</option>)}
              </WebsiteSelect>
            </label>
          </fieldset>
          <fieldset className={local.fields} disabled={busy}>
            <legend>{t("Discord-Nachrichten", "Discord messages")}</legend>
            {copyField("sticky_title", t("Titel der Sticky-Nachricht", "Sticky message title"), title)}
            {copyField("sticky_text", t("Text der Sticky-Nachricht", "Sticky message text"), presetSticky)}
            {copyField("review_title", t("Titel der Teamkarte", "Review card title"), title)}
            {copyField("review_text", t("Text der Teamkarte", "Review card text"), presetReview)}
          </fieldset>
          <SettingsFormActions dirty={dirty} busy={busy} error={dirty ? error : ""}
            blocked={canSave ? "" : t("Wähle zum Aktivieren einen Kanal und mindestens eine Teamrolle.", "Select a channel and at least one review role to enable this feature.")}
            onDiscard={() => { setDraft(data.settings); setError(""); setStatus(""); }} />
        </form>
        <aside className={styles.card}>
          <h2><ClipboardCheck size={18} aria-hidden="true" />{t("Ablauf im Kanal", "What happens in the channel")}</h2>
          <ol className={local.steps}>
            <li>{t("Mitglied schreibt den Roblox-@Benutzernamen und bestätigt das Profil privat.", "The member posts their Roblox @username and confirms their profile privately.")}</li>
            <li>{t("Die Teamkarte zeigt den Roblox-Avatar und das verlinkte Profil. Mitglied und Teamrollen werden erwähnt.", "The review card shows the Roblox avatar and profile link. The member and review roles are mentioned.")}</li>
            <li>{t("Bei Annahme verschwindet die Teamkarte. Die ursprüngliche Nachricht erhält die eingestellte Reaktion.", "On approval, the review card is removed and the original message receives the selected reaction.")}</li>
          </ol>
          <p className={local.hint}>{t("Die Anleitung bleibt automatisch unten im gewählten Kanal.", "The instructions automatically stay at the bottom of the selected channel.")}</p>
        </aside>
      </div>}
    </section>
  );
}
