"use client";

import { ChevronDown } from "lucide-react";
import { DiscordEmojiText } from "./discord-emoji";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import styles from "./ticket-workspace.module.css";

const BUTTONS: Record<string, string> = { "1": "#5865f2", "2": "#4e5058", "3": "#248046", "4": "#da373c" };

/** Zeigt den Entwurf des Panels so, wie Mitglieder ihn in Discord sehen. */
export function TicketPanelPreview({ panel }: { panel: any }) {
  const en = useWebsiteLocale() === "en-GB";
  const t = (de: string, enText: string) => en ? enText : de;
  const topics = (panel.categories || []).filter((topic: any) => topic.settings?.active !== false);
  return <section className={styles.preview} data-no-translate aria-label={t("Panel-Vorschau", "Panel preview")}>
    <h3>{t("So sieht es in Discord aus", "How it looks in Discord")}</h3>
    {panel.settings?.layout ? (
      <p className={styles.previewNote}>{t("Dieses Panel nutzt ein eigenes Nachrichten-Design. Das genaue Ergebnis siehst du nach dem Senden.", "This panel uses its own message design. Send it to see the exact result.")}</p>
    ) : (
      <div className={styles.discord} data-discord-preview>
        {panel.embed_title?.trim() && <h4><DiscordEmojiText text={panel.embed_title} /></h4>}
        {panel.embed_description?.trim() && <p><DiscordEmojiText text={panel.embed_description} /></p>}
        {/^https:\/\//.test(panel.embed_image_url || "") && <img src={panel.embed_image_url} alt="" />}
        {panel.panel_type && panel.panel_type !== "button"
          ? <span className={styles.discordSelect}>{panel.select_placeholder?.trim() || (t("Thema auswählen", "Choose a topic"))}<ChevronDown size={18} aria-hidden="true" /></span>
          : topics.map((topic: any) => <span key={topic.category_id} className={styles.discordButton} style={{ background: BUTTONS[String(topic.button_style || 2)] }}>
            <DiscordEmojiText text={`${topic.emoji ? `${topic.emoji} ` : ""}${topic.name}`} />
          </span>)}
        {!topics.length && <p>{t("Füge eine Kategorie hinzu, damit Mitglieder ein Ticket öffnen können.", "Add a category so members can open a ticket.")}</p>}
      </div>
    )}
  </section>;
}
