"use client";

import { WebsiteSelect } from "@/components/ui/website-select";
import { useState } from "react";
import Image from "next/image";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Fingerprint,
  Globe2,
  Link2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
} from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import {
  OwnerOAuthDetails,
  type OwnerOAuthSnapshot,
} from "./owner-oauth-details";
import styles from "./owner-louckup.module.css";
import { OwnerLookupActivity, type LookupActivity } from "./owner-lookup-activity";

type BotGuild = {
  guild_id: string;
  guild_name: string;
  guild_icon: string | null;
  member_count: number;
  is_owner: boolean;
  is_admin: boolean;
  top_role: string | null;
  joined_at: number;
  roles: string[];
  nickname: string | null;
  display_name: string | null;
  guild_avatar: string | null;
  premium_since: number;
  timeout_until: number;
  pending: boolean;
  permissions: string;
  permission_names: string[];
  role_details: {
    id: string;
    name: string;
    color: number;
    position: number;
    managed: boolean;
  }[];
  guild_created_at: number;
  guild_owner_id: string | null;
  channel_count: number;
  role_count: number;
};
type PublicSource = {
  provider: string;
  account_id: string;
  name: string;
  url: string;
  status:
    | "available"
    | "unavailable"
    | "rate_limited"
    | "identity_mismatch"
    | "not_found";
  login?: string;
  public_name?: string;
  bio?: string;
  company?: string;
  created_at?: string;
  updated_at?: string;
  public_repos?: number;
  public_gists?: number;
  followers?: number;
  following?: number;
};
export type LookupResult = {
  profile: {
    user_id: string;
    found: boolean;
    username: string | null;
    display_name: string | null;
    avatar: string | null;
    is_bot: boolean;
    created_at: number;
    snowflake_created_at: number;
    global_name: string | null;
    discriminator: string | null;
    banner: string | null;
    accent_color: number | null;
    public_flags: number;
    public_badges: string[];
    is_system: boolean;
    fetched_from_discord: boolean;
    avatar_decoration: string | null;
    avatar_decoration_sku_id: string | null;
    primary_guild: {
      id: string | null;
      tag: string | null;
      badge: string | null;
    } | null;
  };
  bot: {
    guilds: BotGuild[];
    members_intent: boolean;
    cached_member_data: boolean;
    guilds_checked: number;
    ban: { reason: string; banned_at: number; banned_by: string } | null;
  };
  dashboard: {
    first_seen: number;
    last_seen: number;
    login_count: number;
  } | null;
  oauth: OwnerOAuthSnapshot | null;
  public_sources: PublicSource[];
  activity?: LookupActivity;
  retrieved_at: number;
};
type Tab = "overview" | "servers" | "accounts" | "sources" | "activity";

function cdn(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "cdn.discordapp.com" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

function connectionUrl(connection: {
  type: string;
  id: string;
  name?: string;
  visibility?: number;
}) {
  if (connection.visibility !== 1) return null;
  const name = connection.name || "";
  if (
    connection.type === "github" &&
    /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(name)
  )
    return `https://github.com/${encodeURIComponent(name)}`;
  if (connection.type === "twitch" && /^[A-Za-z0-9_]{1,25}$/.test(name))
    return `https://www.twitch.tv/${encodeURIComponent(name)}`;
  if (connection.type === "steam" && /^[0-9]{17}$/.test(connection.id))
    return `https://steamcommunity.com/profiles/${connection.id}`;
  if (
    connection.type === "youtube" &&
    /^UC[A-Za-z0-9_-]{22}$/.test(connection.id)
  )
    return `https://www.youtube.com/channel/${connection.id}`;
  if (connection.type === "reddit" && /^[A-Za-z0-9_-]{3,20}$/.test(name))
    return `https://www.reddit.com/user/${encodeURIComponent(name)}`;
  return null;
}

export function OwnerLookupResults({
  result,
  onRefresh,
  busy,
}: {
  result: LookupResult;
  onRefresh: () => void;
  busy: boolean;
}) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [tab, setTab] = useState<Tab>("overview");
  const [filter, setFilter] = useState("");
  const [source, setSource] = useState("all");
  const [page, setPage] = useState(0);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const profile = result.profile;
  const snapshot = result.oauth;
  const date = (value: number | string | undefined) => {
    const parsed =
      typeof value === "number"
        ? value * 1000
        : value
          ? Date.parse(value)
          : NaN;
    return parsed > 0 && Number.isFinite(parsed)
      ? new Date(parsed).toLocaleString(locale, {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : "—";
  };
  const number = (value: number | undefined) =>
    value === undefined ? "—" : value.toLocaleString(locale);
  const field = (label: string, value: React.ReactNode) => (
    <div key={label}>
      <dt>{label}</dt>
      <dd>{value ?? "—"}</dd>
    </div>
  );
  const bool = (value: boolean | undefined) =>
    value === undefined ? "—" : value ? t("Ja", "Yes") : t("Nein", "No");
  const botGuilds = new Map(
    result.bot.guilds.map((guild) => [guild.guild_id, guild]),
  );
  const oauthGuilds = new Map(
    (snapshot?.guilds || []).map((guild) => [guild.id, guild]),
  );
  const memberships = new Map(
    (snapshot?.memberships || []).map((member) => [member.guild_id, member]),
  );
  const ids = [...new Set([...botGuilds.keys(), ...oauthGuilds.keys()])];
  const query = filter.trim().toLocaleLowerCase();
  const guilds = ids
    .map((id) => {
      const bot = botGuilds.get(id),
        oauth = oauthGuilds.get(id),
        member = memberships.get(id);
      return {
        id,
        name: bot?.guild_name || oauth?.name || id,
        bot,
        oauth,
        member,
      };
    })
    .filter(
      (guild) =>
        `${guild.name} ${guild.id} ${guild.bot?.nickname || ""} ${guild.member?.nick || ""}`
          .toLocaleLowerCase()
          .includes(query) &&
        (source === "all" || (source === "bot" ? !!guild.bot : !!guild.oauth)),
    )
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const pages = Math.max(1, Math.ceil(guilds.length / 12));
  const currentPage = Math.min(page, pages - 1);
  const rows = guilds.slice(currentPage * 12, (currentPage + 1) * 12);
  const tabs = [
    {
      id: "overview" as const,
      label: t("Überblick", "Overview"),
      icon: Fingerprint,
    },
    {
      id: "servers" as const,
      label: t("Server", "Servers"),
      count: ids.length,
      icon: Server,
    },
    {
      id: "accounts" as const,
      label: t("Konten & Quellen", "Accounts & sources"),
      count: snapshot?.connections?.length || 0,
      icon: Link2,
    },
    {
      id: "activity" as const,
      label: t("Verlauf & Herkunft", "Activity & provenance"),
      icon: Fingerprint,
    },
    {
      id: "sources" as const,
      label: t("Datenstand", "Data coverage"),
      icon: ShieldCheck,
    },
  ];

  async function copyId() {
    try {
      await navigator.clipboard.writeText(profile.user_id);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  }

  return (
    <div className={styles.results} data-no-translate>
      <div className={styles.resultStrip}>
        <span>
          <span className={styles.liveDot} />
          {t("Recherche abgeschlossen", "Research complete")}
        </span>
        <span>
          {t("Abruf", "Retrieved")}: {date(result.retrieved_at)}
        </span>
        <button
          className={styles.secondary}
          onClick={onRefresh}
          disabled={busy}
        >
          <RefreshCw size={14} />
          {t("Aktualisieren", "Refresh")}
        </button>
      </div>
      <section className={styles.identity}>
        <div className={styles.identityMain}>
          {cdn(profile.avatar) ? (
            <Image
              src={profile.avatar}
              alt=""
              width={72}
              height={72}
              unoptimized
              className={styles.avatar}
            />
          ) : (
            <span className={styles.avatarFallback}>
              <Fingerprint size={30} />
            </span>
          )}
          <div>
            <span className={styles.eyebrow}>
              {profile.found
                ? t("DISCORD-PROFIL", "DISCORD PROFILE")
                : t("PROFIL NICHT ABRUFBAR", "PROFILE UNAVAILABLE")}
            </span>
            <h2>
              {profile.global_name ||
                profile.display_name ||
                profile.username ||
                profile.user_id}
            </h2>
            <p>
              {profile.username
                ? `@${profile.username}`
                : t(
                    "Keine bestätigte Profilidentität verfügbar",
                    "No confirmed profile identity available",
                  )}
            </p>
            <div className={styles.identityId}>
              <code>{profile.user_id}</code>
              <button
                onClick={copyId}
                aria-label={t("Discord-ID kopieren", "Copy Discord ID")}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
              </button>
              <span role="status">
                {copyError
                  ? t(
                      "Bitte ID manuell kopieren",
                      "Please copy the ID manually",
                    )
                  : copied
                    ? t("Kopiert", "Copied")
                    : ""}
              </span>
            </div>
          </div>
        </div>
        <a
          className={styles.secondary}
          href={`https://discord.com/users/${profile.user_id}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t("In Discord öffnen", "Open in Discord")}
          <ExternalLink size={14} />
        </a>
      </section>
      <div className={styles.metrics}>
        {[
          [t("Erfasste Server", "Known servers"), ids.length],
          [t("Gemeinsam mit Bot", "Shared with bot"), result.bot.guilds.length],
          [
            t("Verknüpfte Konten", "Connected accounts"),
            snapshot?.connections?.length,
          ],
          [
            t("Dashboard-Logins", "Dashboard sign-ins"),
            result.dashboard?.login_count,
          ],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <span>{label}</span>
            <strong>{number(value as number | undefined)}</strong>
          </div>
        ))}
      </div>
      <nav
        className={styles.tabs}
        aria-label={t("Lookup-Ergebnisse", "Lookup results")}
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <item.icon size={16} />
            {item.label}
            {item.count !== undefined && <span>{item.count}</span>}
          </button>
        ))}
      </nav>
      {tab === "overview" && (
        <div className={styles.overviewGrid}>
          <section className={styles.card}>
            <header>
              <h3>{t("Profil & Identität", "Profile & identity")}</h3>
              <span className={styles.badge}>
                {profile.fetched_from_discord
                  ? "Discord API"
                  : profile.found
                    ? t("Bot-Cache", "Bot cache")
                    : t("Nicht verfügbar", "Unavailable")}
              </span>
            </header>
            {cdn(profile.banner) && (
              <Image
                src={profile.banner}
                alt={t("Discord-Profilbanner", "Discord profile banner")}
                width={1024}
                height={256}
                unoptimized
                className={styles.banner}
              />
            )}
            <dl className={styles.fields}>
              {field(t("Benutzername", "Username"), profile.username)}
              {field(
                t("Anzeigename", "Display name"),
                profile.global_name || profile.display_name,
              )}
              {field(
                t("Konto erstellt", "Account created"),
                profile.found ? date(profile.created_at) : "—",
              )}
              {field(
                t("Zeit aus Discord-ID", "Timestamp from Discord ID"),
                date(profile.snowflake_created_at),
              )}
              {field(
                t("Kontotyp", "Account type"),
                profile.found
                  ? profile.is_bot
                    ? "Bot"
                    : profile.is_system
                      ? "Discord System"
                      : t("Nutzer", "User")
                  : "—",
              )}
              {field(
                t("Discriminator", "Discriminator"),
                profile.discriminator,
              )}
              {field(
                t("Öffentliche Profil-Flags", "Public profile flags"),
                profile.found ? profile.public_flags : "—",
              )}
              {field(
                t("Profilfarbe", "Profile color"),
                profile.accent_color !== null
                  ? `#${profile.accent_color.toString(16).padStart(6, "0")}`
                  : "—",
              )}
              {field(
                t("Avatar-Dekoration (SKU)", "Avatar decoration (SKU)"),
                profile.avatar_decoration_sku_id,
              )}
              {field(
                t("Öffentlicher Server-Tag", "Public guild tag"),
                profile.primary_guild?.tag,
              )}
              {field(
                t("Server-ID des Profil-Tags", "Profile tag guild ID"),
                profile.primary_guild?.id,
              )}
            </dl>
            <div className={styles.profileAssets}>
              {cdn(profile.avatar_decoration) && (
                <Image
                  src={profile.avatar_decoration}
                  width={64}
                  height={64}
                  unoptimized
                  alt={t("Avatar-Dekoration", "Avatar decoration")}
                />
              )}
              {cdn(profile.primary_guild?.badge) && (
                <Image
                  src={profile.primary_guild.badge}
                  width={32}
                  height={32}
                  unoptimized
                  alt={t(
                    "Öffentliches Server-Tag-Abzeichen",
                    "Public guild tag badge",
                  )}
                />
              )}
            </div>
            <div className={styles.chips}>
              {profile.public_badges?.map((badge) => (
                <span key={badge}>{badge.replace(/_/g, " ")}</span>
              ))}
            </div>
            {!profile.found && (
              <p className={styles.note}>
                {t(
                  "Eine gültig aufgebaute ID bestätigt nicht, dass ein Konto existiert. Der Zeitstempel ist nur aus der ID berechnet.",
                  "A correctly formatted ID does not confirm that an account exists. The timestamp is calculated from the ID only.",
                )}
              </p>
            )}
          </section>
          <section className={styles.card}>
            <header>
              <h3>{t("Bot & Dashboard", "Bot & dashboard")}</h3>
              <span className={styles.badge}>CloudTIX</span>
            </header>
            <dl className={styles.fields}>
              {field(
                t("Bot-Sperre", "Bot ban"),
                result.bot.ban
                  ? t("Gesperrt", "Banned")
                  : t("Keine globale Bot-Sperre", "No global bot ban"),
              )}
              {field(
                t("Erste Anmeldung", "First sign-in"),
                date(result.dashboard?.first_seen),
              )}
              {field(
                t("Letzte Anmeldung", "Last sign-in"),
                date(result.dashboard?.last_seen),
              )}
              {field(
                t("Anmeldungen insgesamt", "Total sign-ins"),
                number(result.dashboard?.login_count),
              )}
              {field(
                t("Server-Inhaber", "Guild owner"),
                result.bot.guilds.filter((g) => g.is_owner).length,
              )}
              {field(
                t("Server-Administrator", "Guild administrator"),
                result.bot.guilds.filter((g) => g.is_admin).length,
              )}
              {result.bot.ban && (
                <>
                  {field(t("Sperrgrund", "Ban reason"), result.bot.ban.reason)}
                  {field(
                    t("Gesperrt seit", "Banned since"),
                    date(result.bot.ban.banned_at),
                  )}
                  {field(
                    t("Gesperrt von (ID)", "Banned by (ID)"),
                    result.bot.ban.banned_by,
                  )}
                </>
              )}
            </dl>
            <p className={styles.note}>
              {t(
                "Die Serverzahlen beziehen sich auf die erfassten Bot-Mitgliedschaften. Es werden keine privaten Nachrichten oder Aktivitätsverläufe ausgelesen.",
                "Guild counts refer to recorded bot memberships. Private messages and activity histories are not collected.",
              )}
            </p>
          </section>
          <section className={`${styles.card} ${styles.fullWidth}`}>
            <header>
              <h3>{t("Quellen auf einen Blick", "Sources at a glance")}</h3>
              <button
                onClick={() => setTab("sources")}
                className={styles.textButton}
              >
                {t("Details ansehen", "View details")}
                <ChevronRight size={14} />
              </button>
            </header>
            <div className={styles.sourceGrid}>
              <div>
                <strong>Discord API</strong>
                <span>
                  {profile.found
                    ? t("Profil verfügbar", "Profile available")
                    : t("Profil nicht abrufbar", "Profile unavailable")}
                </span>
              </div>
              <div>
                <strong>{t("Bot-Mitglieder-Cache", "Bot member cache")}</strong>
                <span>
                  {result.bot.guilds_checked}{" "}
                  {t(
                    "Server geprüft · kann unvollständig sein",
                    "guilds checked · may be incomplete",
                  )}
                </span>
              </div>
              <div>
                <strong>{t("OAuth-Freigabe", "OAuth authorization")}</strong>
                <span>
                  {snapshot
                    ? date(snapshot.captured_at)
                    : t("Kein aktueller Snapshot", "No current snapshot")}
                </span>
              </div>
              <div>
                <strong>
                  {t("Öffentliche Webquellen", "Public web sources")}
                </strong>
                <span>
                  {
                    result.public_sources.filter(
                      (item) => item.status === "available",
                    ).length
                  }{" "}
                  {t("GitHub-Profile abgerufen", "GitHub profiles retrieved")}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
      {tab === "servers" && (
        <section className={styles.card}>
          <header>
            <div>
              <h3>{t("Erfasste Server", "Known servers")}</h3>
              <p className={styles.note}>
                {t(
                  "Bot-Cache und freigegebene OAuth-Serverlisten zusammengeführt, ohne doppelte Einträge.",
                  "Bot cache and authorized OAuth guild lists combined without duplicates.",
                )}
              </p>
            </div>
            <span className={styles.badge}>{ids.length}</span>
          </header>
          <div className={styles.filters}>
            <div>
              <Search size={16} />
              <input
                aria-label={t("Server filtern", "Filter servers")}
                placeholder={t(
                  "Name, Server-ID oder Nickname …",
                  "Name, guild ID or nickname …",
                )}
                value={filter}
                onChange={(event) => {
                  setFilter(event.target.value);
                  setPage(0);
                }}
              />
            </div>
            <WebsiteSelect
              aria-label={t("Datenquelle filtern", "Filter data source")}
              value={source}
              onChange={(event) => {
                setSource(event.target.value);
                setPage(0);
              }}
            >
              <option value="all">{t("Alle Quellen", "All sources")}</option>
              <option value="bot">{t("Bot-Server", "Bot servers")}</option>
              <option value="oauth">{t("OAuth-Server", "OAuth guilds")}</option>
            </WebsiteSelect>
          </div>
          <p className={styles.note}>
            {t(
              "Bot-Daten stammen aus dem Cache. OAuth-Mitgliedschaften können sich seit der Freigabe geändert haben.",
              "Bot data comes from the cache. OAuth memberships may have changed since authorization.",
            )}
          </p>
          <div className={styles.guildList}>
            {rows.map((guild) => {
              const permissionValue =
                guild.bot?.permissions || guild.oauth?.permissions || "0";
              const permissions = /^[0-9]{1,24}$/.test(permissionValue)
                ? BigInt(permissionValue)
                : BigInt(0);
              const icon =
                guild.bot?.guild_icon ||
                (guild.oauth?.icon &&
                /^[a-zA-Z0-9_]{1,128}$/.test(guild.oauth.icon)
                  ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.oauth.icon}.${guild.oauth.icon.startsWith("a_") ? "gif" : "png"}?size=128`
                  : null);
              return (
                <details className={styles.guild} key={guild.id}>
                  <summary>
                    {cdn(icon) ? (
                      <Image
                        src={icon}
                        width={40}
                        height={40}
                        alt=""
                        unoptimized
                      />
                    ) : (
                      <span className={styles.guildIcon}>
                        <Server size={19} />
                      </span>
                    )}
                    <div>
                      <strong>{guild.name}</strong>
                      <code>{guild.id}</code>
                    </div>
                    <div className={styles.guildBadges}>
                      {guild.bot && <span>Bot</span>}
                      {guild.oauth && <span>OAuth</span>}
                      {(guild.bot?.is_owner || guild.oauth?.owner) && (
                        <span>
                          {guild.bot?.is_owner
                            ? t("Inhaber", "Owner")
                            : t("Inhaber (OAuth)", "Owner (OAuth)")}
                        </span>
                      )}
                      {(permissions & BigInt(8)) !== BigInt(0) && (
                        <span>Admin</span>
                      )}
                    </div>
                    <ChevronRight size={16} className={styles.chevron} />
                  </summary>
                  <div className={styles.guildBody}>
                    <dl className={styles.fields}>
                      {field(
                        t("Datenquelle", "Data source"),
                        [
                          guild.bot ? t("Bot-Cache", "Bot cache") : "",
                          guild.oauth ? "OAuth" : "",
                        ]
                          .filter(Boolean)
                          .join(" + "),
                      )}
                      {field(
                        t("Server-Nickname", "Guild nickname"),
                        guild.bot ? guild.bot.nickname : guild.member?.nick,
                      )}
                      {field(
                        t("Server-Anzeigename", "Guild display name"),
                        guild.bot?.display_name,
                      )}
                      {field(
                        t("Beigetreten", "Joined"),
                        date(
                          guild.bot
                            ? guild.bot.joined_at
                            : guild.member?.joined_at,
                        ),
                      )}
                      {field(
                        t("Boost seit", "Boosting since"),
                        date(
                          guild.bot
                            ? guild.bot.premium_since
                            : guild.member?.premium_since,
                        ),
                      )}
                      {field(
                        t("Mitglieder", "Members"),
                        number(guild.bot?.member_count),
                      )}
                      {field(
                        t("Kanäle", "Channels"),
                        number(guild.bot?.channel_count),
                      )}
                      {field(
                        t("Server erstellt", "Guild created"),
                        date(guild.bot?.guild_created_at),
                      )}
                      {field(
                        t("Server-Inhaber-ID", "Guild owner ID"),
                        guild.bot?.guild_owner_id,
                      )}
                      {field(
                        t("Höchste Rolle", "Highest role"),
                        guild.bot?.top_role,
                      )}
                      {field(
                        t("Timeout bis", "Timed out until"),
                        date(
                          guild.bot
                            ? guild.bot.timeout_until
                            : guild.member?.communication_disabled_until,
                        ),
                      )}
                      {field(
                        t("Mitgliedschaft ausstehend", "Membership pending"),
                        bool(guild.bot?.pending ?? guild.member?.pending),
                      )}
                      {field(
                        t("Berechtigungswert", "Permission value"),
                        permissionValue,
                      )}
                      {field(
                        t("Server-Rollen insgesamt", "Total guild roles"),
                        number(guild.bot?.role_count),
                      )}
                      {guild.oauth && (
                        <>
                          {field(
                            t(
                              "Inhaber bei Freigabe (OAuth)",
                              "Owner at authorization (OAuth)",
                            ),
                            bool(guild.oauth.owner),
                          )}
                          {field(
                            t(
                              "Berechtigungswert (OAuth)",
                              "Permission value (OAuth)",
                            ),
                            guild.oauth.permissions,
                          )}
                        </>
                      )}
                      {guild.member && (
                        <>
                          {field(
                            t("Stummgeschaltet (OAuth)", "Muted (OAuth)"),
                            bool(guild.member.mute),
                          )}
                          {field(
                            t("Taubgeschaltet (OAuth)", "Deafened (OAuth)"),
                            bool(guild.member.deaf),
                          )}
                          {field(
                            t(
                              "Mitgliedschafts-Flags (OAuth)",
                              "Membership flags (OAuth)",
                            ),
                            guild.member.flags,
                          )}
                          {field(
                            t(
                              "Server-Avatar-ID (OAuth)",
                              "Guild avatar ID (OAuth)",
                            ),
                            guild.member.avatar,
                          )}
                        </>
                      )}
                    </dl>
                    {guild.bot && guild.member && (
                      <>
                        <h4>
                          {t(
                            "Mitgliedschaft bei der OAuth-Freigabe",
                            "Membership at OAuth authorization",
                          )}
                        </h4>
                        <dl className={styles.fields}>
                          {field(
                            t("Nickname (OAuth)", "Nickname (OAuth)"),
                            guild.member.nick,
                          )}
                          {field(
                            t("Beigetreten (OAuth)", "Joined (OAuth)"),
                            date(guild.member.joined_at),
                          )}
                          {field(
                            t("Boost seit (OAuth)", "Boosting since (OAuth)"),
                            date(guild.member.premium_since),
                          )}
                          {field(
                            t("Timeout bis (OAuth)", "Timed out until (OAuth)"),
                            date(guild.member.communication_disabled_until),
                          )}
                          {field(
                            t(
                              "Mitgliedschaft ausstehend (OAuth)",
                              "Membership pending (OAuth)",
                            ),
                            bool(guild.member.pending),
                          )}
                          {field(
                            t("Rollen-IDs (OAuth)", "Role IDs (OAuth)"),
                            guild.member.roles.join(", ") || "—",
                          )}
                        </dl>
                      </>
                    )}
                    {cdn(guild.bot?.guild_avatar) && (
                      <Image
                        src={guild.bot.guild_avatar}
                        width={48}
                        height={48}
                        unoptimized
                        alt={t("Server-Avatar", "Guild avatar")}
                        className={styles.guildMemberAvatar}
                      />
                    )}
                    <h4>{t("Rollen des Nutzers", "User roles")}</h4>
                    <div className={styles.roleList}>
                      {guild.bot?.role_details.length ? (
                        guild.bot.role_details.map((role) => (
                          <div key={role.id}>
                            <strong>{role.name}</strong>
                            <code>{role.id}</code>
                            <span>
                              #{role.color.toString(16).padStart(6, "0")} ·{" "}
                              {t("Position", "Position")} {role.position}
                              {role.managed &&
                                ` · ${t("Verwaltet", "Managed")}`}
                            </span>
                          </div>
                        ))
                      ) : guild.member?.roles.length ? (
                        guild.member.roles.map((role) => (
                          <div key={role}>
                            <code>{role}</code>
                          </div>
                        ))
                      ) : (
                        <p className={styles.note}>
                          {t(
                            "Keine zusätzlichen Rollen verfügbar.",
                            "No additional roles available.",
                          )}
                        </p>
                      )}
                    </div>
                    {!!guild.bot?.permission_names.length && (
                      <>
                        <h4>
                          {t(
                            "Aktive Serverberechtigungen",
                            "Active guild permissions",
                          )}
                        </h4>
                        <div className={styles.chips}>
                          {guild.bot.permission_names.map((name) => (
                            <span key={name}>{name.replace(/_/g, " ")}</span>
                          ))}
                        </div>
                      </>
                    )}
                    {guild.oauth && (
                      <p className={styles.note}>
                        OAuth · {date(snapshot?.captured_at)} ·{" "}
                        {snapshot?.complete
                          ? t(
                              "Serverliste vollständig abgerufen",
                              "Guild list fully retrieved",
                            )
                          : t(
                              "Serverliste teilweise abgerufen",
                              "Guild list partially retrieved",
                            )}
                      </p>
                    )}
                  </div>
                </details>
              );
            })}
          </div>
          {!rows.length && (
            <p className={styles.noResults}>
              {t(
                "Keine Server für diesen Filter verfügbar.",
                "No guilds available for this filter.",
              )}
            </p>
          )}
          {pages > 1 && (
            <div className={styles.pagination}>
              <span>
                {guilds.length} {t("Server", "guilds")} · {t("Seite", "Page")}{" "}
                {currentPage + 1} / {pages}
              </span>
              <button
                disabled={!currentPage}
                onClick={() => setPage(currentPage - 1)}
                aria-label={t("Vorherige Seite", "Previous page")}
              >
                <ChevronLeft size={17} />
              </button>
              <button
                disabled={currentPage >= pages - 1}
                onClick={() => setPage(currentPage + 1)}
                aria-label={t("Nächste Seite", "Next page")}
              >
                <ChevronRight size={17} />
              </button>
            </div>
          )}
        </section>
      )}
      {tab === "accounts" && (
        <div className={styles.stack}>
          {snapshot ? (
            <div className={styles.oauthPanels}>
              <OwnerOAuthDetails
                snapshot={snapshot}
                filter=""
                section="connections"
              />
            </div>
          ) : (
            <section className={styles.card}>
              <h3>
                {t(
                  "Keine Kontoverknüpfungen verfügbar",
                  "No connected accounts available",
                )}
              </h3>
              <p className={styles.note}>
                {t(
                  "Dafür ist eine aktuelle Freigabe des Nutzers erforderlich. Eine Discord-ID allein liefert keine verknüpften Konten.",
                  "A current authorization from the user is required. A Discord ID alone does not provide connected accounts.",
                )}
              </p>
            </section>
          )}
          {!!snapshot?.connections?.some((connection) =>
            connectionUrl(connection),
          ) && (
            <section className={styles.card}>
              <header>
                <h3>
                  {t("Öffentliche Kontoverknüpfungen", "Public account links")}
                </h3>
                <span className={styles.badge}>
                  {t("Aus Discord-Freigabe", "From Discord authorization")}
                </span>
              </header>
              <div className={styles.externalLinks}>
                {snapshot.connections.map((connection, index) => {
                  const url = connectionUrl(connection);
                  return url ? (
                    <a
                      href={url}
                      key={`${connection.type}-${connection.id}-${index}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Link2 size={17} />
                      <div>
                        <strong>{connection.name || connection.id}</strong>
                        <span>
                          {connection.type} ·{" "}
                          {connection.verified
                            ? t("Von Discord bestätigt", "Verified by Discord")
                            : t("Verknüpfung aus OAuth", "OAuth connection")}
                        </span>
                      </div>
                      <ExternalLink size={15} />
                    </a>
                  ) : null;
                })}
              </div>
              <p className={styles.note}>
                {t(
                  "Diese Links öffnen externe Seiten. Sie wurden nicht automatisch durchsucht; gleiche Namen auf anderen Seiten werden nicht als Identität gewertet.",
                  "These links open external sites. They have not been automatically searched; matching names elsewhere are not treated as identity evidence.",
                )}
              </p>
            </section>
          )}
          <section className={styles.card}>
            <header>
              <h3>{t("Öffentliche GitHub-Daten", "Public GitHub data")}</h3>
              <span className={styles.badge}>GitHub API</span>
            </header>
            {!result.public_sources.length && (
              <p className={styles.note}>
                {t(
                  "Kein öffentlich sichtbares, bestätigtes GitHub-Konto in der Discord-Freigabe vorhanden. Es werden keine Konten anhand ähnlicher Namen geraten.",
                  "No publicly visible, verified GitHub account is present in the Discord authorization. Accounts are not guessed from similar names.",
                )}
              </p>
            )}
            {result.public_sources.map((item) => (
              <article
                key={`${item.provider}-${item.account_id}`}
                className={styles.publicAccount}
              >
                <header>
                  <h4>{item.login || item.name}</h4>
                  {item.status !== "identity_mismatch" &&
                    /^https:\/\/github\.com\/[A-Za-z0-9-]+$/.test(item.url) && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        GitHub
                        <ExternalLink size={14} />
                      </a>
                    )}
                </header>
                {item.status === "available" ? (
                  <>
                    <p>
                      {item.bio ||
                        t(
                          "Keine öffentliche Bio gesetzt.",
                          "No public bio set.",
                        )}
                    </p>
                    <dl className={styles.fields}>
                      {field(
                        t("Öffentlicher Name", "Public name"),
                        item.public_name,
                      )}
                      {field(t("GitHub-ID", "GitHub ID"), item.account_id)}
                      {field(
                        t("Öffentliche Repositories", "Public repositories"),
                        number(item.public_repos),
                      )}
                      {field(
                        t("Öffentliche Gists", "Public gists"),
                        number(item.public_gists),
                      )}
                      {field(
                        t("Follower", "Followers"),
                        number(item.followers),
                      )}
                      {field(
                        t("Folgt Konten", "Following"),
                        number(item.following),
                      )}
                      {field(
                        t(
                          "Organisation / Unternehmen",
                          "Organization / company",
                        ),
                        item.company,
                      )}
                      {field(t("Erstellt", "Created"), date(item.created_at))}
                      {field(
                        t("Profil aktualisiert", "Profile updated"),
                        date(item.updated_at),
                      )}
                    </dl>
                  </>
                ) : (
                  <p className={styles.note}>
                    {item.status === "identity_mismatch"
                      ? t(
                          "Die Konto-ID stimmt nicht mehr überein. Daten werden nicht zugeordnet.",
                          "The account ID no longer matches. Data is not attributed.",
                        )
                      : item.status === "rate_limited"
                        ? t(
                            "GitHub begrenzt den Abruf momentan. Bitte später aktualisieren.",
                            "GitHub is currently rate limiting requests. Please refresh later.",
                          )
                        : item.status === "not_found"
                          ? t(
                              "Das freigegebene GitHub-Profil ist nicht mehr abrufbar.",
                              "The authorized GitHub profile is no longer available.",
                            )
                          : t(
                              "Die öffentliche Quelle konnte nicht abgerufen werden.",
                              "The public source could not be retrieved.",
                            )}
                  </p>
                )}
              </article>
            ))}
          </section>
          <section className={styles.card}>
            <h3>
              {t(
                "Im Web weiter recherchieren",
                "Continue researching on the web",
              )}
            </h3>
            <p className={styles.note}>
              {t(
                "Manuelle Suche nach der exakten Discord-ID. Die Suchmaschine wird erst beim Öffnen aufgerufen; Treffer sind keine bestätigten Zuordnungen.",
                "Manual search for the exact Discord ID. The search engine is only contacted when you open it; hits are not confirmed identity matches.",
              )}
            </p>
            <a
              className={styles.secondary}
              href={`https://www.google.com/search?q=${encodeURIComponent(`"${profile.user_id}"`)}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {t("Exakte ID im Web suchen", "Search exact ID on the web")}
              <ExternalLink size={14} />
            </a>
          </section>
        </div>
      )}
      {tab === "activity" && <OwnerLookupActivity activity={result.activity} snapshot={snapshot} guildNames={Object.fromEntries([...result.bot.guilds.map(guild=>[guild.guild_id,guild.guild_name]),...(snapshot?.guilds||[]).map(guild=>[guild.id,guild.name])])} />}
      {tab === "sources" && (
        <div className={styles.stack}>
          <section className={styles.card}>
            <h3>{t("Quellen & Vollständigkeit", "Sources & completeness")}</h3>
            <div className={styles.sourceRows}>
              <div>
                <Globe2 size={20} />
                <section>
                  <strong>Discord API</strong>
                  <p>
                    {profile.fetched_from_discord
                      ? t(
                          "Profil frisch von Discord abgerufen.",
                          "Profile freshly retrieved from Discord.",
                        )
                      : profile.found
                        ? t(
                            "Profil aus dem Bot-Cache. Frischer Abruf war nicht verfügbar.",
                            "Profile from the bot cache. A fresh request was not available.",
                          )
                        : t(
                            "Profil nicht abrufbar; keine bestätigte Identität.",
                            "Profile unavailable; no confirmed identity.",
                          )}
                  </p>
                </section>
                <span>{date(result.retrieved_at)}</span>
              </div>
              <div>
                <Server size={20} />
                <section>
                  <strong>{t("Bot-Server", "Bot servers")}</strong>
                  <p>
                    {result.bot.guilds_checked}{" "}
                    {t(
                      "Server-Caches geprüft. Nicht eingelesene Mitglieder können fehlen. Keine Aussage über alle Discord-Server des Nutzers.",
                      "guild caches checked. Members not loaded may be missing. This does not describe every Discord guild the user belongs to.",
                    )}
                    {!result.bot.members_intent &&
                      ` ${t("Mitglieder-Intent deaktiviert.", "Members intent disabled.")}`}
                  </p>
                </section>
                <span>{t("Cache", "Cache")}</span>
              </div>
              <div>
                <ShieldCheck size={20} />
                <section>
                  <strong>{t("OAuth-Freigabe", "OAuth authorization")}</strong>
                  <p>
                    {snapshot
                      ? t(
                          "Vom Nutzer freigegebener Snapshot, keine Live-Mitgliedschaftsgarantie.",
                          "User-authorized snapshot, not a guarantee of current membership.",
                        )
                      : t(
                          "Kein aktueller freigegebener Snapshot vorhanden.",
                          "No current authorized snapshot available.",
                        )}
                  </p>
                </section>
                <span>{snapshot ? date(snapshot.captured_at) : "—"}</span>
              </div>
              <div>
                <Link2 size={20} />
                <section>
                  <strong>GitHub API</strong>
                  <p>
                    {t(
                      "Nur öffentlich sichtbare, von Discord bestätigte GitHub-Verknüpfungen. Die Konto-ID wird vor der Zuordnung geprüft. Andere Webdienste werden nicht automatisch durchsucht.",
                      "Only publicly visible GitHub connections verified by Discord. The account ID is checked before attribution. Other web services are not automatically searched.",
                    )}
                  </p>
                </section>
                <span>
                  {
                    result.public_sources.filter(
                      (item) => item.status === "available",
                    ).length
                  }{" "}
                  / {result.public_sources.length}
                </span>
              </div>
            </div>
          </section>
          {snapshot && (
            <>
              <section className={styles.card}>
                <h3>{t("OAuth-Datenstand", "OAuth snapshot")}</h3>
                <dl className={styles.fields}>
                  {field(
                    t("Quelle", "Source"),
                    snapshot.source === "verification"
                      ? t("Server-Verifizierung", "Guild verification")
                      : t("Dashboard-Anmeldung", "Dashboard sign-in"),
                  )}
                  {field(t("Erfasst", "Captured"), date(snapshot.captured_at))}
                  {field(
                    t("Löschung spätestens", "Expires by"),
                    date(snapshot.expires_at),
                  )}
                  {field(
                    t("Serverliste vollständig", "Guild list complete"),
                    bool(snapshot.complete),
                  )}
                  {field(
                    t("Kontoverknüpfungen vollständig", "Connections complete"),
                    bool(snapshot.connections_complete),
                  )}
                  {field(
                    t("Mitgliedschaften vollständig", "Memberships complete"),
                    bool(snapshot.memberships_complete),
                  )}
                  {field(
                    t("Sammlungsstatus", "Collection status"),
                    snapshot.collection_status,
                  )}
                  {Object.entries(snapshot.profile).map(([key, value]) =>
                    field(
                      key,
                      typeof value === "boolean" ? bool(value) : value,
                    ),
                  )}
                </dl>
              </section>
              <div className={styles.oauthPanels}>
                <OwnerOAuthDetails
                  snapshot={snapshot}
                  filter=""
                  section="permissions"
                />
              </div>
            </>
          )}
          <section className={styles.card}>
            <h3>{t("Umfang der Recherche", "Research scope")}</h3>
            <p className={styles.note}>
              {t(
                "Es gibt keine vollständige Internet-Suche über eine Discord-ID. Der Lookup zeigt abrufbare Discord-Metadaten, autorisierte Bot- und OAuth-Daten sowie die genannten öffentlichen Quellen. IP-Adressen, Passwörter, Tokens, private Nachrichten und private GitHub-Inhalte werden nicht angezeigt. Eine E-Mail-Adresse erscheint nur aus einer ausdrücklich dafür freigegebenen Discord-Momentaufnahme.",
                "A Discord ID cannot provide a complete internet search. Lookup displays accessible Discord metadata, authorized bot and OAuth data, and the public sources listed above. IP addresses, passwords, tokens, private messages and private GitHub content are not displayed. An email address is shown only from a Discord snapshot expressly authorized for that purpose.",
              )}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
