"use client";

import { useWebsiteLocale, websiteLocale } from "@/lib/i18n/locale";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { ChevronRight, Crown, ExternalLink, Search, X } from "lucide-react";
import { compareGuildMembers } from "@/lib/guild-sorting";

export interface GuildEntry {
  id: string;
  name: string;
  icon: string | null;
  banner?: string | null;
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
  const [brokenIcon, setBrokenIcon] = useState("");
  const [brokenBanner, setBrokenBanner] = useState("");
  const banner = guild.banner && /^(?:a_)?[a-f0-9]{32}$/i.test(guild.banner)
    ? `https://cdn.discordapp.com/banners/${guild.id}/${guild.banner}.webp?size=1024`
    : "";
  const src = guild.icon
    ? /^https?:\/\//i.test(guild.icon)
      ? guild.icon
      : `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128`
    : null;
  const contents = (
    <>
      {banner && banner !== brokenBanner && (
        <Image className="sh-cover" src={banner} alt="" width={1024} height={576}
          unoptimized onError={() => setBrokenBanner(banner)} />
      )}
      <div className="ct-server-avatar">
        {src && src !== brokenIcon ? (
          <Image src={src} alt="" width={64} height={64} unoptimized onError={() => setBrokenIcon(src)} />
        ) : (
          <b aria-hidden="true">{Array.from(guild.name)[0]?.toUpperCase()}</b>
        )}

      </div>
      <div className="ct-server-copy">
        <h3 data-no-translate dir="auto">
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
          aria-label={guild.premiumFrozen ? (language === "de" ? "Premium pausiert" : "Premium paused") : "Premium"}
        />
      )}
      <ChevronRight size={19} className="ct-server-open" aria-hidden="true" />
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
      <OpeningServer />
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
  const de = language === "de";
  const search = useRef<HTMLInputElement>(null);
  const [filterBy, setFilterBy] = useState<"all" | "active" | "available">("all");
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
  const visible = groups.filter(group => group.entries.length && (filterBy === "all" || group.online === (filterBy === "active")));
  const total = visible.reduce((n, group) => n + group.entries.length, 0);
  const filters = [
    ["all", de ? "Alle" : "All"],
    ["active", de ? "Verbunden" : "Connected"],
    ["available", de ? "Verfügbar" : "Available"],
  ] as const;
  const reset = () => {
    setQuery("");
    search.current?.focus();
  };
  return (
    <div className="ct-server-selection sh-selection" data-no-translate>
      <div className="sh-tools">
        <div className="sh-filters" role="group" aria-label={de ? "Server filtern" : "Filter servers"}>
          {filters.map(([id, label]) => (
            <button type="button" key={id} aria-pressed={filterBy === id} onClick={() => setFilterBy(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="ct-server-search">
          <Search size={18} aria-hidden="true" />
          <input ref={search} value={query} onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Escape" && query) { e.stopPropagation(); reset(); } }}
            placeholder={de ? "Name oder Server-ID" : "Name or server ID"}
            aria-label={de ? "Server nach Name oder ID suchen" : "Search servers by name or ID"} />
          {query && <button type="button" onClick={reset} aria-label={de ? "Suche löschen" : "Clear search"}>
            <X size={17} />
          </button>}
        </div>
      </div>
      <span className="sr-only" role="status">{de ? `${total} Server gefunden` : `Servers found: ${total}`}</span>
      {visible.map((group) => (
        <section key={group.title}>
          <h2>{group.title} <span>{group.entries.length}</span></h2>
          <div className="ct-server-grid">
            {group.entries.map((guild) => (
              <ServerCard key={guild.id} guild={guild} inviteUrl={inviteUrl} />
            ))}
          </div>
        </section>
      ))}
      {!total && <div className="sh-empty">
        <h2>{de ? "Keine passenden Server" : "No matching servers"}</h2>
        <button type="button" onClick={() => {setFilterBy("all"); reset();}}>
          {de ? "Alle Server anzeigen" : "Show all servers"}
        </button>
      </div>}
    </div>
  );
}

function OpeningServer() {
  const { pending } = useLinkStatus();
  const { language } = useLanguage();
  return pending ? (
    <span className="sh-opening" role="status">
      <span className="sr-only">{language === "de" ? "Server wird geöffnet …" : "Opening server…"}</span>
    </span>
  ) : null;
}
