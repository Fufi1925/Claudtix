"use client";

/** Was eine Person bei der Anmeldung ausdrücklich freigegeben hat: Berechtigungen und verknüpfte Konten. */

import React from "react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { Empty, Facts, Notice, Section, Status } from "./admin-ui";

type Connection = { id: string; name?: string; type: string; verified?: boolean; visibility?: number; friend_sync?: boolean; show_activity?: boolean; two_way_link?: boolean };
type Membership = {
  guild_id: string; nick?: string; avatar?: string; joined_at?: string; premium_since?: string; communication_disabled_until?: string;
  roles: string[]; pending?: boolean; deaf?: boolean; mute?: boolean; flags?: number;
};
export type OwnerOAuthSnapshot = {
  source: string; captured_at: number; expires_at: number; complete: boolean; scopes: string[];
  profile: Record<string, string | number | boolean>;
  guilds: { id: string; name: string; icon: string | null; owner: boolean; permissions: string }[];
  connections?: Connection[]; memberships?: Membership[]; connections_complete?: boolean; memberships_complete?: boolean;
  collection_status?: "collecting" | "ready" | "partial";
};

/** Öffnet nur Profile, die im Discord-Profil sichtbar sind und deren Adresse eindeutig feststeht. */
export function connectionUrl(connection: Connection) {
  if (connection.visibility !== 1) return null;
  const name = connection.name || "";
  if (connection.type === "github" && /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(name)) return `https://github.com/${encodeURIComponent(name)}`;
  if (connection.type === "twitch" && /^[A-Za-z0-9_]{1,25}$/.test(name)) return `https://www.twitch.tv/${encodeURIComponent(name)}`;
  if (connection.type === "steam" && /^[0-9]{17}$/.test(connection.id)) return `https://steamcommunity.com/profiles/${connection.id}`;
  if (connection.type === "youtube" && /^UC[A-Za-z0-9_-]{22}$/.test(connection.id)) return `https://www.youtube.com/channel/${connection.id}`;
  if (connection.type === "reddit" && /^[A-Za-z0-9_-]{3,20}$/.test(name)) return `https://www.reddit.com/user/${encodeURIComponent(name)}`;
  return null;
}

export function OwnerOAuthDetails({ snapshot, section }: { snapshot: OwnerOAuthSnapshot; section: "permissions" | "connections" }) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const bool = (value?: boolean) => value === undefined ? "—" : value ? t("Ja", "Yes") : t("Nein", "No");
  if (section === "permissions") {
    const descriptions: Record<string, string> = {
      identify: t("Discord-Profil und Konto-ID", "Discord profile and account ID"),
      email: t("E-Mail-Adresse des Discord-Kontos", "Email address of the Discord account"),
      connections: t("Verknüpfte Konten", "Connected accounts"),
      guilds: t("Serverliste mit eigenen Rechten", "Server list with own permissions"),
      "guilds.members.read": t("Eigene Rollen, Nickname und Beitrittsdatum", "Own roles, nickname and join date"),
      "guilds.join": t("Beitritt über die Pull-Funktion", "Joining through the pull feature"),
    };
    return <Section title={t("Freigegebene Berechtigungen", "Granted permissions")}>
      {snapshot.collection_status === "collecting" && <Notice>{t("Weitere Daten werden noch abgerufen. Suche die ID gleich noch einmal.", "More data is still being collected. Search the ID again shortly.")}</Notice>}
      {snapshot.collection_status === "partial" && <Notice tone="warn">{t("Ein Teil ließ sich nicht abrufen. Ein leeres Feld heißt nicht, dass es nichts gibt.", "Some data could not be retrieved. An empty field does not mean there is nothing.")}</Notice>}
      <Facts items={snapshot.scopes.map((scope) => [<span key={scope} className="adm-code">{scope}</span>, descriptions[scope] || scope])} />
    </Section>;
  }
  const connections = snapshot.connections || [];
  return <Section title={t("Verknüpfte Konten", "Connected accounts")} hint={snapshot.connections_complete ? t("Aus der letzten Freigabe, vollständig abgerufen.", "From the last authorization, fully retrieved.") : t("Der Abruf ist nicht vollständig.", "Collection is incomplete.")} flush>
    {!snapshot.scopes.includes("connections") ? <Empty title={t("Nicht freigegeben", "Not authorized")}>{t("Daten erscheinen, wenn die Person sich neu anmeldet und zustimmt.", "Data appears once the person signs in again and agrees.")}</Empty>
      : !connections.length ? <Empty title={snapshot.connections_complete ? t("Kein Konto verknüpft", "No connected account") : t("Noch keine Kontodaten", "No account data yet")} />
        : <ul className="adm-rows">{connections.map((connection, index) => {
          const url = connectionUrl(connection);
          return <li key={`${connection.type}-${connection.id}-${index}`} className="adm-row"><details className="adm-lookup-row">
            <summary><span className="adm-row-text"><b>{connection.name || connection.id}</b><small>{connection.type}</small></span>{connection.verified && <Status tone="ok">{t("Von Discord bestätigt", "Verified by Discord")}</Status>}</summary>
            <Facts items={[
              [t("Konto-ID", "Account ID"), connection.id], [t("Im Profil sichtbar", "Visible on profile"), connection.visibility === undefined ? "—" : bool(connection.visibility === 1)],
              [t("Freunde synchronisieren", "Sync friends"), bool(connection.friend_sync)], [t("Aktivität anzeigen", "Show activity"), bool(connection.show_activity)], [t("Beidseitig verknüpft", "Two-way link"), bool(connection.two_way_link)],
              ...(url ? [[t("Profil", "Profile"), <a key="u" className="adm-link" href={url} target="_blank" rel="noopener noreferrer">{url.replace("https://", "")}</a>] as [React.ReactNode, React.ReactNode]] : []),
            ]} /></details></li>;
        })}</ul>}
  </Section>;
}
