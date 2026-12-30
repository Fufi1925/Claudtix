"use client";

import { useWebsiteLocale, websiteLocale } from "@/lib/i18n/locale";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link, { useLinkStatus } from "next/link";
import { ChevronRight, Crown, ExternalLink, Search, Star, X } from "lucide-react";
import { compareGuildMembers } from "@/lib/guild-sorting";
import { guildIconUrl } from "@/lib/guild-icon";
import { useFavoriteServer } from "@/lib/favorite-server";
import { FavoriteServer } from "@/components/dashboard/favorite-server";
import { DashboardCoinSummary } from "@/components/coins/dashboard-summary";

export interface GuildEntry {
  id: string;
  name: string;
  icon: string | null;
  banner?: string | null;
  owner: boolean;
  hasBot: boolean;
  /** Access was granted in CloudTIX, not through Discord permissions. */
  delegated?: boolean;
  memberCount: number | null;
  premium?: boolean;
  premiumFrozen?: boolean;
}

function ServerCard({
  guild,
  inviteUrl,
  favorite,
  onFavorite,
}: {
  guild: GuildEntry;
  inviteUrl: string;
  favorite: boolean;
  onFavorite: (guildId: string) => void;
}) {
  const { language } = useLanguage();
  const [brokenIcon, setBrokenIcon] = useState("");
  const [brokenBanner, setBrokenBanner] = useState("");
  const banner = guild.banner && /^(?:a_)?[a-f0-9]{32}$/i.test(guild.banner)
    ? `https://cdn.discordapp.com/banners/${guild.id}/${guild.banner}.webp?size=1024`
    : "";
  const src = guildIconUrl(guild);
  const contents = (
    <>
      {banner && banner !== brokenBanner && (
        <Image className="sh-cover" src={banner} alt="" width={1024} height={576}
          unoptimized onError={() => setBrokenBanner(banner)} />
      )}
      {/* Without a banner the icon lends the card its colours. */}
      {!(banner && banner !== brokenBanner) && src && src !== brokenIcon && (
        <Image className="sh-glow" src={src} alt="" width={64} height={64} unoptimized />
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
    <div className="sh-item" data-theme-fixed>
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
    <button type="button" className="sh-star" aria-pressed={favorite}
      onClick={() => onFavorite(favorite ? "" : guild.id)}
      title={language === "de" ? "Lieblingsserver" : "Favourite server"}
      aria-label={language === "de" ? `${guild.name} als Lieblingsserver` : `${guild.name} as favourite server`}>
      <Star size={17} aria-hidden="true" />
    </button>
    </div>
  ) : (
    <a
      className="ct-server-tile is-missing"
      data-theme-fixed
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
  userId,
}: {
  connected: GuildEntry[];
  missing: GuildEntry[];
  inviteUrl: string;
  userId?: string;
}) {
  useWebsiteLocale();
  const { language } = useLanguage();
  const [query, setQuery] = useState("");
  const de = language === "de";
  const [favoriteId, setFavorite] = useFavoriteServer(userId);
  // Until somebody chooses, the largest community takes the prominent place.
  const chosen = connected.find((guild) => guild.id === favoriteId);
  const featured = chosen || [...connected].sort(compareGuildMembers)[0];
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
      {
        title: language === "de" ? "Mit CloudTIX verbunden" : "Connected to CloudTIX",
        // The featured server is already shown above; a search still finds it.
        entries: filter(connected).filter((guild) => needle || guild.id !== featured?.id),
        online: true,
      },
      {
        title: language === "de" ? "CloudTIX hinzufügen" : "Add CloudTIX",
        entries: filter(missing),
        online: false,
      },
    ];
  }, [connected, missing, query, language, featured?.id]);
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
      <div className="sh-top">
        {featured && <FavoriteServer key={featured.id} guild={featured} chosen={Boolean(chosen)}
          onToggle={() => setFavorite(chosen ? "" : featured.id)} />}
        <DashboardCoinSummary />
      </div>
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
              <ServerCard key={guild.id} guild={guild} inviteUrl={inviteUrl}
                favorite={guild.id === chosen?.id} onFavorite={setFavorite} />
            ))}
          </div>
        </section>
      ))}
      {!total && (query.trim() || filterBy !== "all") && !(filterBy === "active" && !query.trim() && featured) && <div className="sh-empty">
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
