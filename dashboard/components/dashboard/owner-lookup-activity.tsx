"use client";

import { useMemo, useState } from "react";
import { WebsiteSelect } from "@/components/ui/website-select";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import type { OwnerOAuthSnapshot } from "./owner-oauth-details";

export type LookupActivity = {
  events: Array<{
    id: string;
    kind: string;
    source: string;
    table: string;
    at: number | null;
    guild_id: string;
    method?: string;
    outcome?: string;
    actor_id?: string;
    scopes?: string[];
    device_class?: string;
    device?: string;
    reason?: string;
    unusual?: boolean;
    entry_path?: string;
  }>;
  verifications: Array<{
    guild_id: string;
    latest_success_at?: number | null;
    method?: string;
    current_status: string;
    role_ids?: string[];
    observed_at?: number;
    requires_verify?: boolean;
    last_checked_at?: number;
    verification_count: number;
  }>;
  login: {
    first_seen: number;
    last_seen: number;
    login_count: number;
    last_path: string;
  } | null;
  sources: Array<{
    id: string;
    table: string;
    status: string;
    retained_count: number;
  }>;
  retention_days: number;
  per_source_limit: number;
  activity_limit: number;
  retrieved_at: number;
};

export function OwnerLookupActivity({
  activity,
  snapshot,
  guildNames,
}: {
  activity?: LookupActivity;
  snapshot: OwnerOAuthSnapshot | null;
  guildNames: Record<string, string>;
}) {
  const locale = useWebsiteLocale(),
    de = locale.startsWith("de"),
    t = (a: string, b: string) => (de ? a : b);
  const [kind, setKind] = useState("all"),
    [guild, setGuild] = useState("all"),
    [page, setPage] = useState(0);
  const date = (value?: number | null) =>
    value
      ? new Date(value * 1000).toLocaleString(locale, {
          dateStyle: "medium",
          timeStyle: "medium",
        })
      : t("Nicht aufgezeichnet", "Not recorded");
  const labels: Record<string, string> = {
    dashboard_sign_in: t("Dashboard-Anmeldung", "Dashboard sign-in"),
    dashboard_login_denied: t(
      "Dashboard-Anmeldung abgewiesen",
      "Dashboard sign-in denied",
    ),
    oauth_authorized: t(
      "OAuth-Datenfreigabe erfasst",
      "OAuth data authorization recorded",
    ),
    verification_attempt: t("Verifizierung begonnen", "Verification started"),
    verification_success: t(
      "Verifizierung erfolgreich",
      "Verification succeeded",
    ),
    verification_denied: t("Verifizierung abgelehnt", "Verification denied"),
    verification_failed: t(
      "Verifizierung fehlgeschlagen",
      "Verification failed",
    ),
    verification_removed: t("Verifizierung entzogen", "Verification removed"),
    verification_review: t(
      "Rollenentzug fehlgeschlagen",
      "Role removal failed",
    ),
  };
  const sourceLabel = (source: string) =>
    source === "dashboard"
      ? t("Dashboard / Discord OAuth", "Dashboard / Discord OAuth")
      : source === "membership_guard"
        ? t("Automatische Mitgliedschaftsprüfung", "Automatic membership check")
        : t("Discord-Serververifizierung", "Discord guild verification");
  const methodLabel = (method?: string) =>
    method === "manual"
      ? t("Manuell im Dashboard", "Manual dashboard action")
      : method === "oauth"
        ? "Discord OAuth2"
        : method || "—";
  const statusLabel = (status: string) =>
    ({
      success: t("Erfolgreich", "Succeeded"),
      denied: t("Abgelehnt", "Denied"),
      error: t("Fehler", "Error"),
      pending: t("Zusatzprüfung ausstehend", "Additional checks pending"),
      removed: t("Entzogen", "Removed"),
      role_error: t("Rollenänderung fehlgeschlagen", "Role change failed"),
    })[status] ||
    status ||
    "—";
  const events = useMemo(
    () =>
      activity?.events.filter(
        (row) =>
          (kind === "all" || row.kind === kind) &&
          (guild === "all" || row.guild_id === guild),
      ) || [],
    [activity, kind, guild],
  );
  const pages = Math.max(1, Math.ceil(events.length / 20)),
    current = Math.min(page, pages - 1);
  const guildIds = [
    ...new Set([
      ...(activity?.events.map((row) => row.guild_id) || []),
      ...(activity?.verifications.map((row) => row.guild_id) || []),
    ]),
  ].filter(Boolean);
  const card = "rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-6";
  if (!activity)
    return (
      <section data-no-translate className={card}>
        {t(
          "Der Ereignisverlauf ist derzeit nicht verfügbar. Suche die ID erneut.",
          "Activity history is currently unavailable. Search the ID again.",
        )}
      </section>
    );
  return (
    <div data-no-translate data-lookup-activity className="space-y-5">
      <section className={card}>
        <h3 className="text-lg font-semibold">
          {t("Verlauf & Herkunft", "Activity & provenance")}
        </h3>
        <p className="mt-2 text-sm leading-6 text-neutral-400">
          {t(
            "Jeder Eintrag nennt die tatsächliche Datenquelle und den gespeicherten Zeitpunkt. Historische Erfolge beweisen keinen heutigen Verifizierungsstatus. Fehlende Ereignisse werden nicht nachträglich erfunden.",
            "Each entry identifies its actual data source and recorded time. Past success does not prove current verification. Missing events are never reconstructed as facts.",
          )}
        </p>
        <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              t("Erste Dashboard-Erfassung", "First dashboard observation"),
              date(activity.login?.first_seen),
            ],
            [
              t("Zuletzt im Dashboard gesehen", "Last seen in dashboard"),
              date(activity.login?.last_seen),
            ],
            [
              t("Erfasste Anmeldungen insgesamt", "Total recorded sign-ins"),
              activity.login?.login_count ?? "—",
            ],
            [
              t(
                "Aufbewahrte einzelne Anmeldungen",
                "Retained individual sign-ins",
              ),
              activity.events.filter((row) => row.kind === "dashboard_sign_in")
                .length,
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-neutral-500">{label}</dt>
              <dd className="mt-1 break-words text-sm">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-xs text-neutral-500">
          {t(
            "Zuletzt gesehen umfasst normale Dashboard-Aufrufe und ist kein zusätzlicher Login. Historische Zähler und aufbewahrte Einzelereignisse können voneinander abweichen.",
            "Last seen includes ordinary dashboard requests and is not an additional login. Historical totals can differ from retained individual events.",
          )}
        </p>
      </section>
      <section className={card}>
        <h3 className="font-semibold">
          {t("E-Mail & Datenfreigabe", "Email & authorization")}
        </h3>
        {snapshot?.scopes.includes("email") &&
        typeof snapshot.profile.email === "string" ? (
          <>
            <p className="mt-3 break-all">{snapshot.profile.email}</p>
            <p className="mt-2 text-xs text-neutral-400">
              {t(
                "Quelle: Discord-Profil mit ausdrücklich freigegebener E-Mail-Berechtigung. Erfasst:",
                "Source: Discord profile with expressly granted email permission. Captured:",
              )}{" "}
              {date(snapshot.captured_at)} ·{" "}
              {snapshot.profile.email_verified === true
                ? t("Bei Discord bestätigt", "Verified by Discord")
                : t(
                    "Bestätigung nicht nachgewiesen",
                    "Verification not established",
                  )}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm text-neutral-400">
            {t(
              "Keine freigegebene E-Mail-Adresse gespeichert. Eine Discord-ID allein liefert keine E-Mail-Adresse. Der Lookup fordert keine zusätzliche Berechtigung an.",
              "No authorized email address is stored. A Discord ID alone does not provide an email address. Lookup does not request additional permissions.",
            )}
          </p>
        )}
      </section>
      <section className={card}>
        <h3 className="font-semibold">
          {t("Verifizierung je Server", "Verification by server")}
        </h3>
        <p className="mt-2 text-xs leading-5 text-neutral-400">
          {t(
            "Aktuelle Rollen werden ausschließlich aus dem Bot-Mitglieder-Cache mit der gespeicherten Konfiguration verglichen. Bei nicht geladenen Mitgliedern bleibt der heutige Status unbekannt.",
            "Current roles are compared with stored configuration using only the bot member cache. Current status remains unknown for members not loaded into the cache.",
          )}
        </p>
        {!activity.verifications.length && (
          <p className="mt-4 text-sm text-neutral-400">
            {t(
              "Keine gespeicherten Verifizierungsdaten.",
              "No stored verification data.",
            )}
          </p>
        )}
        <div className="mt-4 space-y-3">
          {activity.verifications.map((row) => (
            <article
              key={row.guild_id}
              className="rounded-xl border border-white/10 p-4"
            >
              <h4 className="break-words font-medium">
                {guildNames[row.guild_id] || row.guild_id}
              </h4>
              <p className="mt-1 break-all font-mono text-xs text-neutral-500">
                {row.guild_id}
              </p>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-neutral-500">
                    {t(
                      "Letzte erfolgreiche Verifizierung",
                      "Latest successful verification",
                    )}
                  </dt>
                  <dd>
                    {date(row.latest_success_at)} · {methodLabel(row.method)}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500">
                    {t("Aktueller Rollenstatus", "Current role status")}
                  </dt>
                  <dd>
                    {row.current_status === "verified"
                      ? t(
                          "Verifiziert laut Cache",
                          "Verified according to cache",
                        )
                      : row.current_status === "not_verified"
                        ? t(
                            "Verifizierungsrollen unvollständig laut Cache",
                            "Verification roles incomplete according to cache",
                          )
                        : t(
                            "Unbekannt – nur historische Daten",
                            "Unknown — historical data only",
                          )}
                  </dd>
                </div>
                <div>
                  <dt className="text-neutral-500">
                    {t(
                      "Erfolgreiche Verifizierungen insgesamt",
                      "Total successful verifications",
                    )}
                  </dt>
                  <dd>{row.verification_count}</dd>
                </div>
                <div>
                  <dt className="text-neutral-500">
                    {t("Letzte automatische Prüfung", "Last automatic check")}
                  </dt>
                  <dd>
                    {date(row.last_checked_at)}
                    {row.requires_verify &&
                      ` · ${t("Erneute Verifizierung erforderlich", "Reverification required")}`}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 break-words text-xs text-neutral-500">
                verification.db / verification_logs ·
                verification_membership_watch ·{" "}
                {t("Rollenbeobachtung:", "Role observation:")}{" "}
                {date(row.observed_at)}
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className={card}>
        <h3 className="font-semibold">
          {t("Ereignisse mit Uhrzeit", "Timestamped events")}
        </h3>
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="min-w-0 text-xs text-neutral-400">
            {t("Ereignis", "Event")}
            <WebsiteSelect
              aria-label={t("Ereignistyp", "Event type")}
              className="mt-1 block max-w-full rounded-lg border border-white/15 bg-neutral-950 p-2 text-sm"
              value={kind}
              onChange={(e) => {
                setKind(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">{t("Alle Ereignisse", "All events")}</option>
              {Object.entries(labels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </WebsiteSelect>
          </label>
          <label className="min-w-0 text-xs text-neutral-400">
            {t("Server", "Server")}
            <WebsiteSelect
              aria-label={t("Serverfilter", "Server filter")}
              className="mt-1 block max-w-full rounded-lg border border-white/15 bg-neutral-950 p-2 text-sm"
              value={guild}
              onChange={(e) => {
                setGuild(e.target.value);
                setPage(0);
              }}
            >
              <option value="all">{t("Alle Server", "All servers")}</option>
              {guildIds.map((id) => (
                <option key={id} value={id}>
                  {guildNames[id] || id}
                </option>
              ))}
            </WebsiteSelect>
          </label>
        </div>
        <p className="mt-3 text-xs text-neutral-500">
          {events.length}{" "}
          {t(
            "aufbewahrte Einträge im Filter",
            "retained entries match the filter",
          )}{" "}
          · {t("Zeitzone:", "Time zone:")}{" "}
          {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </p>
        <ol className="mt-4 space-y-3">
          {events.slice(current * 20, current * 20 + 20).map((row) => (
            <li
              key={row.id}
              className="min-w-0 rounded-xl border border-white/10 p-4"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">
                  {labels[row.kind] || row.kind}
                </strong>
                <time
                  className="text-xs text-neutral-400"
                  dateTime={
                    row.at ? new Date(row.at * 1000).toISOString() : undefined
                  }
                >
                  {date(row.at)}
                </time>
              </div>
              <p className="mt-2 break-words text-sm text-neutral-300">
                {row.guild_id
                  ? `${guildNames[row.guild_id] || row.guild_id} · `
                  : ""}
                {methodLabel(row.method)}
                {row.outcome ? ` · ${statusLabel(row.outcome)}` : ""}
              </p>
              {row.guild_id && (
                <p className="mt-1 break-all font-mono text-xs text-neutral-500">
                  {row.guild_id}
                </p>
              )}
              {row.entry_path && (
                <p className="mt-2 break-all text-xs">
                  {t("Anmeldeziel:", "Sign-in destination:")} {row.entry_path}
                </p>
              )}
              {row.reason && (
                <p className="mt-2 text-xs">
                  {t("Grund:", "Reason:")}{" "}
                  {(
                    {
                      server_blacklist: t(
                        "Server-Blacklist",
                        "Guild blacklist",
                      ),
                      account_too_young: t(
                        "Konto zu jung",
                        "Account too young",
                      ),
                      not_a_member: t(
                        "Kein Servermitglied",
                        "Not a guild member",
                      ),
                      not_configured: t("Nicht eingerichtet", "Not configured"),
                      security_changed: t(
                        "Prüfregeln geändert",
                        "Security rules changed",
                      ),
                      security_unavailable: t(
                        "Prüfdienst nicht verfügbar",
                        "Security checks unavailable",
                      ),
                      role_error: t(
                        "Rollenänderung fehlgeschlagen",
                        "Role change failed",
                      ),
                      oauth_revoked: t(
                        "OAuth-Freigabe widerrufen",
                        "OAuth authorization revoked",
                      ),
                      math_failed: t(
                        "Rechenaufgabe falsch",
                        "Math check failed",
                      ),
                      captcha_failed: t("CAPTCHA falsch", "CAPTCHA failed"),
                      browser_failed: t(
                        "Browserprüfung fehlgeschlagen",
                        "Browser check failed",
                      ),
                      vpn_detected: t(
                        "VPN-Prüfung abgelehnt",
                        "VPN check denied",
                      ),
                      security_rate_limited: t(
                        "Zu viele Prüfversuche",
                        "Too many verification attempts",
                      ),
                      role_missing: t(
                        "Verifizierungsrolle fehlt",
                        "Verification role missing",
                      ),
                      grant_revoked: t(
                        "Freigabe widerrufen",
                        "Authorization revoked",
                      ),
                      missing_scope: t(
                        "Berechtigung fehlt",
                        "Required permission missing",
                      ),
                      unknown: t(
                        "Grund nicht aufgezeichnet",
                        "Reason not recorded",
                      ),
                    } as Record<string, string>
                  )[row.reason] || row.reason}
                </p>
              )}
              {row.device && (
                <p className="mt-2 text-xs">
                  {de
                    ? row.device
                    : row.device
                        .replace(" auf ", " on ")
                        .replace("Unbekanntes Gerät", "unknown device")}
                </p>
              )}
              {row.device_class && (
                <p className="mt-2 text-xs">
                  {t("Geräteklasse:", "Device class:")}{" "}
                  {row.device_class === "mobile"
                    ? t("Mobil", "Mobile")
                    : row.device_class === "desktop"
                      ? "Desktop"
                      : t("Unbekannt", "Unknown")}
                  {row.unusual &&
                    ` · ${t("Abweichende Geräteklasse", "Changed device class")}`}
                </p>
              )}
              {row.scopes?.length ? (
                <p className="mt-2 break-words text-xs">
                  OAuth: {row.scopes.join(", ")}
                </p>
              ) : null}
              {row.actor_id && (
                <p className="mt-2 break-all text-xs">
                  {t("Ausgeführt von:", "Performed by:")} {row.actor_id}
                </p>
              )}
              <p className="mt-3 break-words text-xs text-neutral-500">
                {sourceLabel(row.source)} · {row.table} · {row.id}
              </p>
            </li>
          ))}
        </ol>
        {!events.length && (
          <p className="mt-4 text-sm text-neutral-400">
            {t(
              "Keine passenden gespeicherten Ereignisse.",
              "No matching recorded events.",
            )}
          </p>
        )}
        <nav
          aria-label={t("Verlaufsseiten", "History pages")}
          className="mt-4 flex items-center gap-4 text-sm"
        >
          <button
            disabled={current === 0}
            onClick={() => setPage(current - 1)}
            className="rounded-lg border border-white/15 p-2 disabled:opacity-30"
          >
            {t("Zurück", "Previous")}
          </button>
          <span>
            {current + 1} / {pages}
          </span>
          <button
            disabled={current + 1 >= pages}
            onClick={() => setPage(current + 1)}
            className="rounded-lg border border-white/15 p-2 disabled:opacity-30"
          >
            {t("Weiter", "Next")}
          </button>
        </nav>
      </section>
      <section className={card}>
        <h3 className="font-semibold">
          {t("Speicherquellen & Grenzen", "Storage sources & limits")}
        </h3>
        <ul className="mt-4 space-y-3 text-sm">
          {activity.sources.map((row) => (
            <li key={row.id} className="break-words">
              <span className="font-mono text-xs">{row.table}</span>
              <p className="mt-1 text-neutral-400">
                {row.status === "available"
                  ? t("Verfügbar", "Available")
                  : row.status === "not_recorded"
                    ? t("Bisher nicht aufgezeichnet", "Not previously recorded")
                    : t(
                        "Vorübergehend nicht lesbar",
                        "Temporarily unreadable",
                      )}{" "}
                · {row.retained_count}{" "}
                {t("gespeicherte Datensätze", "stored records")}
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-6 text-neutral-400">
          {t(
            `Neue Zusatzereignisse: höchstens ${activity.activity_limit} pro Konto für ${activity.retention_days} Tage. Einzelanmeldungen: bis zu ${activity.per_source_limit} aus der vorhandenen 90-Tage-Historie. Erfolgsverlauf: die letzten ${activity.per_source_limit} vorhandenen Verifizierungsprotokolle; Serverzähler können ältere Erfolge enthalten. Du siehst keine vollständige Surfchronik und keine Liste aktiver Sitzungen.`,
            `New additional events: up to ${activity.activity_limit} per account for ${activity.retention_days} days. Individual sign-ins: up to ${activity.per_source_limit} from the existing 90-day history. Success history: the latest ${activity.per_source_limit} existing verification records; server totals can include older successes. This is not a complete browsing history or a list of active sessions.`,
          )}
        </p>
      </section>
    </div>
  );
}
