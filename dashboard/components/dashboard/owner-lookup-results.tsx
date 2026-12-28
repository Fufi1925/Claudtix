"use client";

/** Ergebnis eines Lookups: Person, Server, Konten, Verlauf und woher jede Angabe stammt. */

import React, { useState } from "react";
import { ExternalLink, RefreshCw } from "lucide-react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { OwnerOAuthDetails, type OwnerOAuthSnapshot } from "./owner-oauth-details";
import { OwnerLookupActivity, type LookupActivity } from "./owner-lookup-activity";
import { Avatar, Button, CopyId, Empty, Facts, Figures, Notice, Pager, SearchField, Section, Segmented, Select, Split, Status, Toolbar } from "./admin-ui";

type BotGuild = {
  guild_id: string; guild_name: string; guild_icon: string | null; member_count: number; is_owner: boolean; is_admin: boolean; top_role: string | null; joined_at: number; roles: string[];
  nickname: string | null; display_name: string | null; guild_avatar: string | null; premium_since: number; timeout_until: number; pending: boolean; permissions: string; permission_names: string[];
  role_details: { id: string; name: string; color: number; position: number; managed: boolean }[];
  guild_created_at: number; guild_owner_id: string | null; channel_count: number; role_count: number;
};
type PublicSource = {
  provider: string; account_id: string; name: string; url: string; status: "available" | "unavailable" | "rate_limited" | "identity_mismatch" | "not_found";
  login?: string; public_name?: string; bio?: string; company?: string; created_at?: string; updated_at?: string; public_repos?: number; public_gists?: number; followers?: number; following?: number;
};
export type LookupResult = {
  profile: {
    user_id: string; found: boolean; username: string | null; display_name: string | null; avatar: string | null; is_bot: boolean; created_at: number; snowflake_created_at: number;
    global_name: string | null; discriminator: string | null; banner: string | null; accent_color: number | null; public_flags: number; public_badges: string[]; is_system: boolean; fetched_from_discord: boolean;
    avatar_decoration: string | null; avatar_decoration_sku_id: string | null; primary_guild: { id: string | null; tag: string | null; badge: string | null } | null;
  };
  bot: { guilds: BotGuild[]; members_intent: boolean; cached_member_data: boolean; guilds_checked: number; ban: { reason: string; banned_at: number; banned_by: string } | null };
  dashboard: { first_seen: number; last_seen: number; login_count: number } | null;
  oauth: OwnerOAuthSnapshot | null; public_sources: PublicSource[]; activity?: LookupActivity; retrieved_at: number;
};
type View = "overview" | "servers" | "accounts" | "activity" | "sources";
type Fact = [React.ReactNode, React.ReactNode];
const PAGE = 15;

/** Bilder nur direkt vom Discord-CDN laden. */
function cdn(value: string | null | undefined): value is string {
  if (!value) return false;
  try { const url = new URL(value); return url.protocol === "https:" && url.hostname === "cdn.discordapp.com" && !url.username && !url.password; } catch { return false; }
}
/** Leere Angaben weglassen; dass etwas fehlen kann, steht beim Datenstand. */
const known = (items: Fact[]) => items.filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== "—");

export function OwnerLookupResults({ result, onRefresh, busy }: { result: LookupResult; onRefresh: () => void; busy: boolean }) {
  const locale = useWebsiteLocale();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [view, setView] = useState<View>("overview");
  const { profile, oauth: snapshot, bot } = result;
  const date = (value: number | string | undefined | null) => {
    const parsed = typeof value === "number" ? value * 1000 : value ? Date.parse(value) : NaN;
    return parsed > 0 && Number.isFinite(parsed) ? new Date(parsed).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—";
  };
  const number = (value: number | undefined) => value === undefined ? "—" : value.toLocaleString(locale);
  const guildIds = new Set([...bot.guilds.map((guild) => guild.guild_id), ...(snapshot?.guilds || []).map((guild) => guild.id)]);
  const name = profile.global_name || profile.display_name || profile.username || profile.user_id;
  const shared = { t, date, number };
  return (
    <div className="adm-stack" data-no-translate>
      <header className="adm-identity">
        <Avatar src={cdn(profile.avatar) ? profile.avatar : null} name={name} size={64} />
        <div><h2 className="adm-identity-name">{name}</h2><p>{profile.username && <span>@{profile.username}</span>}<CopyId value={profile.user_id} label={t("Discord-ID kopieren", "Copy Discord ID")} />
          {profile.is_bot && <Status tone="info">Bot</Status>}{bot.ban && <Status tone="bad">{t("Vom Bot gesperrt", "Banned from the bot")}</Status>}{!profile.found && <Status tone="warn">{t("Profil nicht abrufbar", "Profile unavailable")}</Status>}</p></div>
        <div className="adm-actions">
          <a className="adm-btn" href={`https://discord.com/users/${profile.user_id}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>Discord</span></a>
          <Button icon={RefreshCw} busy={busy} onClick={onRefresh}>{t("Neu abrufen", "Retrieve again")}</Button>
        </div>
      </header>
      {!profile.found && <Notice tone="warn">{t("Eine gültige ID beweist nicht, dass es das Konto gibt. Der Zeitstempel ist nur aus der ID berechnet.", "A valid ID does not prove that the account exists. The timestamp is only calculated from the ID.")}</Notice>}
      {bot.ban && <Notice tone="bad" title={`${t("Vom Bot gesperrt seit", "Banned from the bot since")} ${date(bot.ban.banned_at)}`}><p>{bot.ban.reason || t("Kein Grund hinterlegt.", "No reason recorded.")}</p><p>{t("Von", "By")} {bot.ban.banned_by || "—"}</p></Notice>}
      <Figures items={[
        { label: t("Bekannte Server", "Known servers"), value: number(guildIds.size), note: `${number(bot.guilds.length)} ${t("mit dem Bot", "with the bot")}`, onClick: () => setView("servers") },
        { label: t("Verknüpfte Konten", "Connected accounts"), value: number(snapshot?.connections?.length), onClick: () => setView("accounts") },
        { label: t("Anmeldungen im Dashboard", "Dashboard sign-ins"), value: number(result.dashboard?.login_count), onClick: () => setView("activity") },
      ]} />
      <Segmented label={t("Ergebnisse", "Results")} value={view} onChange={setView} options={[
        { value: "overview", label: t("Überblick", "Overview") }, { value: "servers", label: t("Server", "Servers"), count: guildIds.size }, { value: "accounts", label: t("Konten", "Accounts"), count: snapshot?.connections?.length || 0 },
        { value: "activity", label: t("Verlauf", "History") }, { value: "sources", label: t("Datenstand", "Data status") }]} />
      {view === "overview" && <Split>
        <Section title={t("Profil", "Profile")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cdn(profile.banner) && <img className="adm-banner" src={profile.banner} alt={t("Profilbanner", "Profile banner")} loading="lazy" />}
          <Facts items={known([
            [t("Benutzername", "Username"), profile.username], [t("Anzeigename", "Display name"), profile.global_name || profile.display_name],
            [t("Konto erstellt", "Account created"), profile.found ? date(profile.created_at) : `${date(profile.snowflake_created_at)} (${t("aus der ID", "from the ID")})`],
            [t("Kontoart", "Account type"), profile.found ? profile.is_bot ? "Bot" : profile.is_system ? "Discord System" : t("Nutzer", "User") : null],
            ["Discriminator", profile.discriminator && profile.discriminator !== "0" ? profile.discriminator : null], [t("Profil-Flags", "Profile flags"), profile.found ? profile.public_flags : null],
            [t("Abzeichen", "Badges"), profile.public_badges?.map((badge) => badge.replace(/_/g, " ")).join(", ")],
            [t("Profilfarbe", "Profile colour"), profile.accent_color !== null ? <span key="c" className="adm-role-name"><i className="adm-swatch" style={{ background: `#${profile.accent_color.toString(16).padStart(6, "0")}` }} />#{profile.accent_color.toString(16).padStart(6, "0")}</span> : null],
            [t("Server-Tag", "Server tag"), profile.primary_guild?.tag ? <span key="t" className="adm-role-name"><span>{profile.primary_guild.tag}</span>{cdn(profile.primary_guild.badge) && <Avatar src={profile.primary_guild.badge} size={20} square />}</span> : null],
            [t("Server des Tags", "Server of the tag"), profile.primary_guild?.id],
            [t("Avatar-Dekoration", "Avatar decoration"), profile.avatar_decoration_sku_id ? <span key="d" className="adm-role-name">{cdn(profile.avatar_decoration) && <Avatar src={profile.avatar_decoration} size={28} square />}{profile.avatar_decoration_sku_id}</span> : null],
          ])} />
        </Section>
        <Section title="CloudTIX"><Facts items={[
          [t("Sperre", "Ban"), bot.ban ? t("Vom Bot gesperrt", "Banned from the bot") : t("Keine", "None")],
          [t("Erste Anmeldung", "First sign-in"), date(result.dashboard?.first_seen)], [t("Zuletzt gesehen", "Last seen"), date(result.dashboard?.last_seen)],
          [t("Inhaber von", "Owner of"), `${bot.guilds.filter((g) => g.is_owner).length} ${t("Servern", "servers")}`], [t("Admin auf", "Admin on"), `${bot.guilds.filter((g) => g.is_admin).length} ${t("Servern", "servers")}`],
          [t("Abgerufen", "Retrieved"), date(result.retrieved_at)],
        ]} /></Section>
      </Split>}
      {view === "servers" && <Guilds result={result} {...shared} />}
      {view === "accounts" && <Split ratio="main">
        <div className="adm-stack">{snapshot ? <OwnerOAuthDetails snapshot={snapshot} section="connections" /> : <Section title={t("Verknüpfte Konten", "Connected accounts")}><Empty title={t("Keine Freigabe vorhanden", "No authorization available")}>{t("Eine Discord-ID allein liefert keine verknüpften Konten. Die Person muss sich angemeldet und zugestimmt haben.", "A Discord ID alone provides no connected accounts. The person must have signed in and agreed.")}</Empty></Section>}
          <GitHub sources={result.public_sources} {...shared} /></div>
        <Section title={t("Im Web suchen", "Search the web")}><p>{t("Sucht die exakte ID bei Google. Treffer sind keine bestätigte Zuordnung.", "Searches Google for the exact ID. Hits are not confirmed matches.")}</p>
          <p style={{ marginTop: 14 }}><a className="adm-btn" href={`https://www.google.com/search?q=${encodeURIComponent(`"${profile.user_id}"`)}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>{t("Suche öffnen", "Open search")}</span></a></p></Section>
      </Split>}
      {view === "activity" && <OwnerLookupActivity activity={result.activity} snapshot={snapshot} guildNames={Object.fromEntries([...bot.guilds.map((guild) => [guild.guild_id, guild.guild_name]), ...(snapshot?.guilds || []).map((guild) => [guild.id, guild.name])])} />}
      {view === "sources" && <Sources result={result} {...shared} />}
    </div>
  );
}

type Shared = { t: (de: string, en: string) => string; date: (value: number | string | undefined | null) => string; number: (value: number | undefined) => string };

function Guilds({ result, t, date, number }: Shared & { result: LookupResult }) {
  const locale = useWebsiteLocale();
  const [filter, setFilter] = useState("");
  const [source, setSource] = useState("all");
  const [page, setPage] = useState(1);
  const snapshot = result.oauth;
  const bots = new Map(result.bot.guilds.map((guild) => [guild.guild_id, guild]));
  const oauths = new Map((snapshot?.guilds || []).map((guild) => [guild.id, guild]));
  const members = new Map((snapshot?.memberships || []).map((member) => [member.guild_id, member]));
  const bool = (value?: boolean) => value === undefined ? "—" : value ? t("Ja", "Yes") : t("Nein", "No");
  const all = [...new Set([...bots.keys(), ...oauths.keys()])].map((id) => ({ id, bot: bots.get(id), oauth: oauths.get(id), member: members.get(id), name: bots.get(id)?.guild_name || oauths.get(id)?.name || id }));
  const guilds = all.filter((guild) => (source === "all" || Boolean(source === "bot" ? guild.bot : guild.oauth)) && `${guild.name} ${guild.id} ${guild.bot?.nickname || ""} ${guild.member?.nick || ""}`.toLocaleLowerCase().includes(filter.trim().toLocaleLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const pages = Math.max(1, Math.ceil(guilds.length / PAGE)), current = Math.min(page, pages);
  return <>
    <Toolbar>
      <SearchField value={filter} onChange={(value) => { setFilter(value); setPage(1); }} placeholder={t("Name, Server-ID oder Nickname", "Name, server ID or nickname")} label={t("Server durchsuchen", "Search servers")} />
      <Select literal aria-label={t("Quelle", "Source")} value={source} onChange={(value) => { setSource(value); setPage(1); }} options={[{ value: "all", label: t("Alle Quellen", "All sources") }, { value: "bot", label: t("Vom Bot gesehen", "Seen by the bot") }, { value: "oauth", label: t("Von der Person freigegeben", "Authorized by the person") }]} />
    </Toolbar>
    <Section flush>{!guilds.length ? <Empty title={t("Kein Server passt", "No matching server")} /> : <ul className="adm-rows">{guilds.slice((current - 1) * PAGE, current * PAGE).map(({ id, bot, oauth, member, name }) => {
      const value = bot?.permissions || oauth?.permissions || "0";
      const admin = /^[0-9]{1,24}$/.test(value) && (BigInt(value) & BigInt(8)) !== BigInt(0);
      const icon = bot?.guild_icon || (oauth?.icon && /^[a-zA-Z0-9_]{1,128}$/.test(oauth.icon) ? `https://cdn.discordapp.com/icons/${id}/${oauth.icon}.${oauth.icon.startsWith("a_") ? "gif" : "png"}?size=128` : null);
      return <li key={id} className="adm-row"><details className="adm-lookup-row">
        <summary><Avatar src={cdn(icon) ? icon : null} name={name} size={36} square /><span className="adm-row-text"><b>{name}</b><small>{[bot && t("Bot", "Bot"), oauth && t("Freigabe", "Authorization")].filter(Boolean).join(" + ")}</small></span>{bot?.is_owner || oauth?.owner ? <Status tone="info">{t("Inhaber", "Owner")}</Status> : admin ? <Status tone="info">Admin</Status> : null}</summary>
        <Facts items={known([
          [t("Server-ID", "Server ID"), <CopyId key="id" value={id} label={t("ID kopieren", "Copy ID")} />], ["Nickname", bot ? bot.nickname : member?.nick], [t("Beigetreten", "Joined"), date(bot ? bot.joined_at : member?.joined_at)],
          [t("Boostet seit", "Boosting since"), date(bot ? bot.premium_since : member?.premium_since)], [t("Höchste Rolle", "Highest role"), bot?.top_role], [t("Timeout bis", "Timed out until"), date(bot ? bot.timeout_until : member?.communication_disabled_until)],
          [t("Beitritt noch offen", "Membership pending"), bool(bot?.pending ?? member?.pending)], [t("Mitglieder", "Members"), number(bot?.member_count)], [t("Kanäle", "Channels"), number(bot?.channel_count)], [t("Rollen auf dem Server", "Server roles"), number(bot?.role_count)],
          [t("Server erstellt", "Server created"), date(bot?.guild_created_at)], [t("Inhaber-ID", "Owner ID"), bot?.guild_owner_id], [t("Berechtigungswert", "Permission value"), value],
        ])} />
        {bot?.guild_avatar && cdn(bot.guild_avatar) && <p style={{ marginTop: 12 }}><Avatar src={bot.guild_avatar} name={name} size={48} /></p>}
        {bot?.role_details.length ? <div className="adm-block"><h3>{t("Rollen", "Roles")}</h3><div className="adm-tags">{bot.role_details.map((role) => <span key={role.id} data-tip={`${role.id} · ${t("Position", "Position")} ${role.position}${role.managed ? ` · ${t("verwaltet", "managed")}` : ""}`}><i className="adm-swatch" style={{ marginRight: 7, background: role.color ? `#${role.color.toString(16).padStart(6, "0")}` : "#99aab5" }} />{role.name}</span>)}</div></div>
          : member?.roles.length ? <div className="adm-block"><h3>{t("Rollen-IDs", "Role IDs")}</h3><div className="adm-tags">{member.roles.map((role) => <span key={role}>{role}</span>)}</div></div> : null}
        {Boolean(bot?.permission_names.length) && <div className="adm-block"><h3>{t("Berechtigungen", "Permissions")}</h3><div className="adm-tags">{bot!.permission_names.map((permission) => <span key={permission}>{permission.replace(/_/g, " ")}</span>)}</div></div>}
        {oauth && <div className="adm-block"><h3>{t("Stand der Freigabe", "At authorization")}</h3><Facts items={known([
          [t("Erfasst", "Captured"), date(snapshot?.captured_at)], [t("Inhaber", "Owner"), bool(oauth.owner)], [t("Berechtigungswert", "Permission value"), oauth.permissions],
          ...(member ? [["Nickname", member.nick], [t("Beigetreten", "Joined"), date(member.joined_at)], [t("Boostet seit", "Boosting since"), date(member.premium_since)], [t("Timeout bis", "Timed out until"), date(member.communication_disabled_until)], [t("Beitritt noch offen", "Membership pending"), bool(member.pending)],
            [t("Stummgeschaltet", "Muted"), bool(member.mute)], [t("Taubgeschaltet", "Deafened"), bool(member.deaf)], [t("Flags", "Flags"), member.flags], [t("Server-Avatar", "Server avatar"), member.avatar], [t("Rollen-IDs", "Role IDs"), bot ? member.roles.join(", ") : null]] as Fact[] : []),
        ])} /></div>}
      </details></li>;
    })}</ul>}</Section>
    <Pager page={current} pages={pages} onPage={setPage} />
    <p className="adm-muted">{t("Der Bot sieht nur eingelesene Mitglieder. Freigegebene Serverlisten können seither veraltet sein.", "The bot only sees loaded members. Authorized server lists may be out of date.")}</p>
  </>;
}

function GitHub({ sources, t, date, number }: Shared & { sources: PublicSource[] }) {
  const problem = { identity_mismatch: t("Die Konto-ID stimmt nicht mehr. Die Daten werden nicht zugeordnet.", "The account ID no longer matches. The data is not attributed."), rate_limited: t("GitHub begrenzt den Abruf gerade. Versuche es später.", "GitHub is currently rate limiting. Try again later."), not_found: t("Das Profil gibt es nicht mehr.", "The profile no longer exists."), unavailable: t("GitHub hat nicht geantwortet.", "GitHub did not respond.") };
  return <Section title={t("Öffentliche GitHub-Daten", "Public GitHub data")}>
    {!sources.length && <p className="adm-muted">{t("Kein sichtbares, bestätigtes GitHub-Konto freigegeben. Ähnliche Namen werden nicht geraten.", "No visible, verified GitHub account authorized. Similar names are never guessed.")}</p>}
    {sources.map((item) => <div key={`${item.provider}-${item.account_id}`} className="adm-block"><h3>{item.status !== "identity_mismatch" && /^https:\/\/github\.com\/[A-Za-z0-9-]+$/.test(item.url) ? <a className="adm-link" href={item.url} target="_blank" rel="noopener noreferrer">{item.login || item.name}</a> : item.login || item.name}</h3>
      {item.status !== "available" ? <p className="adm-muted">{problem[item.status]}</p> : <>{item.bio && <p style={{ marginBottom: 10 }}>{item.bio}</p>}<Facts items={known([
        ["Name", item.public_name], ["ID", item.account_id], [t("Unternehmen", "Company"), item.company], ["Repositories", number(item.public_repos)], ["Gists", number(item.public_gists)], [t("Follower", "Followers"), number(item.followers)], [t("Folgt", "Following"), number(item.following)], [t("Erstellt", "Created"), date(item.created_at)], [t("Aktualisiert", "Updated"), date(item.updated_at)],
      ])} /></>}</div>)}
  </Section>;
}

function Sources({ result, t, date }: Shared & { result: LookupResult }) {
  const { profile, bot, oauth: snapshot, public_sources: publicSources } = result;
  const bool = (value?: boolean) => value === undefined ? "—" : value ? t("Vollständig", "Complete") : t("Unvollständig", "Incomplete");
  return <Split ratio="main">
    <Section title={t("Woher die Angaben stammen", "Where the data comes from")}><ul className="adm-timeline">
      <li data-tone={profile.fetched_from_discord ? undefined : "warn"}><b>Discord</b><p>{profile.fetched_from_discord ? t("Profil gerade frisch abgerufen.", "Profile freshly retrieved.") : profile.found ? t("Profil aus dem Cache des Bots, ein frischer Abruf war nicht möglich.", "Profile from the bot cache; a fresh request was not possible.") : t("Profil nicht abrufbar.", "Profile unavailable.")}</p><small>{date(result.retrieved_at)}</small></li>
      <li><b>{t("Cache des Bots", "Bot cache")}</b><p>{t(`${bot.guilds_checked} Server geprüft. Nicht eingelesene Mitglieder fehlen, andere Server der Person kennt der Bot nicht.`, `${bot.guilds_checked} servers checked. Members not loaded are missing, and the bot does not know the person's other servers.`)}{!bot.members_intent && ` ${t("Der Mitglieder-Intent ist aus.", "The members intent is off.")}`}</p></li>
      <li data-tone={snapshot ? undefined : "warn"}><b>{t("Freigabe der Person", "Authorization by the person")}</b><p>{snapshot ? t("Momentaufnahme, kein heutiger Stand.", "A snapshot, not the current state.") : t("Keine aktuelle Freigabe.", "No current authorization.")}</p>{snapshot && <small>{date(snapshot.captured_at)}</small>}</li>
      <li><b>GitHub</b><p>{t(`${publicSources.filter((item) => item.status === "available").length} von ${publicSources.length} freigegebenen Profilen abgerufen. Andere Dienste werden nicht durchsucht.`, `${publicSources.filter((item) => item.status === "available").length} of ${publicSources.length} authorized profiles retrieved. Other services are not searched.`)}</p></li>
    </ul>
      <p className="adm-muted" style={{ marginTop: 18 }}>{t("Fehlende Daten beweisen nicht, dass es nichts gibt. IP-Adressen, Passwörter, Tokens und private Nachrichten zeigt der Lookup nie.", "Missing data does not prove that nothing exists. Lookup never shows IP addresses, passwords, tokens or private messages.")}</p>
    </Section>
    {snapshot && <div className="adm-stack">
      <Section title={t("Momentaufnahme", "Snapshot")}><Facts items={known([
        [t("Quelle", "Source"), snapshot.source === "verification" ? t("Serververifizierung", "Server verification") : t("Dashboard-Anmeldung", "Dashboard sign-in")], [t("Erfasst", "Captured"), date(snapshot.captured_at)], [t("Wird gelöscht", "Will be deleted"), date(snapshot.expires_at)],
        [t("Serverliste", "Server list"), bool(snapshot.complete)], [t("Verknüpfte Konten", "Connected accounts"), bool(snapshot.connections_complete)], [t("Mitgliedschaften", "Memberships"), bool(snapshot.memberships_complete)],
        ...Object.entries(snapshot.profile).map(([key, value]) => [<span key={key} className="adm-code">{key}</span>, typeof value === "boolean" ? value ? t("Ja", "Yes") : t("Nein", "No") : value] as Fact),
      ])} /></Section>
      <OwnerOAuthDetails snapshot={snapshot} section="permissions" />
    </div>}
  </Split>;
}
