"use client";

import { useWebsiteLocale, websiteLocale } from "@/lib/i18n/locale";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Crown, ExternalLink, Search, X } from "lucide-react";
import { compareGuildMembers } from "@/lib/guild-sorting";

export interface GuildEntry {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  hasBot: boolean;
  memberCount: number | null;
  premium?: boolean;
  premiumFrozen?: boolean;
}

function ServerCard({
  guild,
  inviteUrl,
}: {
  guild: GuildEntry;
  inviteUrl: string;
}) {
  const { language } = useLanguage();
  const src = guild.icon
    ? /^https?:\/\//i.test(guild.icon)
      ? guild.icon
      : `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`
    : null;
  const contents = (
    <>
      <div className="ct-server-avatar">
        {src ? (
          <Image src={src} alt="" width={52} height={52} unoptimized />
        ) : (
          <b aria-hidden="true">{guild.name.slice(0, 1).toUpperCase()}</b>
        )}
        <i data-connected={guild.hasBot} />
      </div>
      <div className="ct-server-copy">
        <h3 data-no-translate title={guild.name}>
          {guild.name}
        </h3>
        <p>
          {guild.hasBot ? (
            guild.memberCount !== null
              ? `${guild.memberCount.toLocaleString(websiteLocale())} ${language === "de" ? "Mitglieder" : "members"}`
              : language === "de" ? "Server verwalten" : "Manage server"
          ) : (
            <>
              <ExternalLink size={12} />
              {language === "de" ? "CloudTIX hinzufügen" : "Add CloudTIX"}
            </>
          )}
        </p>
      </div>
      {(guild.premium || guild.premiumFrozen) && (
        <Crown
          size={16}
          className="ct-server-crown"
          aria-label={guild.premiumFrozen ? "Premium pausiert" : "Premium"}
        />
      )}
      <ArrowRight size={16} className="ct-server-open" aria-hidden="true" />
    </>
  );
  return guild.hasBot ? (
    <Link
      data-cloudy-guild-id={guild.id}
      data-cloudy-guild-name={guild.name}
      className="ct-server-tile"
      href={`/dashboard/guild/${guild.id}`}
      prefetch={false}
    >
      {contents}
      {guild.memberCount !== null && <span className="sr-only">{language === "de" ? "Server verwalten" : "Manage server"}</span>}
    </Link>
  ) : (
    <a
      className="ct-server-tile is-missing"
      href={`${inviteUrl}${inviteUrl.includes("?") ? "&" : "?"}guild_id=${guild.id}&disable_guild_select=true`}
      target="_blank"
      rel="noopener noreferrer"
    >
      {contents}
    </a>
  );
}

export function GuildGrid({
  connected,
  missing,
  inviteUrl,
}: {
  connected: GuildEntry[];
  missing: GuildEntry[];
  inviteUrl: string;
}) {
  useWebsiteLocale();
  const { language } = useLanguage();
  const [query, setQuery] = useState("");
  const normalize = (value: string) =>
    value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const groups = useMemo(() => {
    const needle = normalize(query.trim());
    const filter = (items: GuildEntry[]) =>
      items
        .filter(
          (g) =>
            !needle ||
            normalize(g.name).includes(needle) ||
            g.id.includes(needle),
        )
        .sort(compareGuildMembers);
    return [
      { title: language === "de" ? "Mit CloudTIX verbunden" : "Connected to CloudTIX", entries: filter(connected), online: true },
      {
        title: language === "de" ? "CloudTIX hinzufügen" : "Add CloudTIX",
        entries: filter(missing),
        online: false,
      },
    ];
  }, [connected, missing, query, language]);
  return (
    <div className="ct-server-selection">
      <label className="ct-server-search">
        <Search size={18} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Server suchen …"
          aria-label="Server nach Name oder ID suchen"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label="Suche löschen"
          >
            <X size={16} />
          </button>
        )}
      </label>
      {groups.map((group) => (
        <section key={group.title}>
          <h2 className="ct-server-divider">
            <i data-connected={group.online} />
            <span>
              {group.title} ({group.entries.length})
            </span>
          </h2>
          <div className="ct-server-grid">
            {group.entries.map((guild) => (
              <ServerCard key={guild.id} guild={guild} inviteUrl={inviteUrl} />
            ))}
          </div>
          {!group.entries.length && (
            <p className="ct-muted">
              {query
                ? "Keine passenden Server in dieser Gruppe."
                : group.online
                  ? "Noch kein Server mit CloudTIX verbunden."
                  : "CloudTIX ist auf allen verfügbaren Servern installiert."}
            </p>
          )}
        </section>
      ))}
    </div>
  );
}
