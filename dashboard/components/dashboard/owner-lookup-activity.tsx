"use client";

/** Gespeicherte Ereignisse zu einem Konto, jeweils mit Quelle und Zeitpunkt. Nichts wird nachträglich ergänzt. */

import React, { useMemo, useState } from "react";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import type { OwnerOAuthSnapshot } from "./owner-oauth-details";
import { Empty, Facts, Figures, Pager, Section, Select, Split, Status, Toolbar } from "./admin-ui";

export type LookupActivity = {
  events: Array<{ id: string; kind: string; source: string; table: string; at: number | null; guild_id: string; method?: string; outcome?: string; actor_id?: string; scopes?: string[]; device_class?: string; device?: string; reason?: string; unusual?: boolean; entry_path?: string }>;
  verifications: Array<{ guild_id: string; latest_success_at?: number | null; method?: string; current_status: string; role_ids?: string[]; observed_at?: number; requires_verify?: boolean; last_checked_at?: number; verification_count: number }>;
  login: { first_seen: number; last_seen: number; login_count: number; last_path: string } | null;
  sources: Array<{ id: string; table: string; status: string; retained_count: number }>;
  retention_days: number; per_source_limit: number; activity_limit: number; retrieved_at: number;
};
const PAGE = 20;

export function OwnerLookupActivity({ activity, snapshot, guildNames }: { activity?: LookupActivity; snapshot: OwnerOAuthSnapshot | null; guildNames: Record<string, string> }) {
  const locale = useWebsiteLocale();
  const de = locale.startsWith("de");
  const t = (a: string, b: string) => de ? a : b;
  const [kind, setKind] = useState("all");
  const [guild, setGuild] = useState("all");
  const [page, setPage] = useState(1);
  const date = (value?: number | null) => value ? new Date(value * 1000).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : t("Nicht aufgezeichnet", "Not recorded");
  const labels: Record<string, string> = {
    dashboard_sign_in: t("Im Dashboard angemeldet", "Signed in to the dashboard"), dashboard_login_denied: t("Anmeldung abgewiesen", "Sign-in denied"),
    oauth_authorized: t("Daten freigegeben", "Data authorized"), verification_attempt: t("Verifizierung begonnen", "Verification started"),
    verification_success: t("Verifizierung erfolgreich", "Verification succeeded"), verification_denied: t("Verifizierung abgelehnt", "Verification denied"),
    verification_failed: t("Verifizierung fehlgeschlagen", "Verification failed"), verification_removed: t("Verifizierung entzogen", "Verification removed"),
    verification_review: t("Rollenentzug fehlgeschlagen", "Role removal failed"),
  };
  const reasons: Record<string, string> = {
    server_blacklist: t("Server-Sperrliste", "Server blocklist"), account_too_young: t("Konto zu jung", "Account too young"), not_a_member: t("Kein Servermitglied", "Not a server member"),
    not_configured: t("Nicht eingerichtet", "Not configured"), security_changed: t("Prüfregeln geändert", "Security rules changed"), security_unavailable: t("Prüfdienst nicht erreichbar", "Security checks unavailable"),
    role_error: t("Rollenänderung fehlgeschlagen", "Role change failed"), oauth_revoked: t("Freigabe widerrufen", "Authorization revoked"), math_failed: t("Rechenaufgabe falsch", "Math check failed"),
    captcha_failed: t("CAPTCHA falsch", "CAPTCHA failed"), browser_failed: t("Browserprüfung fehlgeschlagen", "Browser check failed"), vpn_detected: t("VPN erkannt", "VPN detected"),
    security_rate_limited: t("Zu viele Versuche", "Too many attempts"), role_missing: t("Verifizierungsrolle fehlt", "Verification role missing"), grant_revoked: t("Freigabe widerrufen", "Authorization revoked"),
    missing_scope: t("Berechtigung fehlt", "Permission missing"), unknown: t("Grund nicht aufgezeichnet", "Reason not recorded"),
  };
  const outcomes: Record<string, string> = {
    pending: t("Zusatzprüfung offen", "Additional checks pending"), role_error: t("Rollenänderung fehlgeschlagen", "Role change failed"), error: t("Fehler", "Error"),
  };
  const method = (value?: string) => value === "manual" ? t("von Hand im Dashboard", "manually in the dashboard") : value === "oauth" ? "Discord OAuth2" : value || "";
  const source = (value: string) => value === "dashboard" ? "Dashboard" : value === "membership_guard" ? t("Automatische Mitgliedschaftsprüfung", "Automatic membership check") : t("Serververifizierung", "Server verification");
  const events = useMemo(() => activity?.events.filter((row) => (kind === "all" || row.kind === kind) && (guild === "all" || row.guild_id === guild)) || [], [activity, kind, guild]);
  if (!activity) return <Section><Empty title={t("Der Verlauf ist gerade nicht verfügbar", "History is currently unavailable")}>{t("Suche die ID noch einmal.", "Search the ID again.")}</Empty></Section>;
  const pages = Math.max(1, Math.ceil(events.length / PAGE)), current = Math.min(page, pages);
  const guildIds = [...new Set([...activity.events, ...activity.verifications].map((row) => row.guild_id))].filter(Boolean);
  const bad = (row: LookupActivity["events"][number]) => /denied|failed|removed|review/.test(row.kind);
  const email = snapshot?.scopes.includes("email") && typeof snapshot.profile.email === "string" ? snapshot.profile.email : "";
  return (
    <div data-no-translate data-lookup-activity className="adm-stack">
      <Figures items={[
        { label: t("Anmeldungen gesamt", "Total sign-ins"), value: activity.login?.login_count ?? "—", note: `${activity.events.filter((row) => row.kind === "dashboard_sign_in").length} ${t("davon einzeln gespeichert", "stored individually")}` },
        { label: t("Zuerst im Dashboard", "First in dashboard"), value: <span className="adm-figure-text">{date(activity.login?.first_seen)}</span> },
        { label: t("Zuletzt im Dashboard", "Last in dashboard"), value: <span className="adm-figure-text">{date(activity.login?.last_seen)}</span>, note: t("auch ohne neue Anmeldung", "even without a new sign-in") },
      ]} />
      <Split ratio="main">
        <Section title={t("Ereignisse", "Events")} hint={`${t("Zeitzone", "Time zone")} ${Intl.DateTimeFormat().resolvedOptions().timeZone}`}>
          <Toolbar>
            <Select literal aria-label={t("Ereignistyp", "Event type")} value={kind} onChange={(value) => { setKind(value); setPage(1); }} options={[{ value: "all", label: t("Alle Ereignisse", "All events") }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
            <Select literal aria-label={t("Serverfilter", "Server filter")} value={guild} onChange={(value) => { setGuild(value); setPage(1); }} options={[{ value: "all", label: t("Alle Server", "All servers") }, ...guildIds.map((id) => ({ value: id, label: guildNames[id] || id }))]} />
          </Toolbar>
          {!events.length ? <Empty title={t("Kein Ereignis passt", "No matching event")} /> : <ol className="adm-timeline">{events.slice((current - 1) * PAGE, current * PAGE).map((row) => (
            <li key={row.id} data-tone={bad(row) ? "warn" : undefined}>
              <b>{labels[row.kind] || row.kind}</b>
              <p><small><time dateTime={row.at ? new Date(row.at * 1000).toISOString() : undefined}>{date(row.at)}</time>{[row.guild_id && (guildNames[row.guild_id] || row.guild_id), method(row.method), row.outcome && outcomes[row.outcome]].filter(Boolean).map((text) => ` · ${text}`)}</small></p>
              {row.reason && <p>{t("Grund", "Reason")}: {reasons[row.reason] || row.reason}</p>}
              {(row.device || row.device_class) && <p><small>{row.device ? de ? row.device : row.device.replace(" auf ", " on ").replace("Unbekanntes Gerät", "unknown device") : row.device_class === "mobile" ? t("Mobilgerät", "Mobile device") : row.device_class === "desktop" ? "Desktop" : t("Unbekanntes Gerät", "Unknown device")}{row.unusual && ` · ${t("andere Geräteart als zuvor", "different device type than before")}`}</small></p>}
              {row.entry_path && <p><small>{t("Ziel", "Destination")}: {row.entry_path}</small></p>}
              {row.scopes?.length ? <p><small>{row.scopes.join(", ")}</small></p> : null}
              {row.actor_id && <p><small>{t("Ausgeführt von", "Performed by")} {row.actor_id}</small></p>}
              <p><small>{source(row.source)} · {row.table}</small></p>
            </li>))}</ol>}
          <Pager page={current} pages={pages} onPage={setPage} />
        </Section>
        <div className="adm-stack">
          <Section title={t("Verifizierung", "Verification")} hint={t("Der heutige Stand kommt aus dem Cache des Bots.", "The current state comes from the bot cache.")}>
            {!activity.verifications.length ? <p className="adm-muted">{t("Nichts gespeichert.", "Nothing stored.")}</p> : activity.verifications.map((row) => <div key={row.guild_id} className="adm-block"><h3>{guildNames[row.guild_id] || row.guild_id}</h3>
              <p><Status tone={row.current_status === "verified" ? "ok" : row.current_status === "not_verified" ? "warn" : "idle"}>{row.current_status === "verified" ? t("Verifiziert", "Verified") : row.current_status === "not_verified" ? t("Rollen unvollständig", "Roles incomplete") : t("Heutiger Stand unbekannt", "Current state unknown")}</Status></p>
              <Facts items={[[t("Zuletzt erfolgreich", "Last success"), `${date(row.latest_success_at)}${row.method ? `, ${method(row.method)}` : ""}`], [t("Erfolge", "Successes"), row.verification_count],
                [t("Letzte Prüfung", "Last check"), `${date(row.last_checked_at)}${row.requires_verify ? `, ${t("erneut nötig", "needed again")}` : ""}`], [t("Rollen gesehen", "Roles observed"), date(row.observed_at)]]} /></div>)}
          </Section>
          <Section title={t("E-Mail", "Email")}>{email ? <><p className="adm-prose">{email}</p><p className="adm-muted">{t("Ausdrücklich freigegeben, erfasst", "Expressly authorized, captured")} {date(snapshot!.captured_at)}. {snapshot!.profile.email_verified === true ? t("Bei Discord bestätigt.", "Verified by Discord.") : t("Bestätigung nicht belegt.", "Verification not established.")}</p></>
            : <p className="adm-muted">{t("Keine Adresse freigegeben. Eine Discord-ID allein liefert keine.", "No address authorized. A Discord ID alone does not provide one.")}</p>}</Section>
          <Section title={t("Speicherquellen", "Storage sources")}><Facts items={activity.sources.map((row) => [<span key={row.id} className="adm-code">{row.table}</span>, row.status === "available" ? `${row.retained_count} ${t("Einträge", "entries")}` : row.status === "not_recorded" ? t("Noch nichts aufgezeichnet", "Nothing recorded yet") : t("Gerade nicht lesbar", "Currently unreadable")])} />
            <p className="adm-muted" style={{ marginTop: 12 }}>{t(`Zusatzereignisse bleiben ${activity.retention_days} Tage, höchstens ${activity.activity_limit} je Konto. Je Quelle erscheinen die letzten ${activity.per_source_limit} Einträge. Das ist weder ein Surfverlauf noch eine Liste offener Sitzungen.`, `Additional events are kept for ${activity.retention_days} days, at most ${activity.activity_limit} per account. The latest ${activity.per_source_limit} entries per source are shown. This is neither a browsing history nor a list of open sessions.`)}</p></Section>
        </div>
      </Split>
    </div>
  );
}
