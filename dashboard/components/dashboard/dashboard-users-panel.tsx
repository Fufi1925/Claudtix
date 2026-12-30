"use client";

/** Alle Konten, die sich am Dashboard angemeldet haben oder dort eine Rolle tragen. */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useWebsiteLocale } from "@/lib/i18n/locale";
import { type DashboardUser, discordImage, userDisplayName, validDashboardUserId } from "@/lib/dashboard-users";
import { ago, number } from "@/lib/admin-format";
import { DashboardReloadAction } from "@/components/dashboard/dashboard-page-header";
import { DashboardAiAccessAdmin } from "./dashboard-ai-access-admin";
import { DashboardUserDetails } from "./dashboard-user-details";
import { Avatar, Button, Column, DataTable, Empty, LoadError, Notice, Pager, SearchField, Section, Segmented, Select, Setting, Skeleton, Status, Toggle, Toolbar, errorText } from "./admin-ui";

type Props = { currentUserId?: string; canManageAi?: boolean; userId?: string; canManage?: boolean; actorOwner?: boolean; actorRank?: number; canOpen?: (tab: string) => boolean };
const STATUSES = ["all", "login", "team_role", "owner", "banned", "never"] as const;
const SORTS = ["recent", "first", "logins", "name", "rank"] as const;
const PERIODS = ["all", "1", "7", "30"] as const;
type Answer = { users: DashboardUser[]; authorised_count: number; banned_count: number; owner_count: number; role_count: number };
const PAGE = 25;

export function DashboardUsersPanel(props: Props) {
  return props.userId ? <DashboardUserDetails key={props.userId} {...props} userId={props.userId} /> : <DashboardUserDirectory {...props} />;
}

function matches(user: DashboardUser, status: string) {
  if (status === "all") return true;
  if (status === "banned") return user.banned;
  if (status === "never") return !user.login_count;
  return user.sources.includes(status);
}

function DashboardUserDirectory({ currentUserId, canManageAi = false }: Props) {
  const locale = useWebsiteLocale();
  const t = useCallback((de: string, en: string) => (locale === "en-GB" ? en : de), [locale]);
  const [view, setView] = useState<"users" | "ai">("users");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(true);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [sort, setSort] = useState<string>("recent");
  const [period, setPeriod] = useState<string>("all");
  const [includeDiscord, setIncludeDiscord] = useState(false);
  const [page, setPage] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const request = useRef<AbortController | null>(null);

  // Filter stehen in der Adresse: teilbar und nach dem Zurückgehen noch da.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const read = (key: string, allowed: readonly string[], set: (value: string) => void) => { const value = params.get(key); if (value && allowed.includes(value)) set(value); };
    setQuery((params.get("duQuery") || "").slice(0, 200));
    read("duStatus", STATUSES, setStatus); read("duSort", SORTS, setSort); read("duPeriod", PERIODS, setPeriod);
    setIncludeDiscord(params.get("duDiscord") === "1");
    setHydrated(true);
  }, []);
  useEffect(() => {
    if (!hydrated) return;
    const url = new URL(window.location.href);
    for (const [key, value, standard] of [["duQuery", query, ""], ["duStatus", status, "all"], ["duSort", sort, "recent"], ["duPeriod", period, "all"], ["duDiscord", includeDiscord ? "1" : "0", "0"]]) {
      if (value === standard) url.searchParams.delete(key); else url.searchParams.set(key, value);
    }
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    setPage(1);
  }, [hydrated, query, status, sort, period, includeDiscord]);
  // Verlässt man den Reiter, gehören die Filter nicht mehr in die Adresse.
  useEffect(() => () => {
    const url = new URL(window.location.href);
    if (url.pathname !== "/dashboard/admin" || url.hash === "#dashusers") return;
    ["duQuery", "duStatus", "duSort", "duPeriod", "duDiscord"].forEach((key) => url.searchParams.delete(key));
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }, []);

  const load = useCallback(async () => {
    request.current?.abort();
    const current = new AbortController();
    request.current = current;
    setBusy(true);
    try {
      const data = await api.getDashboardUsers(includeDiscord, current.signal);
      if (!current.signal.aborted) { setAnswer(data); setError(""); }
    } catch (caught) {
      if (!current.signal.aborted) setError(errorText(caught, "Die Nutzerliste ist nicht erreichbar."));
    } finally { if (!current.signal.aborted) setBusy(false); }
  }, [includeDiscord]);
  useEffect(() => {
    if (!hydrated) return;
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { window.clearInterval(timer); request.current?.abort(); };
  }, [load, hydrated]);

  const users = useMemo(() => answer?.users || [], [answer]);
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    const cutoff = period === "all" ? 0 : Date.now() / 1000 - Number(period) * 86400;
    return users.filter((user) => matches(user, status) && (!cutoff || user.last_seen >= cutoff) && (!needle
      || `${user.user_id} ${user.username || ""} ${user.display_name || ""} ${user.roles.map((role) => role.label).join(" ")} ${user.guild_admin_of.map((guild) => guild.guild_name).join(" ")}`.toLocaleLowerCase().includes(needle)))
      .sort((a, b) => sort === "name" ? userDisplayName(a).localeCompare(userDisplayName(b), locale)
        : sort === "logins" ? b.login_count - a.login_count
          : sort === "rank" ? b.highest_rank - a.highest_rank
            : sort === "first" ? (a.first_seen || Infinity) - (b.first_seen || Infinity) : b.last_seen - a.last_seen);
  }, [users, query, status, period, sort, locale]);
  const pages = Math.max(1, Math.ceil(visible.length / PAGE));
  const current = Math.min(page, pages);
  const count = (key: string) => users.filter((user) => matches(user, key)).length;
  const access = (user: DashboardUser) => user.banned ? <Status tone="bad">{t("Gesperrt", "Banned")}</Status>
    : user.is_owner ? <Status tone="info">Owner</Status>
      : user.roles.length ? <Status tone="ok">{user.roles.map((role) => role.label).join(", ")}</Status>
        : user.login_count ? <Status>{t("Angemeldet", "Signed in")}</Status> : <Status>{t("Noch nie angemeldet", "Never signed in")}</Status>;
  const columns: Column<DashboardUser>[] = [
    { id: "user", label: t("Konto", "Account"), cell: (user) => (
      <Link className="adm-person" href={`/dashboard/admin/users/${user.user_id}`} prefetch={false}>
        <Avatar src={discordImage(user.avatar) ? user.avatar : null} name={userDisplayName(user)} size={36} />
        <span><b>{userDisplayName(user)}{user.user_id === currentUserId && ` (${t("du", "you")})`}</b><small className="adm-muted">{user.user_id}</small></span>
      </Link>) },
    { id: "access", label: t("Zugang", "Access"), cell: access },
    { id: "seen", label: t("Zuletzt angemeldet", "Last sign-in"), cell: (user) => user.last_seen ? <>{ago(user.last_seen)}{user.last_path && <small className="adm-muted adm-block-line">{user.last_path}</small>}</> : "—" },
    { id: "count", label: t("Anmeldungen", "Sign-ins"), align: "end", cell: (user) => number(user.login_count) },
  ];
  const labels: Record<string, string> = {
    all: t("Alle", "All"), login: t("Angemeldet", "Signed in"), team_role: t("Team", "Team"), owner: "Owner", banned: t("Gesperrt", "Banned"), never: t("Nie angemeldet", "Never signed in"),
  };
  const id = query.trim();
  return (
    <div className="adm-stack" data-no-translate>
      <DashboardReloadAction onReload={() => void load()} busy={busy} label={t("Nutzerliste aktualisieren", "Refresh user list")} />
      {canManageAi && <Segmented label={t("Bereich", "Area")} value={view} onChange={setView} options={[{ value: "users", label: t("Konten", "Accounts") }, { value: "ai", label: t("KI-Freigaben", "AI access") }]} />}
      {view === "ai" ? <div translate="yes"><DashboardAiAccessAdmin /></div> : !answer ? error ? <LoadError message={error} busy={busy} onRetry={() => void load()} /> : <Skeleton rows={8} /> : <>
        {error && <Notice tone="warn" title={t("Die Liste ist nicht mehr aktuell.", "The list is out of date.")} actions={<Button busy={busy} onClick={() => void load()}>{t("Erneut versuchen", "Try again")}</Button>}>{error}</Notice>}
        <Segmented label={t("Kontostatus", "Account status")} value={status} onChange={setStatus} options={STATUSES.map((value) => ({ value, label: labels[value], count: count(value) }))} />
        <Toolbar>
          <SearchField value={query} onChange={(value) => setQuery(value.slice(0, 200))} label={t("Nutzer suchen", "Search users")} placeholder={t("Name, ID, Rolle oder Server", "Name, ID, role or server")} />
          <Select literal aria-label={t("Letzte Anmeldung", "Last sign-in")} value={period} onChange={setPeriod} options={[
            { value: "all", label: t("Jeder Zeitraum", "Any time") }, { value: "1", label: t("Letzte 24 Stunden", "Last 24 hours") }, { value: "7", label: t("Letzte 7 Tage", "Last 7 days") }, { value: "30", label: t("Letzte 30 Tage", "Last 30 days") }]} />
          <Select literal aria-label={t("Sortierung", "Sort order")} value={sort} onChange={setSort} options={[
            { value: "recent", label: t("Zuletzt angemeldet", "Latest sign-in") }, { value: "first", label: t("Zuerst angemeldet", "First sign-in") }, { value: "logins", label: t("Meiste Anmeldungen", "Most sign-ins") }, { value: "name", label: "Name A–Z" }, { value: "rank", label: t("Höchster Rang", "Highest rank") }]} />
        </Toolbar>
        <Section title={<span aria-live="polite">{number(visible.length)} {visible.length === 1 ? t("Konto", "account") : t("Konten", "accounts")}</span>} flush>
          <Setting title={t("Discord-Administratoren einbeziehen", "Include Discord administrators")} hint={t("Zeigt auch Konten mit Serverrechten, die sich hier nie angemeldet haben.", "Also shows accounts with server permissions that never signed in here.")}><Toggle checked={includeDiscord} onChange={setIncludeDiscord} label={t("Discord-Administratoren einbeziehen", "Include Discord administrators")} /></Setting>
          {visible.length ? <DataTable label={t("Dashboard-Nutzer", "Dashboard users")} rows={visible.slice((current - 1) * PAGE, current * PAGE)} rowKey={(user) => user.user_id} columns={columns} />
            : <Empty title={t("Kein Konto passt", "No matching account")} action={validDashboardUserId(id) ? <Link className="adm-btn" href={`/dashboard/admin/users/${id}`}>{t("Diese ID trotzdem öffnen", "Open this ID anyway")}</Link> : undefined}>{t("Neue Konten erscheinen nach der ersten Anmeldung.", "New accounts appear after their first sign-in.")}</Empty>}
        </Section>
        <Pager page={current} pages={pages} onPage={setPage} />
      </>}
    </div>
  );
}
