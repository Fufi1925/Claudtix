"use client";

/**
 * Das Admin-Dashboard: welche Reiter es gibt, wer sie sieht und was sie zeigen.
 *
 * Die Berechtigungen hier steuern nur die Anzeige. Durchgesetzt werden sie im
 * Proxy (`app/api/bot/[...path]/route.ts`) und im Bot.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Users, Server, Activity, Database, Globe, Lock, Settings,
  Ban, Megaphone, Wrench, AlertTriangle, ShieldAlert,
  Hash, Volume2, SearchCheck, UserCog, UserSearch,
  ScrollText, BarChart4, ClipboardList, Terminal, Gem, Gauge, Bug, ListChecks, SlidersHorizontal, LayoutTemplate, Coins, Palette, FlaskConical, IdCard,
  AtSign, Sparkles, Inbox, Cookie, BotMessageSquare, KeyRound, Lightbulb, BrainCircuit, LifeBuoy, Trophy, Crown, Bot, ShieldCheck, Eraser, BadgeCheck,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { DashboardPrimaryAction, DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { StickySaveBar, useSaveGuard } from "@/components/dashboard/save-bar";
import { useDashboardConfirmation } from "@/components/dashboard/dashboard-confirmation";
import { api } from "@/lib/api";
import { BRAND } from "@/lib/brand";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { readAdminSnapshot } from "@/lib/admin-snapshot";
import { startVisiblePolling } from "@/lib/visible-polling";
import type { AdminConfig, AdminStats } from "@/types/api";
import type { AdminOverviewData } from "@/components/dashboard/admin-overview";
import type { ActionTab } from "./admin-actions";
import { AdminNavigation, type NavigationGroup, type SearchEntry } from "./admin-navigation";
import { ADMIN_TAB_DETAILS } from "./admin-tab-details";
import { useAdminChrome } from "./admin-shell";
import { Button, Empty, LoadError, Skeleton } from "./admin-ui";

/* Jeder Reiter lädt seinen Code erst beim Öffnen. */
const loading = () => <Skeleton />;
const AdminActions = dynamic(() => import("@/components/dashboard/admin-actions").then((module) => module.AdminActions), { loading });
const AdminInbox = dynamic(() => import("@/components/dashboard/admin-inbox").then((module) => module.AdminInbox), { loading });
const AdminOverview = dynamic(() => import("@/components/dashboard/admin-overview").then((module) => module.AdminOverview), { loading });
const ApplicationsAdmin = dynamic(() => import("@/components/dashboard/applications-admin").then((module) => module.ApplicationsAdmin), { loading });
const ApprovalsPanel = dynamic(() => import("@/components/dashboard/approvals-panel").then((module) => module.ApprovalsPanel), { loading });
const AuditPanel = dynamic(() => import("@/components/dashboard/audit-panel").then((module) => module.AuditPanel), { loading });
const BackupsPanel = dynamic(() => import("@/components/dashboard/backups-panel").then((module) => module.BackupsPanel), { loading });
const BetaAdmin = dynamic(() => import("@/components/dashboard/beta-admin").then((module) => module.BetaAdmin), { loading });
const BotBanPanel = dynamic(() => import("@/components/dashboard/bot-ban-panel").then((module) => module.BotBanPanel), { loading });
const BotSettingsPanel = dynamic(() => import("@/components/dashboard/bot-settings-panel").then((module) => module.BotSettingsPanel), { loading });
const BroadcastPanel = dynamic(() => import("@/components/dashboard/broadcast-panel").then((module) => module.BroadcastPanel), { loading });
const ClaudexRequestsAdmin = dynamic(() => import("@/components/dashboard/claudex-requests-admin").then((module) => module.ClaudexRequestsAdmin), { loading });
const CoinsAdmin = dynamic(() => import("@/components/dashboard/coins-admin").then((module) => module.CoinsAdmin), { loading });
const CommandStatsPanel = dynamic(() => import("@/components/dashboard/command-stats-panel").then((module) => module.CommandStatsPanel), { loading });
const CookieConsentsPanel = dynamic(() => import("@/components/dashboard/cookie-consents-panel").then((module) => module.CookieConsentsPanel), { loading });
const CustomBotAdmin = dynamic(() => import("@/components/dashboard/custom-bot-panel").then((module) => module.CustomBotAdmin), { loading });
const DashboardSettingsPanel = dynamic(() => import("@/components/dashboard/dashboard-settings-panel").then((module) => module.DashboardSettingsPanel), { loading });
const DashboardUsersPanel = dynamic(() => import("@/components/dashboard/dashboard-users-panel").then((module) => module.DashboardUsersPanel), { loading });
const DesignUnlockPanel = dynamic(() => import("@/components/dashboard/design-unlock-panel").then((module) => module.DesignUnlockPanel), { loading });
const FeatureFlagsPanel = dynamic(() => import("@/components/dashboard/feature-flags-panel").then((module) => module.FeatureFlagsPanel), { loading });
const FirewallPanel = dynamic(() => import("@/components/dashboard/firewall-panel").then((module) => module.FirewallPanel), { loading });
const HomepageServersAdmin = dynamic(() => import("@/components/dashboard/homepage-servers-admin").then((module) => module.HomepageServersAdmin), { loading });
const IdeasAdmin = dynamic(() => import("@/components/dashboard/ideas-admin").then((module) => module.IdeasAdmin), { loading });
const MusicBotsPanel = dynamic(() => import("@/components/dashboard/music-bots-panel").then((module) => module.MusicBotsPanel), { loading });
const OverviewCharts = dynamic(() => import("@/components/dashboard/overview-charts").then((module) => module.OverviewCharts), { loading });
const OwnerAccessPanel = dynamic(() => import("@/components/dashboard/owner-access-panel").then((module) => module.OwnerAccessPanel), { loading });
const OwnerPrivilegesPanel = dynamic(() => import("@/components/dashboard/owner-privileges-panel").then((module) => module.OwnerPrivilegesPanel), { loading });
const PingReactionsPanel = dynamic(() => import("@/components/dashboard/ping-reactions-panel").then((module) => module.PingReactionsPanel), { loading });
const PremiumAdmin = dynamic(() => import("@/components/dashboard/premium-admin").then((module) => module.PremiumAdmin), { loading });
const PrivacyErasureAdmin = dynamic(() => import("@/components/dashboard/privacy-erasure-admin").then((module) => module.PrivacyErasureAdmin), { loading });
const ReportsPanel = dynamic(() => import("@/components/dashboard/reports-panel").then((module) => module.ReportsPanel), { loading });
const ServersPanel = dynamic(() => import("@/components/dashboard/servers-panel").then((module) => module.ServersPanel), { loading });
const SpeedrunAdmin = dynamic(() => import("@/components/dashboard/speedrun-admin").then((module) => module.SpeedrunAdmin), { loading });
const SupportRankingsAdmin = dynamic(() => import("@/components/dashboard/support-rankings-admin").then((module) => module.SupportRankingsAdmin), { loading });
const SupportRequestsAdmin = dynamic(() => import("@/components/dashboard/support-requests-admin").then((module) => module.SupportRequestsAdmin), { loading });
const SystemHealthPanel = dynamic(() => import("@/components/dashboard/system-health-panel").then((module) => module.SystemHealthPanel), { loading });
const SystemPanel = dynamic(() => import("@/components/dashboard/admin-system-panel").then((module) => module.SystemPanel), { loading });
const TeamPanel = dynamic(() => import("@/components/dashboard/team-panel").then((module) => module.TeamPanel), { loading });
const TemplatesAdmin = dynamic(() => import("@/components/dashboard/templates-admin").then((module) => module.TemplatesAdmin), { loading });
const TesterPanel = dynamic(() => import("@/components/dashboard/tester-panel").then((module) => module.TesterPanel), { loading });
const TicketAiAdmin = dynamic(() => import("@/components/dashboard/ticket-ai-admin").then((module) => module.TicketAiAdmin), { loading });
const TrustedBotsPanel = dynamic(() => import("@/components/dashboard/trusted-bots-panel").then((module) => module.TrustedBotsPanel), { loading });
const UserLookupPanel = dynamic(() => import("@/components/dashboard/user-lookup-panel").then((module) => module.UserLookupPanel), { loading });
const WarningsPanel = dynamic(() => import("@/components/dashboard/warnings-panel").then((module) => module.WarningsPanel), { loading });
type TabId = "music-bots" | "claudex" | "custom-bots" | "coins" | "overview" | "members" | "channels" | "server" | "scans" | "broadcast" | "system" | "features" | "health" | "team" | "access" | "owner" | "reports" | "audit" | "approvals" | "botsettings" | "backups" | "warnings" | "usage" | "dashusers" | "servers" | "premium" | "speedrun" | "tester" | "pingreactions" | "templates" | "userlookup" | "louckup" | "webapply" | "cookies" | "privacy" | "trustedbots" | "botban" | "designunlock" | "beta" | "ideas" | "ticketai" | "firewall" | "support" | "support-rankings" | "homepage-servers" | "dashboard-settings";
const tabs: Array<{ id: TabId; label: string; icon: React.ElementType }> = [
  { id: "overview", label: "Zu erledigen", icon: ListChecks },
  { id: "members", label: "Mitglieder", icon: Users },
  { id: "channels", label: "Kanäle", icon: Hash },
  { id: "server", label: "Server", icon: Server },
  { id: "scans", label: "Scans", icon: SearchCheck },
  { id: "support", label: "Server-Anfragen", icon: LifeBuoy },
  { id: "support-rankings", label: "Rankings", icon: Trophy },
  { id: "broadcast", label: "Rundruf", icon: Megaphone },
  { id: "system", label: "System", icon: Wrench },
  { id: "features", label: "Funktionen", icon: SlidersHorizontal },
  { id: "health", label: "Zustand", icon: Activity },
  { id: "firewall", label: "Firewall", icon: ShieldAlert },
  { id: "team", label: "Team", icon: Users },
  { id: "owner", label: "Owner", icon: Crown },
  { id: "dashusers", label: "Dashboard-Nutzer", icon: IdCard },
  { id: "dashboard-settings", label: "Dashboard-Einstellungen", icon: KeyRound },
  { id: "userlookup", label: "Nutzer suchen", icon: UserSearch },
  { id: "louckup", label: "Lookup", icon: UserCog },
  { id: "servers", label: "Alle Server", icon: Globe },
  { id: "homepage-servers", label: "Homepage-Server", icon: LayoutTemplate },
  { id: "warnings", label: "Warnungen", icon: AlertTriangle },
  { id: "usage", label: "Nutzung", icon: Terminal },
  { id: "reports", label: "Berichte", icon: BarChart4 },
  { id: "audit", label: "Protokoll", icon: ScrollText },
  { id: "approvals", label: "Freigaben", icon: BadgeCheck },
  { id: "backups", label: "Sicherungen", icon: Database },
  { id: "designunlock", label: "Design-Freigabe", icon: Palette },
  { id: "beta", label: "Beta", icon: FlaskConical },
  { id: "pingreactions", label: "Ping-Reaktionen", icon: AtSign },
  { id: "botsettings", label: "Bot-Einstellungen", icon: Settings },
  { id: "access", label: "Zugriff", icon: Lock },
  { id: "premium", label: "Premium", icon: Gem },
  { id: "coins", label: "Coins", icon: Coins },
  { id: "claudex", label: "Claudex", icon: Sparkles },
  { id: "ticketai", label: "Ticket-KI", icon: BrainCircuit },
  { id: "speedrun", label: "Speedrun", icon: Gauge },
  { id: "tester", label: "Tester", icon: Bug },
  { id: "webapply", label: "Bewerbungen", icon: Inbox },
  { id: "ideas", label: "Ideen", icon: Lightbulb },
  { id: "templates", label: "Vorlagen", icon: ClipboardList },
  { id: "cookies", label: "Cookie-Hinweis", icon: Cookie },
  { id: "privacy", label: "Datenlöschung", icon: Eraser },
  { id: "trustedbots", label: "Vertraute Bots", icon: ShieldCheck },
  { id: "botban", label: "Bot Ban", icon: Ban },
  { id: "custom-bots", label: "Custom Bot", icon: BotMessageSquare },
  { id: "music-bots", label: "Musikbots", icon: Volume2 },
];

/**
 * Die Gruppen der Seitenleiste, sortiert nach der Aufgabe, mit der jemand
 * kommt. Jeder Reiter steht in genau einer Gruppe; wer hier fehlt, ist in der
 * Oberfläche nicht erreichbar. „Zu erledigen“ steht in der Leiste immer oben.
 */
const TAB_GROUPS: NavigationGroup[] = [
  { name: "Personen", icon: Users, ids: ["dashusers", "userlookup", "members", "warnings", "louckup", "privacy"] },
  { name: "Server", icon: Server, ids: ["servers", "support", "server", "channels", "broadcast", "homepage-servers", "templates", "speedrun", "designunlock"] },
  { name: "Bot & Betrieb", icon: Bot, ids: ["overview", "health", "system", "botsettings", "features", "custom-bots", "music-bots", "pingreactions", "usage", "backups"] },
  { name: "Premium & KI", icon: Gem, ids: ["premium", "coins", "claudex", "ticketai", "beta"] },
  { name: "Schutz", icon: ShieldCheck, ids: ["firewall", "scans", "approvals", "trustedbots", "botban", "cookies"] },
  { name: "Team & Verwaltung", icon: BadgeCheck, ids: ["webapply", "ideas", "tester", "team", "support-rankings", "owner", "access", "dashboard-settings", "reports", "audit"] },
];
const NAV_GROUPS = TAB_GROUPS.map((group) => ({ ...group, ids: group.ids.filter((id) => id !== "overview") }));

const ACTION_TABS = new Set<TabId>(["members", "channels", "server", "scans"]);

type Page = "louckup" | "tester";

/** Die Überschrift nennt die Zahl, sobald alle Quellen geantwortet haben. */
function OpenTasks({ count }: { count: number | null }) {
  const { language } = useLanguage();
  const en = language === "en";
  const text = count === null ? (en ? "To do" : "Zu erledigen") : count === 0 ? (en ? "All done" : "Alles erledigt")
    : count === 1 ? (en ? "One thing is waiting" : "Eine Sache wartet") : en ? `${count} things are waiting` : `${count} Sachen warten`;
  return <span data-no-translate>{text}</span>;
}

export function AdminContent({
  configuredOwner = false,
  ownerId = false,
  serverId,
  dashboardUserId,
  page,
  children,
}: {
  configuredOwner?: boolean;
  ownerId?: boolean;
  serverId?: string;
  dashboardUserId?: string;
  /** Eigene Seite innerhalb des Admin-Rahmens; `children` ist ihr Inhalt. */
  page?: Page;
  children?: React.ReactNode;
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const { access, accessError, reloadAccess } = useAdminChrome();
  const confirm = useDashboardConfirmation();
  const userId = session?.user?.id;
  const fixedTab: TabId | null = serverId ? "servers" : dashboardUserId ? "dashusers" : page || null;
  const [activeTab, setActiveTab] = useState<TabId>(fixedTab || "overview");

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [config, setConfig] = useState<AdminConfig | null>(null);
  const [guilds, setGuilds] = useState<any[]>([]);
  const [guildsLoaded, setGuildsLoaded] = useState(false);
  const [guildsFailed, setGuildsFailed] = useState(false);
  const [dataError, setDataError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState("");
  const [waiting, setWaiting] = useState<number | null>(null);
  // Was der Server zuletzt bestätigt hat. Davon hängt ab, ob ein Entwurf offen ist.
  const savedNotification = useRef("");
  const account = useRef(userId);
  account.current = userId;

  // Which permission each tab needs. Tabs without an entry are always shown.
  const TAB_PERMISSION: Partial<Record<TabId, string>> = {
    overview: "dashboard.access",
    members: "members.view",
    channels: "channels.manage",
    server: "server.manage",
    scans: "security.scan",
    broadcast: "broadcast.send",
    system: "maintenance.toggle",
    features: "features.view",
    health: "health.view",
    team: "team.view",
    dashusers: "team.assign",
    servers: "guild.view",
    warnings: "members.view",
    usage: "metrics.view",
    reports: "reports.view",
    audit: "audit.view",
    approvals: "approvals.view",
    backups: "maintenance.toggle",
    designunlock: "maintenance.toggle",
    beta: "premium.manage",
    botsettings: "maintenance.toggle",
    tester: "tester.access",
    webapply: "approvals.resolve",
    // Diese drei hatten hier gar keinen Eintrag -- und ein Reiter ohne
    // Eintrag wird JEDEM gezeigt, auch einem Trial-Moderator. Beim
    // Klick kam dann die Fehlermeldung des Proxys. Nachgemessen: 39
    // von 50 Rollen sahen "Nutzer suchen". Da dieser Reiter auch
    // globale Sperren und Massenaktionen anbietet, gilt für den ganzen
    // Reiter die Schreibschwelle team.assign (GET allein wäre team.view).
    //
    // Die Werte entsprechen den tatsächlich ausgeführten Aktionen:
    //   userlookup -> Schreibaktionen unter /access verlangen team.assign
    //   premium    -> /premium/keys verlangt eine Team-Rolle
    //   speedrun   -> die eingreifendste Aktion ueberhaupt: sie legt
    //                 Dutzende Rollen und Kanaele an
    userlookup: "team.assign",
    premium: "premium.manage",
    claudex: "premium.manage",
    ticketai: "premium.manage",
    speedrun: "server.manage",
    // Globale Ping-Reaktionen sind ein technischer Reiter: Lesen verlangt
    // health.view, Aendern gated der Proxy zusaetzlich ueber maintenance.toggle.
    pingreactions: "health.view",
    // Die Cookie-Bestaetigungen. Die Liste nennt Discord-Konten und
    // Zeitpunkte, also dieselbe Schwelle wie bei den
    // Dashboard-Nutzern. Genau das prueft auch der Proxy (`scope ===
    // "cookies"`); stuende hier weniger, waere der Reiter sichtbar
    // und gaebe beim Klick nur eine Fehlermeldung.
    cookies: "team.view",
    // Die globale Liste vertrauter Bots bleibt festen Admin-IDs vorbehalten.
    // Der Eintrag bleibt nur als Dokumentation; der Filter sperrt den Reiter
    // für Teamrollen ausdrücklich.
    trustedbots: "dashboard.access",
    botban: "dashboard.access",
  };

  const visibleTabs = useMemo(() => {
    // Solange die Rechte nicht da sind: NICHTS zeigen.
    //
    // Hier stand „alles zeigen, die API weist ohnehin ab“. Das war aus
    // zwei Gründen falsch. Erstens sah jeder für einen Moment die
    // vollständige Leiste — einundzwanzig Reiter, von denen ihm die
    // meisten nichts sagen; klickte er schnell, bekam er eine
    // Fehlermeldung statt einer Antwort. Zweitens ist „die API weist
    // ab“ keine Begründung für eine Anzeige: was auf dem Bildschirm
    // steht, ist eine Aussage darüber, was jemand darf.
    //
    // Ein leerer Zustand ist die ehrlichere Zwischenstufe: er sagt
    // „wird geprüft“ statt „du darfst das alles“.
    if (!access) return [];
    if (access.is_owner) {
      return tabs.filter((tab) => {
        if (["owner", "louckup", "dashboard-settings"].includes(tab.id)) return ownerId;
        if (["servers", "homepage-servers", "coins"].includes(tab.id)) return configuredOwner;
        return true;
      });
    }

    // Wer gar keine Rolle hat, sieht keinen einzigen Reiter. Die Seite
    // selbst leitet solche Leute schon weg (`app/dashboard/admin/
    // page.tsx`), aber diese Prüfung darf sich nicht darauf verlassen:
    // Rollen können entzogen werden, während die Seite offen ist.
    if (!access.is_owner && (access.roles?.length ?? 0) === 0) return [];

    // Die Tester-Rolle begrenzt die globale Navigation, auch bei weiteren Rollen.
    if (access.roles.some(role => role.key === "tester")) {
      return tabs.filter(tab => tab.id === "tester");
    }

    return tabs.filter((tab) => {
      // The fleet view is reserved for IDs fixed in the deployment environment.
      if (tab.id === "servers" || tab.id === "homepage-servers" || tab.id === "coins") return configuredOwner;
      // Support requests are intentionally stricter than Administrator:
      // only Co-Owner (rank 95) and configured owners may invite access.
      if (tab.id === "support" || tab.id === "support-rankings") return (access.highest_rank ?? 0) > 90;
      // Owner/admin management is only for owners and admins, never for
      // people who merely hold a team role.
      if (["custom-bots", "music-bots", "owner", "louckup", "dashboard-settings", "access", "ideas", "firewall", "privacy", "trustedbots", "botban"].includes(tab.id)) return false;
      // Die Vorlagen-Verwaltung ebenso. Sie zeigt jeden Zugangscode im
      // Klartext, auch den von privaten Vorlagen fremder Server. Der
      // Proxy laesst dorthin nur globale Admins durch -- ohne diese
      // Zeile stuende der Reiter trotzdem in der Leiste und gaebe beim
      // Klick nur eine Fehlermeldung.
      if (tab.id === "templates") return false;
      // Premium gilt serverübergreifend: Proxy und Bot lehnen eine auf
      // einzelne Server begrenzte Rolle ab, also auch keinen Reiter zeigen.
      if (tab.id === "premium" && access.accessible_guilds !== null) return false;
      const required = TAB_PERMISSION[tab.id];
      // Fail closed: adding a new tab without assigning a permission must not
      // expose it to every team role by accident.
      if (!required) return false;
      return access.permissions.includes(required);
    });
  }, [access, configuredOwner, ownerId]);

  const loadGuilds = useCallback(async () => {
    const owner = account.current;
    try {
      const list = await api.listGuilds();
      if (account.current !== owner) return;
      setGuilds(list || []);
      setGuildsLoaded(true);
      setGuildsFailed(false);
    } catch { if (account.current === owner) setGuildsFailed(true); /* Der Reiter zeigt weiter, dass die Liste fehlt; der nächste Aufruf versucht es erneut. */ }
  }, []);

  /* Kennzahlen laden nur dort, wo sie zu sehen sind. Die Übersicht wird
     zusätzlich einmal beim Öffnen gelesen, für die Zähler der Seitenleiste. */
  const inFlight = useRef<Promise<boolean> | null>(null);
  const loadFigures = useCallback((): Promise<boolean> => {
    if (inFlight.current) return inFlight.current;
    const owner = account.current;
    const current = () => account.current === owner;
    setRefreshing(true);
    const task = readAdminSnapshot({
      stats: api.getAdminStats, overview: api.getAdminOverview, config: api.getAdminConfig, guilds: async () => null,
    }, {
      stats: (value) => { if (current()) setStats(value); },
      overview: (value) => { if (current()) setOverview(value); },
      config: (value) => {
        if (!current()) return;
        setConfig(value);
        const next = value.global_notification || "";
        const saved = savedNotification.current;
        savedNotification.current = next;
        setNotification((current) => current === saved ? next : current);
      },
    }).then((result) => {
      const ready = result.stats.status === "fulfilled" && result.overview.status === "fulfilled" && result.config.status === "fulfilled";
      if (current()) setDataError(!ready);
      return ready;
    }).finally(() => { inFlight.current = null; if (current()) setRefreshing(false); });
    inFlight.current = task;
    return task;
  }, []);

  useEffect(() => {
    setStats(null); setOverview(null); setConfig(null); setGuilds([]); setGuildsLoaded(false); setDataError(false);
    setNotification(""); savedNotification.current = "";
  }, [userId]);

  const hasAccess = Boolean(access);
  const mayOverview = visibleTabs.some((tab) => tab.id === "overview");
  useEffect(() => {
    if (!userId || !hasAccess || !mayOverview) return;
    if (activeTab === "overview" || activeTab === "system") return startVisiblePolling(async () => {
      if (!await loadFigures()) throw new Error("Admin data temporarily unavailable");
    }, 30000);
    let active = true;
    api.getAdminOverview().then((value) => { if (active) setOverview(value); }).catch(() => {});
    return () => { active = false; };
    // Der Zähler braucht nach dem ersten Mal keinen neuen Abruf je Reiterwechsel.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, hasAccess, mayOverview, activeTab === "overview" || activeTab === "system", loadFigures]);

  useEffect(() => { if (userId && hasAccess && !guildsLoaded) void loadGuilds(); }, [userId, hasAccess, guildsLoaded, loadGuilds, activeTab]);

  // Der Reiter steht in der Adresse: /dashboard/admin#health. Zurück und Vor funktionieren.
  useEffect(() => {
    if (fixedTab) { setActiveTab(fixedTab); return; }
    const applyHash = () => {
      const hash = window.location.hash.replace("#", "");
      if (["servers", "homepage-servers"].includes(hash) && !configuredOwner) {
        router.replace("/dashboard");
        return;
      }
      if (hash === "louckup" && ownerId) { router.replace("/dashboard/admin/louckup"); return; }
      if (!hash) setActiveTab("overview");
      else if (tabs.some((tab) => tab.id === hash)) setActiveTab(hash as TabId);
    };
    applyHash();
    window.addEventListener("hashchange", applyHash);
    window.addEventListener("popstate", applyHash);
    return () => { window.removeEventListener("hashchange", applyHash); window.removeEventListener("popstate", applyHash); };
  }, [configuredOwner, fixedTab, ownerId, router]);

  // If the active tab disappeared, fall back to the first one available.
  useEffect(() => {
    if (!fixedTab && visibleTabs.length && !visibleTabs.some((t) => t.id === activeTab)) {
      setActiveTab(visibleTabs[0].id);
      window.history.replaceState(null, "", `#${visibleTabs[0].id}`);
    }
  }, [visibleTabs, activeTab, fixedTab]);

  const openTab = useCallback((id: string) => {
    if (!visibleTabs.some((tab) => tab.id === id)) return;
    const target = id === "louckup" ? "/dashboard/admin/louckup" : `/dashboard/admin#${id}`;
    if (!fixedTab && id === activeTab) return;
    // Offene Entwürfe dürfen den Wechsel anhalten.
    if (!window.dispatchEvent(new CustomEvent("dashboard-before-tab", { cancelable: true }))) return;
    if (id === "louckup" || pathname !== "/dashboard/admin") { router.push(target); return; }
    setActiveTab(id as TabId);
    window.history.pushState(null, "", `#${id}`);
    window.scrollTo({ top: 0 });
  }, [activeTab, fixedTab, pathname, router, visibleTabs]);

  const handleToggleMaintenance = async () => {
    if (!config) return;
    const newStatus = !config.maintenance_mode;
    if (newStatus && !await confirm({
      title: "Wartungsmodus einschalten?", confirmLabel: "Einschalten", destructive: true,
      message: "Bot-Befehle reagieren dann auf allen Servern nur noch für Bot-Inhaber.",
    })) return;
    setSaving(true);
    try {
      await api.updateAdminConfig({ maintenance_mode: newStatus });
      setConfig((old) => old && { ...old, maintenance_mode: newStatus });
      toast.success(newStatus ? "Wartungsmodus ist an." : "Wartungsmodus ist aus.");
    } catch { toast.error("Der Wartungsmodus ließ sich nicht umstellen."); } finally { setSaving(false); }
  };

  const handleBroadcast = async () => {
    setSaving(true);
    try {
      await api.updateAdminConfig({ global_notification: notification });
      setConfig((old) => old && { ...old, global_notification: notification });
      savedNotification.current = notification;
      toast.success("Dashboard-Hinweis gespeichert.");
    } catch { toast.error("Der Hinweis ließ sich nicht speichern."); } finally { setSaving(false); }
  };

  const noticeDirty = notification === savedNotification.current ? 0 : 1;
  const noticeGuard = useSaveGuard(noticeDirty, "admin-notice-save-bar");

  const counts = useMemo(() => ({
    premium: overview?.pending.premium_purchases, ideas: overview?.pending.ideas, webapply: overview?.pending.applications,
  }), [overview]);
  const entries = useMemo<SearchEntry[]>(() => guilds.map((guild) => ({
    id: String(guild.id), label: String(guild.name), icon: Server,
    href: configuredOwner ? `/dashboard/admin/servers/${guild.id}` : `/dashboard/guild/${guild.id}`,
  })), [guilds, configuredOwner]);

  const frame = (content: React.ReactNode, active: string = activeTab) => (
    <div className="adm-workspace">
      <AdminNavigation tabs={visibleTabs} groups={NAV_GROUPS} active={active} onOpen={openTab} loading={!access && !accessError}
        counts={counts} entries={entries} role={!access ? "CloudTIX Team" : access.is_owner ? "Owner" : access.roles.map((role) => role.label).join(" · ")} />
      <main className="adm-main">
        {content}
        <footer className="adm-foot">
          <span>© {new Date().getFullYear()} {BRAND}</span>
          <nav aria-label="Rechtliche Informationen">
            <Link href="/imprint">Impressum</Link>
            <Link href="/privacy">Datenschutz</Link>
            <Link href="/terms">Nutzungsbedingungen</Link>
            <Link href="/cookies">Cookies</Link>
          </nav>
        </footer>
      </main>
    </div>
  );

  if (accessError) return frame(<LoadError message="Deine Berechtigungen konnten nicht geprüft werden." onRetry={reloadAccess} />);
  if (!access) return frame(<div aria-label="Berechtigungen werden geprüft …"><Skeleton figures={4} rows={5} /></div>);

  // Eine Rolle kann entzogen werden, während die Seite offen ist.
  if (!access.is_owner && (access.roles?.length ?? 0) === 0) {
    return frame(<Empty title="Für den Admin-Bereich fehlt dir eine Rolle."
      action={<Link href="/dashboard" className="adm-btn" data-tone="primary">Zurück zum Dashboard</Link>}>
      Deine eigenen Server kannst du weiterhin verwalten. Dieser Bereich ist nur für das Team von CloudTIX.
    </Empty>);
  }
  if (!visibleTabs.length) {
    return frame(<Empty title="Für deine Rolle ist kein Bereich freigegeben." action={<Link href="/dashboard" className="adm-btn">Zum Dashboard</Link>} />);
  }
  // Ein versteckter Hash darf keinen unzulässigen Reiter kurz anzeigen.
  if (!visibleTabs.some((tab) => tab.id === activeTab)) return frame(<Skeleton />);

  const currentTab = tabs.find((tab) => tab.id === activeTab)!;
  const owner = Boolean(access.is_owner);
  const may = (permission: string) => owner || access.permissions.includes(permission);
  const currentUserId = userId || "";

  if (page) return frame(<div className="adm-tab">{children}</div>);

  return frame(
    <section className="adm-tab" key={`${activeTab}:${serverId || dashboardUserId || ""}`} data-admin-tab-panel={activeTab}
      aria-labelledby={serverId ? "admin-tab-title" : dashboardUserId ? undefined : "dashboard-tab-title"}>
      <DashboardTabFrame enabled={!serverId && !dashboardUserId} eyebrow={null} title={activeTab === "overview" ? <OpenTasks count={waiting} /> : currentTab.label} description={ADMIN_TAB_DETAILS[activeTab].description}
        decoration={activeTab === "overview" ? <span className="adm-seat" data-cloudy-seat data-cloudy-perch aria-hidden="true" /> : undefined}>
        {activeTab === "owner" && <DashboardPrimaryAction priority={0}><Link href="/dashboard/admin#access"><KeyRound size={16} />Zugriff verwalten</Link></DashboardPrimaryAction>}
        {activeTab === "overview" && <div className="adm-stack"><AdminInbox canOpen={(id) => visibleTabs.some((tab) => tab.id === id)} onOpen={openTab} onCount={setWaiting} currentUserId={currentUserId} canResolve={may("approvals.resolve")} guilds={guilds} />
          <AdminOverview data={overview} stats={stats} error={dataError} busy={refreshing} onRetry={() => void loadFigures()} onOpen={openTab} canOpen={(id) => visibleTabs.some((tab) => tab.id === id)} /></div>}
        {activeTab === "system" && <SystemPanel stats={stats} config={config} error={dataError} busy={refreshing} saving={saving} onRetry={() => void loadFigures()}
          onToggleMaintenance={() => void handleToggleMaintenance()} notification={notification} setNotification={setNotification} />}
        {ACTION_TABS.has(activeTab) && <AdminActions tab={activeTab as ActionTab} access={access} guilds={guilds} guildsLoaded={guildsLoaded} guildsFailed={guildsFailed} onGuildsChanged={() => void loadGuilds()} />}
        {activeTab === "features" && <FeatureFlagsPanel canEdit={may("features.edit")} />}
        {activeTab === "health" && <SystemHealthPanel />}
        {activeTab === "firewall" && <FirewallPanel />}
        {activeTab === "support" && <SupportRequestsAdmin />}
        {activeTab === "support-rankings" && <SupportRankingsAdmin />}
        {activeTab === "team" && <TeamPanel canAssign={may("team.assign")} />}
        {activeTab === "premium" && <PremiumAdmin />}
        {activeTab === "coins" && <CoinsAdmin />}
        {activeTab === "claudex" && <ClaudexRequestsAdmin />}
        {activeTab === "ticketai" && <TicketAiAdmin />}
        {activeTab === "speedrun" && <SpeedrunAdmin />}
        {activeTab === "tester" && <TesterPanel />}
        {activeTab === "webapply" && <ApplicationsAdmin />}
        {activeTab === "ideas" && <IdeasAdmin />}
        {activeTab === "owner" && ownerId && <OwnerPrivilegesPanel currentUserId={currentUserId} />}
        {activeTab === "access" && <OwnerAccessPanel currentUserId={currentUserId} />}
        {activeTab === "usage" && <div className="adm-stack"><OverviewCharts /><CommandStatsPanel /></div>}
        {activeTab === "pingreactions" && <PingReactionsPanel />}
        {activeTab === "cookies" && <CookieConsentsPanel />}
        {activeTab === "privacy" && <PrivacyErasureAdmin />}
        {activeTab === "trustedbots" && <TrustedBotsPanel />}
        {activeTab === "botban" && <BotBanPanel />}
        {activeTab === "custom-bots" && <CustomBotAdmin />}
        {activeTab === "music-bots" && <MusicBotsPanel />}
        {activeTab === "templates" && <TemplatesAdmin />}
        {activeTab === "dashusers" && <DashboardUsersPanel currentUserId={currentUserId} canManageAi={owner} userId={dashboardUserId} actorOwner={owner} actorRank={access.highest_rank || 0} canManage={may("team.assign")} canOpen={(id) => visibleTabs.some((tab) => tab.id === id)} />}
        {activeTab === "louckup" && ownerId && <Link className="adm-btn" href="/dashboard/admin/louckup">Lookup öffnen</Link>}
        {activeTab === "dashboard-settings" && ownerId && <DashboardSettingsPanel currentUserId={currentUserId} />}
        {activeTab === "userlookup" && <UserLookupPanel />}
        {activeTab === "servers" && <ServersPanel currentUserId={currentUserId} serverId={serverId} />}
        {activeTab === "homepage-servers" && <HomepageServersAdmin />}
        {activeTab === "reports" && <ReportsPanel canExport={may("reports.export")} />}
        {activeTab === "audit" && <AuditPanel guilds={guilds} />}
        {activeTab === "approvals" && <ApprovalsPanel currentUserId={currentUserId} canResolve={may("approvals.resolve")} guilds={guilds} />}
        {activeTab === "backups" && <BackupsPanel guilds={guilds} />}
        {activeTab === "designunlock" && <DesignUnlockPanel guilds={guilds} />}
        {activeTab === "beta" && <BetaAdmin />}
        {activeTab === "botsettings" && <BotSettingsPanel />}
        {activeTab === "warnings" && <WarningsPanel guilds={guilds} />}
        {activeTab === "broadcast" && <BroadcastPanel guilds={guilds} />}
      </DashboardTabFrame>
      <StickySaveBar headerAction={false} id="admin-notice-save-bar" count={noticeDirty} busy={saving} shake={noticeGuard.shake}
        onDiscard={() => setNotification(savedNotification.current)} onSave={handleBroadcast} />
    </section>,
  );
}
