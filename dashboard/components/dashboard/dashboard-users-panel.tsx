"use client";
import { DashboardToggle } from "@/components/ui/dashboard-toggle";


import { WebsiteSelect } from "@/components/ui/website-select";
import { DashboardHeadingContent, DashboardPrimaryAction } from "@/components/dashboard/dashboard-page-header";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  ChevronLeft,
  ChevronRight,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import {
  type DashboardUser,
  discordImage,
  userDisplayName,
  validDashboardUserId,
} from "@/lib/dashboard-users";
import { PopoverLayer } from "@/components/ui/popover-layer";
import { DashboardAiAccessAdmin } from "./dashboard-ai-access-admin";
import { DashboardUserDetails } from "./dashboard-user-details";
import { useUserTimeZone } from "./dashboard-user-controls";
import styles from "./dashboard-users.module.css";

type Props = {
  currentUserId?: string;
  canManageAi?: boolean;
  userId?: string;
  canManage?: boolean;
  actorOwner?: boolean;
  actorRank?: number;
};
const STATUSES = ["all", "login", "banned", "owner", "team_role", "never"];
const SORTS = ["recent", "first", "logins", "name", "rank"];
export function DashboardUsersPanel(props: Props) {
  return props.userId ? (
    <DashboardUserDetails key={props.userId} {...props} userId={props.userId} />
  ) : (
    <DashboardUserDirectory {...props} />
  );
}

function DashboardUserDirectory({ currentUserId, canManageAi = false }: Props) {
  const locale = useWebsiteLocale();
  const zone = useUserTimeZone();
  const t = (de: string, en: string) => (locale === "en-GB" ? en : de);
  const [users, setUsers] = useState<DashboardUser[]>([]);
  const [summary, setSummary] = useState<{
    authorised_count: number;
    banned_count: number;
    owner_count: number;
    role_count: number;
  } | null>(null);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [sort, setSort] = useState("recent");
  const [period, setPeriod] = useState("all");
  const [includeDiscord, setIncludeDiscord] = useState(false);
  const [page, setPage] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [showAi, setShowAi] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const filterAnchor = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setQuery((params.get("duQuery") || "").slice(0, 200));
    const value = params.get("duStatus") || "all";
    if (STATUSES.includes(value)) setStatus(value);
    const ordering = params.get("duSort") || "recent";
    if (SORTS.includes(ordering)) setSort(ordering);
    const days = params.get("duPeriod") || "all";
    if (["all", "1", "7", "30"].includes(days)) setPeriod(days);
    setIncludeDiscord(params.get("duDiscord") === "1");
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    for (const [key, value, defaultValue] of [
      ["duQuery", query, ""],
      ["duStatus", status, "all"],
      ["duSort", sort, "recent"],
      ["duPeriod", period, "all"],
      ["duDiscord", includeDiscord ? "1" : "0", "0"],
    ]) {
      if (value === defaultValue) url.searchParams.delete(key);
      else url.searchParams.set(key, value);
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    setPage(0);
  }, [hydrated, query, status, sort, period, includeDiscord]);
  const load = useCallback(async () => {
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setLoading(true);
    setError("");
    try {
      const data = await api.getDashboardUsers(includeDiscord, current.signal);
      if (!current.signal.aborted) {
        setUsers(data.users);
        setSummary(data);
        setLoadedAt(Date.now());
      }
    } catch (caught) {
      if (!current.signal.aborted) {
        setUsers([]);
        setSummary(null);
        setError(
          caught instanceof Error
            ? caught.message
            : "Die Nutzerliste konnte nicht geladen werden.",
        );
      }
    } finally {
      if (!current.signal.aborted) setLoading(false);
    }
  }, [includeDiscord]);
  useEffect(() => {
    if (!hydrated) return;
    void load();
    const timer = setInterval(() => void load(), 60_000);
    return () => {
      clearInterval(timer);
      request.current?.abort();
    };
  }, [load, hydrated]);
  const date = (stamp: number) =>
    stamp
      ? new Date(stamp * 1000).toLocaleString(locale, {
          timeZone: zone,
          dateStyle: "medium",
          timeStyle: "short",
        })
      : t("Keine Anmeldung", "No sign-in");
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const cutoff =
      period === "all" ? 0 : Date.now() / 1000 - Number(period) * 86400;
    return users
      .filter((user) => {
        if (status === "banned" && !user.banned) return false;
        if (status === "never" && user.login_count > 0) return false;
        if (
          !["all", "banned", "never"].includes(status) &&
          !user.sources.includes(status)
        )
          return false;
        if (cutoff && user.last_seen < cutoff) return false;
        return (
          !needle ||
          `${user.user_id} ${user.username || ""} ${user.display_name || ""} ${user.roles.map((role) => role.label).join(" ")} ${user.guild_admin_of.map((guild) => guild.guild_name).join(" ")}`
            .toLocaleLowerCase()
            .includes(needle)
        );
      })
      .sort((a, b) =>
        sort === "name"
          ? userDisplayName(a).localeCompare(userDisplayName(b), locale)
          : sort === "logins"
            ? b.login_count - a.login_count
            : sort === "rank"
              ? b.highest_rank - a.highest_rank
              : sort === "first"
                ? (a.first_seen || Infinity) - (b.first_seen || Infinity)
                : b.last_seen - a.last_seen,
      );
  }, [users, query, status, period, sort, locale]);
  const pages = Math.max(1, Math.ceil(visible.length / 20));
  const currentPage = Math.min(page, pages - 1);
  const rows = visible.slice(currentPage * 20, (currentPage + 1) * 20);
  const statusLabels: Record<string, string> = {
    all: t("Alle Konten", "All accounts"),
    login: t("Mit Anmeldung", "With sign-in"),
    banned: t("Gesperrt", "Banned"),
    owner: t("Owner", "Owners"),
    team_role: t("Mit Teamrolle", "With team role"),
    never: t("Ohne Anmeldung", "Without sign-in"),
  };
  const sortLabels: Record<string, string> = {
    recent: t("Zuletzt angemeldet", "Latest sign-in"),
    first: t("Zuerst angemeldet", "First sign-in"),
    logins: t("Meiste Anmeldungen", "Most sign-ins"),
    name: t("Name A–Z", "Name A–Z"),
    rank: t("Höchster Rang", "Highest rank"),
  };
  const filterCount =
    Number(status !== "all") +
    Number(period !== "all") +
    Number(includeDiscord);
  return (
    <div className={styles.root}>
      <header className={styles.heading}>
        <DashboardHeadingContent><div>
          <span className={styles.eyebrow}>
            {t("KONTEN & ZUGRIFFE", "ACCOUNTS & ACCESS")}
          </span>
          <h1>{t("Dashboard-Nutzer", "Dashboard users")}</h1>
          <p>
            {t(
              "Wer ist angemeldet, wer hat Zugriff und was hat sich geändert?",
              "Who has signed in, who has access and what has changed?",
            )}
          </p>
        </div></DashboardHeadingContent>
        <DashboardPrimaryAction><button
          className={styles.secondary}
          onClick={() => void load()}
          disabled={loading}
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          {t("Aktualisieren", "Refresh")}
        </button></DashboardPrimaryAction>
      </header>
      <div className={styles.metrics}>
        {[
          [t("Mit Anmeldung", "Signed in"), summary?.authorised_count],
          [t("Teamkonten", "Team accounts"), summary?.role_count],
          [t("Owner-Konten", "Owner accounts"), summary?.owner_count],
          [t("Gesperrte Konten", "Banned accounts"), summary?.banned_count],
        ].map(([label, value]) => (
          <div key={String(label)}>
            <span>{label}</span>
            <strong>
              {typeof value === "number" ? value.toLocaleString(locale) : "—"}
            </strong>
          </div>
        ))}
      </div>
      <div className={styles.toolbar}>
        <div className={styles.searchField}>
          <Search size={18} />
          <input
            aria-label={t("Nutzer suchen", "Search users")}
            value={query}
            onChange={(event) => setQuery(event.target.value.slice(0, 200))}
            placeholder={t(
              "Name, Discord-ID, Rolle oder Server …",
              "Name, Discord ID, role or guild …",
            )}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label={t("Suche löschen", "Clear search")}
            >
              <X size={15} />
            </button>
          )}
        </div>
        <div ref={filterAnchor}>
          <button
            className={styles.secondary}
            aria-expanded={filterOpen}
            aria-controls="dashboard-user-filters"
            onClick={() => setFilterOpen(!filterOpen)}
          >
            <Filter size={16} />
            {t("Filter", "Filters")}
            {!!filterCount && (
              <span className={styles.count}>{filterCount}</span>
            )}
          </button>
        </div>
        <WebsiteSelect
          className={styles.sort}
          aria-label={t("Sortierung", "Sort order")}
          value={sort}
          onChange={(event) => setSort(event.target.value)}
        >
          {SORTS.map((value) => (
            <option key={value} value={value}>
              {sortLabels[value]}
            </option>
          ))}
        </WebsiteSelect>
        <PopoverLayer
          anchor={filterAnchor}
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          width={330}
          align="end"
          maxHeight={520}
          minHeight={0}
          className={styles.filterPopup}
        >
          <div
            id="dashboard-user-filters"
            role="region"
            aria-label={t("Nutzerfilter", "User filters")}
          >
            <header>
              <strong>{t("Nutzer filtern", "Filter users")}</strong>
              <button
                onClick={() => setFilterOpen(false)}
                aria-label={t("Schließen", "Close")}
              >
                <X size={17} />
              </button>
            </header>
            <label htmlFor="user-status-filter">
              {t("Kontostatus", "Account status")}
            </label>
            <WebsiteSelect
              id="user-status-filter"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {STATUSES.map((value) => (
                <option key={value} value={value}>
                  {statusLabels[value]}
                </option>
              ))}
            </WebsiteSelect>
            <label htmlFor="user-period-filter">
              {t("Letzte Anmeldung", "Latest sign-in")}
            </label>
            <WebsiteSelect
              id="user-period-filter"
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              {[
                ["all", t("Jeder Zeitraum", "Any time")],
                ["1", t("Letzte 24 Stunden", "Last 24 hours")],
                ["7", t("Letzte 7 Tage", "Last 7 days")],
                ["30", t("Letzte 30 Tage", "Last 30 days")],
              ].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </WebsiteSelect>
            <label className={styles.checkbox}>
              <DashboardToggle
                checked={includeDiscord}
                onChange={(event) => setIncludeDiscord(event.target.checked)}
              />
              <span>
                {t(
                  "Discord-Administratoren einbeziehen",
                  "Include Discord administrators",
                )}
              </span>
            </label>
            <p className={styles.note}>
              {t(
                "Diese Konten können Discord-Rechte besitzen, ohne sich am Dashboard angemeldet zu haben.",
                "These accounts may have Discord permissions without having signed in to the dashboard.",
              )}
            </p>
            <footer>
              <button
                className={styles.secondary}
                onClick={() => {
                  setStatus("all");
                  setPeriod("all");
                  setIncludeDiscord(false);
                }}
              >
                {t("Zurücksetzen", "Reset")}
              </button>
              <button
                className={styles.primary}
                onClick={() => setFilterOpen(false)}
              >
                {t("Ergebnisse ansehen", "View results")}
              </button>
            </footer>
          </div>
        </PopoverLayer>
      </div>
      {(query || filterCount > 0) && (
        <div className={styles.activeFilters}>
          <span>
            {visible.length} {t("Treffer", "results")}
          </span>
          {status !== "all" && (
            <button onClick={() => setStatus("all")}>
              {statusLabels[status]}
              <X size={12} />
            </button>
          )}
          {period !== "all" && (
            <button onClick={() => setPeriod("all")}>
              {period} {t("Tage", "days")}
              <X size={12} />
            </button>
          )}
          {includeDiscord && (
            <button onClick={() => setIncludeDiscord(false)}>
              Discord-Admins
              <X size={12} />
            </button>
          )}
        </div>
      )}
      {error && (
        <div className={styles.error} role="alert">
          {error}
          <button onClick={() => void load()}>
            {t("Erneut versuchen", "Try again")}
          </button>
        </div>
      )}
      <section className={styles.directory}>
        <header>
          <h2>
            {t("Kontenübersicht", "Account directory")}
            <span>{visible.length}</span>
          </h2>
          <p>
            {loadedAt
              ? `${t("Stand", "Updated")} ${new Date(loadedAt).toLocaleTimeString(locale, { timeZone: zone, hour: "2-digit", minute: "2-digit" })} · ${zone}`
              : ""}
          </p>
        </header>
        <div className={styles.columnHead}>
          <span>{t("Nutzer", "User")}</span>
          <span>{t("Zugang & Rollen", "Access & roles")}</span>
          <span>{t("Letzte Anmeldung", "Latest sign-in")}</span>
          <span>{t("Logins", "Sign-ins")}</span>
          <span />
        </div>
        {loading && !users.length ? (
          <div className={styles.empty} role="status">
            <Loader2 size={24} className="animate-spin" />
            <p>{t("Konten werden geladen …", "Loading accounts …")}</p>
          </div>
        ) : (
          rows.map((user) => (
            <article
              key={user.user_id}
              className={styles.userRow}
              data-banned={user.banned}
              data-no-translate
            >
              <Link
                href={`/dashboard/admin/users/${user.user_id}`}
                prefetch={false}
                className={styles.userIdentity}
              >
                {discordImage(user.avatar) ? (
                  <Image
                    src={user.avatar}
                    alt=""
                    width={44}
                    height={44}
                    unoptimized
                  />
                ) : (
                  <span>
                    <Users size={20} />
                  </span>
                )}
                <div>
                  <strong>
                    {userDisplayName(user)}
                    {user.user_id === currentUserId && (
                      <small>{t("Du", "You")}</small>
                    )}
                  </strong>
                  <code>{user.user_id}</code>
                </div>
              </Link>
              <div className={styles.userRoles}>
                <span
                  className={user.banned ? styles.badgeDanger : styles.badge}
                >
                  {user.banned
                    ? t("Gesperrt", "Banned")
                    : user.is_owner
                      ? "Owner"
                      : user.roles.length
                        ? t("Team", "Team")
                        : user.login_count
                          ? t("Angemeldet", "Signed in")
                          : t("Keine Anmeldung", "No sign-in")}
                </span>
                {user.roles.slice(0, 2).map((role) => (
                  <span className={styles.roleTag} key={role.key}>
                    {role.label}
                  </span>
                ))}
                {user.roles.length > 2 && (
                  <span className={styles.roleTag}>
                    +{user.roles.length - 2}
                  </span>
                )}
              </div>
              <div className={styles.userSeen}>
                <small>{t("Letzte Anmeldung", "Latest sign-in")}</small>
                <time
                  dateTime={
                    user.last_seen
                      ? new Date(user.last_seen * 1000).toISOString()
                      : undefined
                  }
                >
                  {date(user.last_seen)}
                </time>
                {user.last_path && (
                  <span title={user.last_path}>{user.last_path}</span>
                )}
              </div>
              <div className={styles.userCount}>
                <small>{t("Logins", "Sign-ins")}</small>
                <strong>{user.login_count.toLocaleString(locale)}</strong>
              </div>
              <Link
                className={styles.more}
                href={`/dashboard/admin/users/${user.user_id}`}
                prefetch={false}
                aria-label={`${t("Mehr zu", "More about")} ${userDisplayName(user)}`}
              >
                {t("Mehr", "More")}
                <ArrowRight size={15} />
              </Link>
            </article>
          ))
        )}
        {!loading && !error && !rows.length && (
          <div className={styles.empty}>
            <Users size={27} />
            <h3>{t("Keine passenden Konten", "No matching accounts")}</h3>
            <p>
              {t(
                "Passe die Suche oder Filter an. Neue Konten erscheinen nach einer Dashboard-Anmeldung.",
                "Adjust your search or filters. New accounts appear after a dashboard sign-in.",
              )}
            </p>
            {validDashboardUserId(query.trim()) && (
              <Link
                className={styles.secondary}
                href={`/dashboard/admin/users/${query.trim()}`}
              >
                {t("Diese Discord-ID öffnen", "Open this Discord ID")}
                <ArrowRight size={15} />
              </Link>
            )}
          </div>
        )}
        <footer className={styles.pagination}>
          <span>
            {visible.length} {t("Konten", "accounts")} · {t("Seite", "Page")}{" "}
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
        </footer>
      </section>
      {canManageAi && (
        <section className={styles.extras}>
          <button
            className={styles.extraToggle}
            aria-expanded={showAi}
            onClick={() => setShowAi(!showAi)}
          >
            <Bot size={19} />
            <div>
              <strong>{t("KI-Freigaben", "AI permissions")}</strong>
              <span>
                {t(
                  "Zusätzliche Freigaben für einzelne Konten verwalten",
                  "Manage additional permissions for individual accounts",
                )}
              </span>
            </div>
            <ChevronRight size={17} className={showAi ? styles.rotated : ""} />
          </button>
          {showAi && <DashboardAiAccessAdmin />}
        </section>
      )}
    </div>
  );
}
