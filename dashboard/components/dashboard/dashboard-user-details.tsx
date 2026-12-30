"use client";

/** Ein Dashboard-Konto: Anmeldungen, Rollen, erreichbare Server und Eingriffe. */

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Coins, Download, ExternalLink, Gem, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { type DashboardUserDetail, discordImage, userDisplayName } from "@/lib/dashboard-users";
import { number } from "@/lib/admin-format";
import { CoinsAdmin } from "./coins-admin";
import { PremiumGrant } from "./premium-admin";
import { UserManagementDialog, type UserAction, useUserTimeZone } from "./dashboard-user-controls";
import { Avatar, Button, CopyId, Dialog, Empty, Facts, Figures, IconButton, Loaded, Notice, Pager, Row, Rows, SearchField, Section, Segmented, Select, Split, Status, Toggle, Toolbar, useAction, useResource } from "./admin-ui";

type Event = { key: string; type: "login" | "role" | "security"; at: number; title: string; detail: string; actor?: string; path?: string; changed?: boolean; revoked?: boolean; recordedAt?: number };
type Common = { guild_id: string; guild_name: string; member_count: number; joined_at: number; top_role: string };
type View = "overview" | "history" | "roles" | "servers";
const PAGE = 20;

export function DashboardUserDetails({ userId, currentUserId, canManage = false, actorOwner = false, actorRank = 0, canOpen = () => false }: {
  userId: string; currentUserId?: string; canManage?: boolean; actorOwner?: boolean; actorRank?: number; canOpen?: (tab: string) => boolean;
}) {
  const locale = useWebsiteLocale();
  const zone = useUserTimeZone();
  const t = useCallback((de: string, en: string) => (locale === "en-GB" ? en : de), [locale]);
  const load = useCallback(() => api.getDashboardUser(userId) as Promise<DashboardUserDetail>, [userId]);
  const resource = useResource(load);
  const [view, setView] = useState<View>("overview");
  const [action, setAction] = useState<UserAction | null>(null);
  const [giving, setGiving] = useState<"premium" | "coins" | null>(null);
  const mayPremium = canOpen("premium"), mayCoins = canOpen("coins");
  // Premium kommt aus der Liste des Premium-Reiters. Ein Ausfall dort darf das Konto nicht verdecken.
  const loadPremium = useCallback(async () => {
    const accounts: any[] = (await api.listPremiumAccounts(300))?.accounts || [];
    // Eine volle Liste kann das Konto auslassen. Dann ist „kein Premium“ nicht belegt.
    return { account: accounts.find((entry) => String(entry.user_id) === userId), complete: accounts.length < 300 };
  }, [userId]);
  const premium = useResource<any>(mayPremium ? loadPremium : null);
  const [common, setCommon] = useState<Common[] | null>(null);
  const { busy, run } = useAction();
  const date = useCallback((seconds: number) => seconds ? new Date(seconds * 1000).toLocaleString(locale, { timeZone: zone, dateStyle: "medium", timeStyle: "short" }) : "—", [locale, zone]);
  const tools: Array<[string, string, string]> = [
    ["userlookup", t("Auf allen Servern suchen", "Search all servers"), t("Mitgliedschaften, globale Sperren und Maßnahmen", "Memberships, global bans and measures")],
    ["members", t("Stummschalten, kicken oder bannen", "Mute, kick or ban"), t("Auf einem einzelnen Server", "On a single server")],
    ["louckup", "Lookup", t("Geschützte Suche für Owner", "Protected search for owners")],
    ["privacy", t("Alle Daten löschen", "Delete all data"), t("Endgültig, auf Wunsch der Person", "Permanent, at the person's request")],
  ];
  const back = <Link className="adm-back" href="/dashboard/admin#dashusers"><ArrowLeft size={16} aria-hidden="true" />{t("Alle Nutzer", "All users")}</Link>;
  return (
    <div className="adm-stack" data-no-translate>
      {!resource.data && <div className="adm-hero">{back}</div>}
      {!resource.data && <h1 className="sr-only">{t("Dashboard-Nutzer", "Dashboard user")}</h1>}
      <Loaded resource={resource} rows={6} figures={4}>{(data) => {
        const isSelf = currentUserId === userId;
        const mayAct = canManage && (actorOwner || isSelf || (!data.is_owner && data.highest_rank < actorRank));
        const mayBan = mayAct && !isSelf && !data.is_owner;
        return <>
          <div className="adm-hero">{back}<header className="adm-identity">
            <Avatar src={discordImage(data.avatar) ? data.avatar : null} name={userDisplayName(data)} size={64} />
            <div><h1>{userDisplayName(data)}</h1><p>
              {data.banned ? <Status tone="bad">{t("Gesperrt", "Banned")}</Status> : data.is_owner ? <Status tone="info">Owner</Status> : <Status tone="ok">{t("Zugang frei", "Access allowed")}</Status>}
              {isSelf && <span>{t("Dein Konto", "Your account")}</span>}<CopyId value={userId} label={t("Discord-ID kopieren", "Copy Discord ID")} /></p></div>
            <span className="adm-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" />
          </header></div>
            <div className="adm-actions">
              {mayPremium && <Button icon={Gem} onClick={() => setGiving("premium")}>{t("Premium geben", "Give Premium")}</Button>}
              {mayCoins && <Button icon={Coins} onClick={() => setGiving("coins")}>{t("Coins geben", "Give coins")}</Button>}
              {mayAct && <Button onClick={() => setAction("revoke")}>{t("Alle Geräte abmelden", "Sign out all devices")}</Button>}
              {mayAct && data.banned && <Button tone="primary" onClick={() => setAction("unban")}>{t("Sperre aufheben", "Lift ban")}</Button>}
              {mayBan && !data.banned && <Button tone="danger" onClick={() => setAction("ban")}>{t("Zugang sperren", "Block access")}</Button>}
              <a className="adm-btn" href={`https://discord.com/users/${userId}`} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} aria-hidden="true" /><span>Discord</span></a>
              <IconButton icon={RefreshCw} label={t("Aktualisieren", "Refresh")} busy={resource.busy} onClick={() => { void resource.reload(); if (mayPremium) void premium.reload(); }} />
            </div>
          {data.ban && <Notice tone="bad" title={t("Dashboard-Sperre", "Dashboard ban")}><p>{data.ban.reason || t("Kein Grund hinterlegt.", "No reason recorded.")}</p>
            <p>{date(data.ban.banned_at)} – {data.ban.expires_at ? date(data.ban.expires_at) : t("dauerhaft", "permanent")} · {t("von", "by")} {data.ban.banned_by || "—"}</p></Notice>}
          <Figures items={[
            { label: t("Anmeldungen", "Sign-ins"), value: number(data.login?.login_count), note: data.login ? `${t("seit", "since")} ${date(data.login.first_seen)}` : t("Noch keine erfasst", "None recorded yet") },
            { label: t("Teamrang", "Team rank"), value: number(data.highest_rank) },
            { label: t("Berechtigungen", "Permissions"), value: number(data.permission_count) },
            { label: t("Erreichbare Server", "Reachable servers"), value: number(data.reachable_guilds.length), onClick: () => setView("servers") },
          ]} />
          <Segmented label={t("Ansicht", "View")} value={view} onChange={setView} options={[
            { value: "overview", label: t("Überblick", "Overview") }, { value: "history", label: t("Zeitverlauf", "Timeline") },
            { value: "roles", label: t("Rollen und Rechte", "Roles and permissions"), count: data.roles.length }, { value: "servers", label: t("Server", "Servers"), count: data.reachable_guilds.length }]} />

          {view === "overview" && <Split ratio="main">
            <Section title={t("Letzte Anmeldungen", "Recent sign-ins")} actions={data.sessions.length > 0 && <Button tone="plain" onClick={() => setView("history")}>{t("Ganzer Verlauf", "Full timeline")}</Button>} flush>
              {!data.sessions.length ? <Empty title={t("Noch keine Anmeldung gespeichert", "No sign-in stored yet")} /> : <Rows>{data.sessions.slice(0, 5).map((item) => (
                <Row key={item.id} title={item.device || t("Unbekanntes Gerät", "Unknown device")} meta={item.entry_path || t("Ziel nicht erfasst", "Destination not recorded")} trailing={<span className="adm-muted">{date(item.session_issued_at_ms ? item.session_issued_at_ms / 1000 : item.created_at)}</span>} />))}</Rows>}
            </Section>
            <div className="adm-stack">
            <Section title={t("Konto", "Account")}><Facts items={[
              ...(mayPremium ? [["Premium", premium.data?.account?.premium ? premium.data.account.lifetime ? t("Unbegrenzt", "Unlimited") : `${t("bis", "until")} ${date(premium.data.account.expires_at)}`
                : premium.error ? t("Gerade nicht abrufbar", "Not available right now") : premium.data ? premium.data.account || premium.data.complete ? t("Kein Premium", "No Premium") : t("Im Premium-Bereich prüfen", "Check in the Premium area") : "…"] as [string, React.ReactNode]] : []),
              [t("Benutzername", "Username"), data.username || "—"], [t("Anzeigename", "Display name"), data.display_name || "—"],
              [t("Zuletzt angemeldet", "Last sign-in"), date(data.login?.last_seen || 0)], [t("Letztes Ziel", "Last destination"), data.login?.last_path || "—"],
              [t("Alle Geräte abgemeldet", "All devices signed out"), date(data.revoked_before_ms / 1000)], [t("Globale Abmeldung", "Global sign-out"), date(data.global_revoked_before_ms / 1000)],
              [t("Stand", "As of"), date(data.retrieved_at)],
            ]} />
              {mayAct && (data.login || data.sessions.length > 0) && <div className="adm-block"><Button tone="danger" onClick={() => setAction("forget")}>{t("Anmeldeverlauf löschen", "Delete sign-in history")}</Button></div>}
            </Section>
            {tools.some(([id]) => canOpen(id)) && <Section title={t("Seltene Aktionen", "Rare actions")} hint={t("Diese Bereiche brauchen die Discord-ID. Du kannst sie oben kopieren.", "These areas need the Discord ID. You can copy it above.")} flush><Rows>
              {tools.filter(([id]) => canOpen(id)).map(([id, title, hint]) => <Row key={id} title={title} meta={hint} trailing={<Link className="adm-btn" href={id === "louckup" ? "/dashboard/admin/louckup" : `/dashboard/admin#${id}`}>{t("Öffnen", "Open")}</Link>} />)}</Rows></Section>}
            </div>
          </Split>}
          {view === "history" && <Timeline data={data} userId={userId} zone={zone} date={date} t={t} />}
          {view === "roles" && <Split ratio="main">
            <Section title={t("Dashboard-Rollen", "Dashboard roles")} flush actions={<Link className="adm-btn" href="/dashboard/admin#team">{t("Team öffnen", "Open team")}</Link>}>
              {!data.roles.length ? <Empty title={t("Keine Dashboard-Rolle", "No dashboard role")} /> : <Rows>{data.roles.map((role, index) => (
                <Row key={`${role.key}-${index}`} lead={<i className="adm-swatch" style={{ background: role.color }} />} title={role.label}
                  meta={<>{t("Vergeben", "Granted")} {date(role.granted_at)} {t("von", "by")} {role.granted_by || "—"}<br />{role.guild_ids.length ? `${t("Nur für", "Only for")} ${role.guild_ids.join(", ")}` : t("Gilt auf allen Servern", "Applies to all servers")}{role.note && <><br />{role.note}</>}</>} trailing={<span className="adm-muted">{t("Rang", "Rank")} {role.rank}</span>} />))}</Rows>}
            </Section>
            <Section title={t("Wirksame Berechtigungen", "Effective permissions")}>{data.permissions.length ? <div className="adm-tags">{data.permissions.map((permission) => <span key={permission}>{permission}</span>)}</div>
              : <p className="adm-muted">{t("Keine aus Dashboard-Rollen. Eigene Server kann das Konto trotzdem verwalten.", "None from dashboard roles. The account can still manage its own servers.")}</p>}</Section>
          </Split>}
          {view === "servers" && <Servers data={data} common={common} busy={busy === "common"} t={t} date={date}
            onLoad={() => void run("common", async () => setCommon((await api.lookupUser(userId)).guilds || []))} />}
          {giving === "premium" && <PremiumGrant userId={userId} onClose={() => setGiving(null)} onDone={() => { setGiving(null); void premium.reload(); }} />}
          {giving === "coins" && <Dialog size="large" title={t("Coins geben", "Give coins")} description={userDisplayName(data)} onClose={() => setGiving(null)}><CoinsAdmin userId={userId} /></Dialog>}
          {action && <UserManagementDialog action={action} userId={userId} name={userDisplayName(data)} onClose={() => setAction(null)} onDone={() => { setAction(null); setCommon(null); void resource.reload(); }} />}
        </>;
      }}</Loaded>
    </div>
  );
}

type Shared = { t: (de: string, en: string) => string; date: (seconds: number) => string };

function Servers({ data, common, busy, onLoad, t, date }: Shared & { data: DashboardUserDetail; common: Common[] | null; busy: boolean; onLoad: () => void }) {
  const [query, setQuery] = useState("");
  const guilds = data.reachable_guilds.filter((guild) => `${guild.guild_name} ${guild.guild_id}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <Split>
    <Section title={t("Kann verwalten", "Can manage")} hint={t("Aus Dashboard-Rollen und Discord-Rechten. Eine Sperre geht vor.", "From dashboard roles and Discord permissions. A ban takes precedence.")} flush>
      {data.reachable_guilds.length > 8 && <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--adm-line)" }}><SearchField value={query} onChange={setQuery} placeholder={t("Name oder Server-ID", "Name or server ID")} /></div>}
      {!guilds.length ? <Empty title={data.reachable_guilds.length ? t("Kein Server passt", "No matching server") : t("Kein erreichbarer Server bekannt", "No reachable server known")} /> : <div className="adm-scroll"><Rows>{guilds.map((guild) => (
        <Row key={guild.guild_id} title={guild.guild_name} meta={<CopyId value={guild.guild_id} />} trailing={<span className="adm-muted">{guild.via === "guild owner" ? t("Inhaber", "Owner") : guild.via === "Discord admin" ? t("Discord-Rechte", "Discord permissions") : t("Dashboard-Rolle", "Dashboard role")}</span>} />))}</Rows></div>}
    </Section>
    <Section title={t("Ist Mitglied", "Is a member")} hint={t("Gemeinsame Server mit dem Bot. Mitgliedschaft allein gibt keinen Zugriff.", "Servers shared with the bot. Membership alone grants no access.")} flush actions={common && <Button busy={busy} onClick={onLoad}>{t("Neu laden", "Reload")}</Button>}>
      {!common ? <Empty title={t("Noch nicht abgefragt", "Not loaded yet")} action={<Button busy={busy} onClick={onLoad}>{t("Mitgliedschaften laden", "Load memberships")}</Button>} />
        : !common.length ? <Empty title={t("Kein gemeinsamer Server", "No shared server")} /> : <div className="adm-scroll"><Rows>{common.map((guild) => (
          <Row key={guild.guild_id} title={guild.guild_name} meta={`${number(guild.member_count)} ${t("Mitglieder", "members")} · ${t("dabei seit", "joined")} ${date(guild.joined_at)}`} trailing={<span className="adm-muted">{guild.top_role}</span>} />))}</Rows></div>}
    </Section>
  </Split>;
}

function Timeline({ data, userId, zone, date, t }: Shared & { data: DashboardUserDetail; userId: string; zone: string }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(1);
  const [rawTimes, setRawTimes] = useState(false);
  const events = useMemo<Event[]>(() => {
    const cutoff = Math.max(data.revoked_before_ms || 0, data.global_revoked_before_ms || 0);
    const list: Event[] = data.sessions.map((item) => {
      const issued = item.session_issued_at_ms || 0;
      return { key: `login-${item.id}`, type: "login", at: issued ? issued / 1000 : item.created_at, recordedAt: item.created_at, title: item.device || t("Unbekanntes Gerät", "Unknown device"),
        detail: t("Anmeldung über Discord", "Sign-in via Discord"), path: item.entry_path || "", changed: !!item.unusual, revoked: !!issued && issued <= cutoff };
    });
    data.roles.forEach((role, index) => { if (role.granted_at) list.push({ key: `role-${role.key}-${index}`, type: "role", at: role.granted_at, title: role.label, detail: t("Dashboard-Rolle vergeben", "Dashboard role granted"), actor: role.granted_by }); });
    if (data.ban?.banned_at) list.push({ key: "ban", type: "security", at: data.ban.banned_at, title: t("Dashboard-Zugang gesperrt", "Dashboard access blocked"), detail: data.ban.reason || t("Kein Grund hinterlegt", "No reason recorded"), actor: data.ban.banned_by });
    if (data.revoked_before_ms) list.push({ key: "revoked", type: "security", at: data.revoked_before_ms / 1000, title: t("Alle Geräte abgemeldet", "All devices signed out"), detail: t("Gilt für dieses Konto", "Applies to this account") });
    if (data.global_revoked_before_ms && data.login?.first_seen && data.login.first_seen <= data.global_revoked_before_ms / 1000) list.push({ key: "global-revoked", type: "security", at: data.global_revoked_before_ms / 1000, title: t("Globale Abmeldung", "Global sign-out"), detail: t("Alle damaligen Sitzungen im Dashboard", "All dashboard sessions at that time") });
    return list.sort((a, b) => b.at - a.at);
  }, [data, t]);
  const filtered = events.filter((event) => (kind === "all" || event.type === kind) && (period === "all" || event.at >= Date.now() / 1000 - Number(period) * 86400)
    && `${event.title} ${event.detail} ${event.path || ""} ${event.actor || ""}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const current = Math.min(page, pages);
  const exportHistory = () => {
    const cell = (value: string) => `"${(/^[=+@\-\t\r\n]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
    const rows = [["Discord ID", "UTC time", "Unix timestamp", "Event", "Description", "Device / role", "Entry path", "Actor ID"],
      ...filtered.map((event) => [userId, new Date(event.at * 1000).toISOString(), String(event.at), event.type, event.detail, event.title, event.path || "", event.actor || ""])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((row) => row.map(cell).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url; link.download = `dashboard-${userId}-timeline.csv`; link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const narrow = (set: (value: string) => void) => (value: string) => { set(value); setPage(1); };
  return <>
    <Toolbar>
      <SearchField value={query} onChange={narrow(setQuery)} placeholder={t("Gerät, Ziel oder Ereignis", "Device, destination or event")} label={t("Verlauf durchsuchen", "Search timeline")} />
      <Select literal aria-label={t("Ereignis", "Event")} value={kind} onChange={narrow(setKind)} options={[{ value: "all", label: t("Alle Ereignisse", "All events") }, { value: "login", label: t("Anmeldungen", "Sign-ins") }, { value: "role", label: t("Rollen", "Roles") }, { value: "security", label: t("Sicherheit", "Security") }]} />
      <Select literal aria-label={t("Zeitraum", "Time range")} value={period} onChange={narrow(setPeriod)} options={[{ value: "all", label: t("Gesamter Verlauf", "Full history") }, { value: "1", label: t("Letzte 24 Stunden", "Last 24 hours") }, { value: "7", label: t("Letzte 7 Tage", "Last 7 days") }, { value: "30", label: t("Letzte 30 Tage", "Last 30 days") }]} />
      <Button icon={Download} disabled={!filtered.length} onClick={exportHistory}>CSV</Button>
    </Toolbar>
    <Section title={`${number(filtered.length)} ${filtered.length === 1 ? t("Ereignis", "event") : t("Ereignisse", "events")}`}
      hint={`${t("Zeiten in", "Times in")} ${zone}. ${t(`Anmeldungen bleiben ${data.session_history_days} Tage gespeichert, höchstens ${data.session_history_limit} je Konto.`, `Sign-ins are kept for ${data.session_history_days} days, at most ${data.session_history_limit} per account.`)}`}
      actions={<label className="adm-check"><Toggle checked={rawTimes} onChange={setRawTimes} label={t("UTC anzeigen", "Show UTC")} /><span>UTC</span></label>}>
      {!filtered.length ? <Empty title={t("Kein Ereignis passt", "No matching event")} /> : <ul className="adm-timeline">{filtered.slice((current - 1) * PAGE, current * PAGE).map((event) => (
        <li key={event.key} data-tone={event.type === "security" ? "bad" : undefined}><b>{event.title}</b>
          <p><small><time dateTime={new Date(event.at * 1000).toISOString()}>{date(event.at)}</time> · {event.detail}{event.type === "login" && ` · ${event.path || t("Ziel nicht erfasst", "destination not recorded")}`}{event.actor && ` · ${t("von", "by")} ${event.actor}`}</small></p>
          {(event.changed || event.revoked) && <p>{event.changed && <Status tone="warn">{t("Andere Geräteart als zuvor", "Different device type than before")}</Status>} {event.revoked && <Status>{t("Sitzung inzwischen beendet", "Session ended since")}</Status>}</p>}
          {rawTimes && <p><small>{new Date(event.at * 1000).toISOString()} · Unix {event.at}{event.recordedAt ? ` · ${t("erfasst", "recorded")} ${event.recordedAt}` : ""}</small></p>}</li>))}</ul>}
    </Section>
    <Pager page={current} pages={pages} onPage={setPage} />
    <p className="adm-muted">{t("Der Verlauf ist eine Rückschau, keine Liste offener Sitzungen. Von Rollen und Sperren ist nur der aktuelle Stand bekannt. IP-Adresse und Standort werden hier nicht erfasst.", "The timeline looks back; it is not a list of open sessions. For roles and bans only the current state is known. IP address and location are not collected here.")}</p>
  </>;
}
