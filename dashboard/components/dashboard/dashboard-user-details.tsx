"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { WebsiteSelect } from "@/components/ui/website-select";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Check,
  Clock3,
  Copy,
  Download,
  ExternalLink,
  Fingerprint,
  Globe2,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  Users,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import {
  type DashboardUserDetail,
  discordImage,
  userDisplayName,
} from "@/lib/dashboard-users";
import {
  UserManagementDialog,
  type UserAction,
  useUserTimeZone,
} from "./dashboard-user-controls";
import styles from "./dashboard-users.module.css";

type Event = {
  key: string;
  type: "login" | "role" | "security";
  at: number;
  title: string;
  detail: string;
  actor?: string;
  path?: string;
  changed?: boolean;
  revoked?: boolean;
  recordedAt?: number;
};
export function DashboardUserDetails({
  userId,
  currentUserId,
  canManage = false,
  actorOwner = false,
  actorRank = 0,
}: {
  userId: string;
  currentUserId?: string;
  canManage?: boolean;
  actorOwner?: boolean;
  actorRank?: number;
}) {
  const locale = useWebsiteLocale();
  const zone = useUserTimeZone();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [data, setData] = useState<DashboardUserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("overview");
  const [action, setAction] = useState<UserAction | null>(null);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");
  const [period, setPeriod] = useState("all");
  const [page, setPage] = useState(0);
  const [rawTimes, setRawTimes] = useState(false);
  const [common, setCommon] = useState<
    | {
        guild_id: string;
        guild_name: string;
        member_count: number;
        joined_at: number;
        top_role: string;
      }[]
    | null
  >(null);
  const [commonBusy, setCommonBusy] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const commonRequest = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    try {
      const result = await api.getDashboardUser(userId, request.signal);
      if (!request.signal.aborted) setData(result);
    } catch (caught) {
      if (!request.signal.aborted) {
        setData(null);
        setError(
          caught instanceof Error
            ? caught.message
            : "Nutzerdaten konnten nicht geladen werden.",
        );
      }
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, [userId]);
  useEffect(() => {
    void load();
    return () => {
      controller.current?.abort();
      commonRequest.current?.abort();
    };
  }, [load]);
  useEffect(() => {
    setPage(0);
  }, [query, kind, period]);
  const date = (seconds: number) =>
    seconds
      ? new Date(seconds * 1000).toLocaleString(locale, {
          timeZone: zone,
          dateStyle: "medium",
          timeStyle: "medium",
        })
      : "—";
  const field = (label: string, value: React.ReactNode) => (
    <div key={label}>
      <dt>{label}</dt>
      <dd>{value ?? "—"}</dd>
    </div>
  );
  const isSelf = currentUserId === userId;
  const mayAct =
    canManage &&
    !!data &&
    (actorOwner || isSelf || (!data.is_owner && data.highest_rank < actorRank));
  const mayBan = mayAct && !isSelf && !data?.is_owner;
  const cutoff = Math.max(
    data?.revoked_before_ms || 0,
    data?.global_revoked_before_ms || 0,
  );
  const events = useMemo<Event[]>(() => {
    if (!data) return [];
    const list: Event[] = data.sessions.map((item) => {
      const issued = item.session_issued_at_ms || 0;
      return {
        key: `login-${item.id}`,
        type: "login",
        at: issued ? issued / 1000 : item.created_at,
        recordedAt: item.created_at,
        title: item.device || t("Unbekanntes Gerät", "Unknown device"),
        detail: t("Discord-Anmeldung", "Discord sign-in"),
        path: item.entry_path || "",
        changed: !!item.unusual,
        revoked: !!issued && issued <= cutoff,
      };
    });
    data.roles.forEach((role, index) => {
      if (role.granted_at)
        list.push({
          key: `role-${role.key}-${index}`,
          type: "role",
          at: role.granted_at,
          title: role.label,
          detail: t("Dashboard-Rolle vergeben", "Dashboard role granted"),
          actor: role.granted_by,
        });
    });
    if (data.ban?.banned_at)
      list.push({
        key: "ban",
        type: "security",
        at: data.ban.banned_at,
        title: t("Dashboard-Zugang gesperrt", "Dashboard access blocked"),
        detail:
          data.ban.reason || t("Kein Grund hinterlegt", "No reason recorded"),
        actor: data.ban.banned_by,
      });
    if (data.revoked_before_ms)
      list.push({
        key: "revoked",
        type: "security",
        at: data.revoked_before_ms / 1000,
        title: t("Alle Sitzungen widerrufen", "All sessions revoked"),
        detail: t("Widerruf für dieses Konto", "Revocation for this account"),
      });
    if (
      data.global_revoked_before_ms &&
      data.login?.first_seen &&
      data.login.first_seen <= data.global_revoked_before_ms / 1000
    )
      list.push({
        key: "global-revoked",
        type: "security",
        at: data.global_revoked_before_ms / 1000,
        title: t("Dashboard-weiter Widerruf", "Dashboard-wide revocation"),
        detail: t(
          "Alle damaligen Dashboard-Sitzungen betroffen",
          "All dashboard sessions at that time affected",
        ),
      });
    return list.sort((a, b) => b.at - a.at);
    // Localized labels follow the active website locale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, cutoff, locale]);
  const filtered = events.filter(
    (event) =>
      (kind === "all" || event.type === kind) &&
      (period === "all" ||
        event.at >= Date.now() / 1000 - Number(period) * 86400) &&
      `${event.title} ${event.detail} ${event.path || ""} ${event.actor || ""}`
        .toLocaleLowerCase()
        .includes(query.trim().toLocaleLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(page, pages - 1);
  const tabs = [
    { id: "overview", label: t("Überblick", "Overview"), icon: Fingerprint },
    { id: "history", label: t("Zeitverlauf", "Timeline"), icon: Clock3 },
    {
      id: "roles",
      label: t("Rollen & Rechte", "Roles & permissions"),
      icon: ShieldCheck,
    },
    { id: "servers", label: t("Serverzugriff", "Guild access"), icon: Server },
  ];
  async function copyId() {
    try {
      await navigator.clipboard.writeText(userId);
      toast.success(t("Discord-ID kopiert.", "Discord ID copied."));
    } catch {
      toast.error(
        t("Bitte kopiere die ID manuell.", "Please copy the ID manually."),
      );
    }
  }
  function exportHistory() {
    const cell = (value: string) => {
      const safe = /^[=+@\-\t\r\n]/.test(value) ? `'${value}` : value;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = [
      [
        "Discord ID",
        "UTC time",
        "Unix timestamp",
        "Event",
        "Description",
        "Device / role",
        "Entry path",
        "Actor ID",
      ],
      ...filtered.map((event) => [
        userId,
        new Date(event.at * 1000).toISOString(),
        String(event.at),
        event.type,
        event.detail,
        event.title,
        event.path || "",
        event.actor || "",
      ]),
    ];
    const blob = new Blob(
      ["\ufeff" + rows.map((row) => row.map(cell).join(";")).join("\r\n")],
      { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dashboard-${userId}-timeline.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function loadCommon() {
    commonRequest.current?.abort();
    const request = new AbortController();
    commonRequest.current = request;
    setCommonBusy(true);
    try {
      const result = await api.lookupUser(userId, request.signal);
      if (!request.signal.aborted) setCommon(result.guilds || []);
    } catch (caught) {
      if (!request.signal.aborted)
        toast.error(
          caught instanceof Error
            ? caught.message
            : "Server konnten nicht geladen werden.",
        );
    } finally {
      if (!request.signal.aborted) setCommonBusy(false);
    }
  }
  if (!data)
    return (
      <div className={styles.root}>
        <Link className={styles.back} href="/dashboard/admin#dashusers">
          <ArrowLeft size={16} />
          {t("Zur Nutzerliste", "Back to users")}
        </Link>
        {loading ? (
          <div className={styles.empty} role="status">
            <Loader2 size={25} className="animate-spin" />
            <p>{t("Nutzerprofil wird geladen …", "Loading user profile …")}</p>
          </div>
        ) : (
          <div className={styles.error} role="alert">
            {error}
            <button onClick={() => void load()}>
              {t("Erneut versuchen", "Try again")}
            </button>
          </div>
        )}
      </div>
    );
  const name = userDisplayName(data);
  return (
    <div className={styles.root} data-no-translate>
      <Link className={styles.back} href="/dashboard/admin#dashusers">
        <ArrowLeft size={16} />
        {t("Zur Nutzerliste", "Back to users")}
      </Link>
      <header className={styles.profileHeading}>
        <div className={styles.profileIdentity}>
          {discordImage(data.avatar) ? (
            <Image
              src={data.avatar}
              alt=""
              width={80}
              height={80}
              unoptimized
            />
          ) : (
            <span>
              <Users size={30} />
            </span>
          )}
          <div>
            <span className={styles.eyebrow}>
              {t("DASHBOARD-NUTZERPROFIL", "DASHBOARD USER PROFILE")}
            </span>
            <h1>{name}</h1>
            <div className={styles.profileId}>
              <code>{userId}</code>
              <button
                onClick={copyId}
                aria-label={t("Discord-ID kopieren", "Copy Discord ID")}
              >
                <Copy size={14} />
              </button>
              {isSelf && (
                <span className={styles.badge}>
                  {t("Dein Konto", "Your account")}
                </span>
              )}
              {data.is_owner && <span className={styles.badge}>Owner</span>}
              {data.banned && (
                <span className={styles.badgeDanger}>
                  {t("Gesperrt", "Banned")}
                </span>
              )}
            </div>
          </div>
        </div>
        <button
          className={styles.secondary}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          {t("Aktualisieren", "Refresh")}
        </button>
      </header>
      <div className={styles.actions}>
        <a
          className={styles.secondary}
          href={`https://discord.com/users/${userId}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Discord
          <ExternalLink size={14} />
        </a>
        {mayAct && (
          <button
            className={styles.secondary}
            onClick={() => setAction("revoke")}
          >
            <LogOut size={15} />
            {t("Alle Geräte abmelden", "Sign out all devices")}
          </button>
        )}
        {mayAct && data.banned && (
          <button
            className={styles.secondary}
            onClick={() => setAction("unban")}
          >
            <Check size={15} />
            {t("Entsperren", "Unban")}
          </button>
        )}
        {mayBan && !data.banned && (
          <button className={styles.secondary} onClick={() => setAction("ban")}>
            <Ban size={15} />
            {t("Zugang sperren", "Block access")}
          </button>
        )}
        {mayAct && (data.login || data.sessions.length > 0) && (
          <button
            className={styles.iconButton}
            onClick={() => setAction("forget")}
            title={t("Anmeldeverlauf löschen", "Delete sign-in history")}
            aria-label={t("Anmeldeverlauf löschen", "Delete sign-in history")}
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
      <div className={styles.metrics}>
        {[
          [
            t("Anmeldungen insgesamt", "Total sign-ins"),
            data.login?.login_count,
          ],
          [t("Gespeicherte Logins", "Stored logins"), data.sessions.length],
          [t("Dashboard-Rollen", "Dashboard roles"), data.roles.length],
          [
            t("Erreichbare Server", "Reachable guilds"),
            data.reachable_guilds.length,
          ],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <span>{label}</span>
            <strong>
              {typeof value === "number" ? value.toLocaleString(locale) : "—"}
            </strong>
          </div>
        ))}
      </div>
      <nav
        className={styles.tabs}
        aria-label={t("Nutzerinformationen", "User information")}
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            onClick={() => {
              setTab(item.id);
              setQuery("");
              setPage(0);
            }}
            aria-current={tab === item.id ? "page" : undefined}
          >
            <item.icon size={16} />
            {item.label}
          </button>
        ))}
      </nav>
      {tab === "overview" && (
        <div className={styles.twoColumns}>
          <section className={styles.card}>
            <header>
              <h2>{t("Konto & Anmeldung", "Account & sign-in")}</h2>
              <Fingerprint size={19} />
            </header>
            <dl className={styles.fields}>
              {field(t("Discord-ID", "Discord ID"), userId)}
              {field(t("Benutzername", "Username"), data.username)}
              {field(t("Anzeigename", "Display name"), data.display_name)}
              {field(
                t("Erste erfasste Anmeldung", "First recorded sign-in"),
                date(data.login?.first_seen || 0),
              )}
              {field(
                t("Letzte erfasste Anmeldung", "Latest recorded sign-in"),
                date(data.login?.last_seen || 0),
              )}
              {field(
                t("Letztes Anmeldeziel", "Latest sign-in destination"),
                data.login?.last_path || "—",
              )}
              {field(t("Berechtigungen", "Permissions"), data.permission_count)}
              {field(t("Teamrang", "Team rank"), data.highest_rank)}
            </dl>
            {!data.login && (
              <p className={styles.note}>
                {t(
                  "Für dieses Konto ist kein Anmeldezähler vorhanden. Rollen und Discord-Rechte sind davon unabhängig.",
                  "There is no sign-in counter for this account. Roles and Discord permissions are independent.",
                )}
              </p>
            )}
          </section>
          <section className={styles.card}>
            <header>
              <h2>{t("Sicherheit & Zugang", "Security & access")}</h2>
              <ShieldCheck size={19} />
            </header>
            <dl className={styles.fields}>
              {field(
                t("Dashboard-Status", "Dashboard status"),
                data.banned
                  ? t("Gesperrt", "Banned")
                  : t("Nicht gesperrt", "Not banned"),
              )}
              {field(
                t("Owner-Zugang", "Owner access"),
                data.is_owner ? t("Ja", "Yes") : t("Nein", "No"),
              )}
              {field(
                t("Letzter Kontowiderruf", "Latest account revocation"),
                date(data.revoked_before_ms / 1000),
              )}
              {field(
                t("Letzter globaler Widerruf", "Latest global revocation"),
                date(data.global_revoked_before_ms / 1000),
              )}
              {field(
                t("Erfasste Gerätearten", "Recorded device labels"),
                new Set(data.sessions.map((item) => item.device)).size,
              )}
              {field(
                t("Daten abgerufen", "Data retrieved"),
                date(data.retrieved_at),
              )}
            </dl>
            {data.ban && (
              <div className={styles.banNotice}>
                <strong>{t("Dashboard-Sperre", "Dashboard ban")}</strong>
                <p>
                  {data.ban.reason ||
                    t("Kein Grund hinterlegt", "No reason recorded")}
                </p>
                <dl className={styles.fields}>
                  {field(t("Beginn", "Started"), date(data.ban.banned_at))}
                  {field(
                    t("Ende", "Ends"),
                    data.ban.expires_at
                      ? date(data.ban.expires_at)
                      : t("Dauerhaft", "Permanent"),
                  )}
                  {field(t("Vergeben von", "Granted by"), data.ban.banned_by)}
                </dl>
              </div>
            )}
            <p className={styles.note}>
              {t(
                "Die Gerätehistorie zeigt vergangene Anmeldungen. Sie ist keine Liste aktuell geöffneter Sitzungen.",
                "Device history shows past sign-ins. It is not a list of currently open sessions.",
              )}
            </p>
          </section>
          <section className={`${styles.card} ${styles.fullWidth}`}>
            <header>
              <div>
                <h2>{t("Letzte Anmeldungen", "Recent sign-ins")}</h2>
                <p className={styles.note}>
                  {t(
                    "Gerät, Ziel und genauer Zeitpunkt auf einen Blick.",
                    "Device, destination and exact time at a glance.",
                  )}
                </p>
              </div>
              <button
                className={styles.textButton}
                onClick={() => setTab("history")}
              >
                {t(
                  "Gesamten gespeicherten Verlauf öffnen",
                  "Open full stored history",
                )}
                <ArrowRight size={15} />
              </button>
            </header>
            <div className={styles.recentLogins}>
              {data.sessions.slice(0, 3).map((item) => (
                <div key={item.id}>
                  <Clock3 size={17} />
                  <section>
                    <strong>{item.device}</strong>
                    <span>
                      {item.entry_path ||
                        t(
                          "Anmeldeziel nicht erfasst",
                          "Sign-in destination not recorded",
                        )}
                    </span>
                  </section>
                  <time>
                    {date(
                      item.session_issued_at_ms
                        ? item.session_issued_at_ms / 1000
                        : item.created_at,
                    )}
                  </time>
                </div>
              ))}
            </div>
            {!data.sessions.length && (
              <p className={styles.note}>
                {t(
                  "Noch keine Gerätehistorie gespeichert.",
                  "No device history stored yet.",
                )}
              </p>
            )}
          </section>
        </div>
      )}
      {tab === "history" && (
        <section className={styles.card}>
          <header>
            <div>
              <h2>{t("Anmeldungen & Zeitverlauf", "Sign-ins & timeline")}</h2>
              <p className={styles.note}>
                {data.session_history_days} {t("Tage · bis zu", "days · up to")}{" "}
                {data.session_history_limit}{" "}
                {t(
                  "Anmeldungen pro Konto. Ältere bereits entfernte Ereignisse sind nicht rekonstruierbar.",
                  "sign-ins per account. Older entries already removed cannot be reconstructed.",
                )}
              </p>
            </div>
            <button
              className={styles.secondary}
              onClick={exportHistory}
              disabled={!filtered.length}
            >
              <Download size={15} />
              CSV
            </button>
          </header>
          <div className={styles.historyFilters}>
            <div className={styles.searchField}>
              <Search size={16} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("Verlauf filtern", "Filter timeline")}
                placeholder={t(
                  "Gerät, Ziel oder Ereignis …",
                  "Device, destination or event …",
                )}
              />
            </div>
            <WebsiteSelect
              aria-label={t("Ereignistyp", "Event type")}
              value={kind}
              onChange={(event) => setKind(event.target.value)}
            >
              {[
                ["all", t("Alle Ereignisse", "All events")],
                ["login", t("Anmeldungen", "Sign-ins")],
                ["role", t("Rollenvergabe", "Role grants")],
                ["security", t("Sicherheit", "Security")],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </WebsiteSelect>
            <WebsiteSelect
              aria-label={t("Zeitraum", "Time range")}
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              {[
                ["all", t("Gesamter Verlauf", "Full history")],
                ["1", t("Letzte 24 Stunden", "Last 24 hours")],
                ["7", t("Letzte 7 Tage", "Last 7 days")],
                ["30", t("Letzte 30 Tage", "Last 30 days")],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </WebsiteSelect>
          </div>
          <div className={styles.timelineTools}>
            <span>
              {filtered.length} {t("Ereignisse", "events")} · {zone}
            </span>
            <label className={styles.checkbox}>
              <DashboardToggle
                checked={rawTimes}
                onChange={(event) => setRawTimes(event.target.checked)}
              />
              <span>
                {t("UTC-Zeitstempel anzeigen", "Show UTC timestamps")}
              </span>
            </label>
          </div>
          <div className={styles.timeline}>
            {filtered
              .slice(currentPage * 20, (currentPage + 1) * 20)
              .map((event) => (
                <article key={event.key}>
                  <span className={styles.timelineIcon}>
                    {event.type === "login" ? (
                      <LogOut size={17} />
                    ) : (
                      <ShieldCheck size={17} />
                    )}
                  </span>
                  <div>
                    <header>
                      <strong>{event.title}</strong>
                      <time dateTime={new Date(event.at * 1000).toISOString()}>
                        {date(event.at)}
                      </time>
                    </header>
                    <p>{event.detail}</p>
                    {event.type === "login" && (
                      <span className={styles.eventPath}>
                        {event.path ||
                          t(
                            "Anmeldeziel nicht erfasst",
                            "Sign-in destination not recorded",
                          )}
                      </span>
                    )}
                    <div className={styles.eventBadges}>
                      {event.changed && (
                        <span className={styles.badge}>
                          {t("Andere Geräteklasse", "Different device class")}
                        </span>
                      )}
                      {event.revoked && (
                        <span className={styles.badge}>
                          {t(
                            "Vor einem Sitzungswiderruf ausgestellt",
                            "Issued before a session revocation",
                          )}
                        </span>
                      )}
                      {event.actor && (
                        <code>
                          {t("Von", "By")}: {event.actor}
                        </code>
                      )}
                    </div>
                    {rawTimes && (
                      <div className={styles.rawTimestamp}>
                        <code>{new Date(event.at * 1000).toISOString()}</code>
                        <span>
                          Unix: {event.at}
                          {event.recordedAt &&
                            ` · ${t("Erfasst", "Recorded")}: ${event.recordedAt}`}
                        </span>
                      </div>
                    )}
                  </div>
                </article>
              ))}
          </div>
          {!filtered.length && (
            <div className={styles.empty}>
              <Clock3 size={24} />
              <p>
                {t(
                  "Keine passenden gespeicherten Ereignisse.",
                  "No matching stored events.",
                )}
              </p>
            </div>
          )}
          <footer className={styles.pagination}>
            <span>
              {t("Seite", "Page")} {currentPage + 1} / {pages}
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
          </footer>
          <p className={styles.note}>
            {t(
              "Zeitpunkte stammen aus den gespeicherten Anmeldungen, bestehenden Rollenzuweisungen und dem letzten bekannten Sperr- bzw. Widerrufsstand. Es wird keine vollständige Historie früherer Moderationsänderungen behauptet. Geräteangaben werden aus der Browsermeldung abgeleitet; Standort und IP-Adresse werden hier nicht erfasst.",
              "Times come from stored sign-ins, existing role assignments and the latest known ban or revocation state. This does not claim a complete history of previous moderation changes. Device labels are derived from the browser report; location and IP addresses are not collected here.",
            )}
          </p>
        </section>
      )}
      {tab === "roles" && (
        <div className={styles.twoColumns}>
          <section className={styles.card}>
            <header>
              <h2>{t("Dashboard-Rollen", "Dashboard roles")}</h2>
              <span className={styles.badge}>{data.roles.length}</span>
            </header>
            <div className={styles.assignmentList}>
              {data.roles.map((role, index) => (
                <article key={`${role.key}-${index}`}>
                  <h3>
                    {role.label}
                    <span className={styles.badge}>
                      {t("Rang", "Rank")} {role.rank}
                    </span>
                  </h3>
                  <dl className={styles.fields}>
                    {field(t("Rollen-Schlüssel", "Role key"), role.key)}
                    {field(
                      t("Vergeben am", "Granted at"),
                      date(role.granted_at),
                    )}
                    {field(t("Vergeben von", "Granted by"), role.granted_by)}
                    {field(
                      t("Serverbindung", "Guild scope"),
                      role.guild_ids.length
                        ? role.guild_ids.join(", ")
                        : t("Keine Serverbeschränkung", "No guild restriction"),
                    )}
                    {field(t("Notiz", "Note"), role.note || "—")}
                  </dl>
                </article>
              ))}
            </div>
            {!data.roles.length && (
              <p className={styles.note}>
                {t(
                  "Keine Dashboard-Rollen zugewiesen.",
                  "No dashboard roles assigned.",
                )}
              </p>
            )}
            <Link className={styles.secondary} href="/dashboard/admin#team">
              {t("Teamverwaltung öffnen", "Open team management")}
              <ArrowRight size={14} />
            </Link>
          </section>
          <section className={styles.card}>
            <header>
              <h2>{t("Wirksame Berechtigungen", "Effective permissions")}</h2>
              <span className={styles.badge}>{data.permission_count}</span>
            </header>
            <div className={styles.permissionList}>
              {data.permissions.map((permission) => (
                <code key={permission}>{permission}</code>
              ))}
            </div>
            {!data.permissions.length && (
              <p className={styles.note}>
                {t(
                  "Keine Berechtigungen aus Dashboard-Rollen. Eigene Discord-Serverrechte können trotzdem Zugriff auf die jeweiligen Server erlauben.",
                  "No permissions from dashboard roles. Discord guild permissions may still allow access to the relevant guilds.",
                )}
              </p>
            )}
          </section>
        </div>
      )}
      {tab === "servers" && (
        <section className={styles.card}>
          <header>
            <div>
              <h2>
                {t(
                  "Grundsätzlich erreichbare Server",
                  "Potentially reachable guilds",
                )}
              </h2>
              <p className={styles.note}>
                {t(
                  "Aus Dashboard-Rollen und Discord-Serverrechten. Eine aktive Dashboard-Sperre verhindert den Zugang weiterhin.",
                  "Based on dashboard roles and Discord guild permissions. An active dashboard ban still prevents access.",
                )}
              </p>
            </div>
            <span className={styles.badge}>{data.reachable_guilds.length}</span>
          </header>
          <div className={styles.searchField}>
            <Search size={16} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label={t("Server filtern", "Filter guilds")}
              placeholder={t("Name oder Server-ID …", "Name or guild ID …")}
            />
          </div>
          <div className={styles.guildList}>
            {data.reachable_guilds
              .filter((guild) =>
                `${guild.guild_name} ${guild.guild_id}`
                  .toLocaleLowerCase()
                  .includes(query.toLocaleLowerCase()),
              )
              .map((guild) => (
                <div key={guild.guild_id}>
                  <span>
                    <Server size={18} />
                  </span>
                  <section>
                    <strong>{guild.guild_name}</strong>
                    <code>{guild.guild_id}</code>
                  </section>
                  <span className={styles.badge}>
                    {guild.via === "guild owner"
                      ? t("Server-Inhaber", "Guild owner")
                      : guild.via === "Discord admin"
                        ? t("Discord-Rechte", "Discord permissions")
                        : t("Dashboard-Rolle", "Dashboard role")}
                  </span>
                </div>
              ))}
          </div>
          {!data.reachable_guilds.length && (
            <p className={styles.note}>
              {t(
                "Keine erreichbaren Server im aktuellen Cache bekannt.",
                "No reachable guilds are known in the current cache.",
              )}
            </p>
          )}
          <div className={styles.commonGuilds}>
            <header>
              <div>
                <h3>
                  {t(
                    "Weitere gemeinsame Bot-Server",
                    "Other shared bot guilds",
                  )}
                </h3>
                <p className={styles.note}>
                  {t(
                    "Mitgliedschaft und Verwaltungszugriff sind unterschiedliche Angaben. Diese Liste wird aus dem Bot-Cache nachgeladen und kann unvollständig sein.",
                    "Membership and administrative access are different. This list is loaded from the bot cache and may be incomplete.",
                  )}
                </p>
              </div>
              <button
                className={styles.secondary}
                disabled={commonBusy}
                onClick={loadCommon}
              >
                {commonBusy ? (
                  <Loader2 size={15} className="animate-spin" />
                ) : (
                  <Globe2 size={15} />
                )}
                {t("Mitgliedschaften laden", "Load memberships")}
              </button>
            </header>
            {common && (
              <div className={styles.guildList}>
                {common.map((guild) => (
                  <div key={guild.guild_id}>
                    <span>
                      <Server size={18} />
                    </span>
                    <section>
                      <strong>{guild.guild_name}</strong>
                      <code>{guild.guild_id}</code>
                    </section>
                    <section>
                      <span>
                        {guild.member_count.toLocaleString(locale)}{" "}
                        {t("Mitglieder", "members")}
                      </span>
                      <small>
                        {t("Beigetreten", "Joined")}: {date(guild.joined_at)}
                      </small>
                      <small>{guild.top_role}</small>
                    </section>
                  </div>
                ))}
                {!common.length && (
                  <p className={styles.note}>
                    {t(
                      "Keine weiteren Mitgliedschaften im Cache gefunden.",
                      "No additional memberships found in the cache.",
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        </section>
      )}
      {action && (
        <UserManagementDialog
          action={action}
          userId={userId}
          name={name}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null);
            setCommon(null);
            void load();
          }}
        />
      )}
    </div>
  );
}
