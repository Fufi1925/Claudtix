import React from "react";
import { api as teamApi } from "./team-update-runtime";
const user = { id: "100000000000000001", name: "Alex", image: null };
const session = { user };
const listeners = new Set<() => void>();
export function navigate(path: string) {
  history.pushState({}, "", path);
  listeners.forEach((fn) => fn());
}
export function usePathname() {
  return React.useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => window.location.pathname,
    () => "/dashboard",
  );
}
const router = {
  push: navigate,
  replace: navigate,
  refresh: () => {
    (window as any).monoRefresh = ((window as any).monoRefresh || 0) + 1;
  },
};
export function useRouter() {
  return router;
}
export function useSession() {
  return { data: session, status: "authenticated" };
}
export async function signOut() {
  navigate("/");
}
export default function Link({
  href,
  children,
  onClick,
  prefetch,
  replace,
  scroll,
  ...props
}: any) {
  return (
    <a
      {...props}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (
          !event.defaultPrevented &&
          !event.ctrlKey &&
          !event.metaKey &&
          !props.target
        ) {
          event.preventDefault();
          navigate(href);
        }
      }}
    >
      {children}
    </a>
  );
}
export const status = {
  prefix: ">",
  active_count: 32,
  total_count: 48,
  completion: 67,
  modules: [
    ["verification", "Verifizierung", "verification"],
    ["tickets", "Tickets", "tickets"],
    ["welcome", "Begrüßung", "welcome"],
    ["autorole", "Auto-Rollen", "autorole"],
    ["leveling", "Level-System", "leveling"],
    ["teamupdate", "Team-Update", "teamupdate"],
    ["teamlist", "Teamliste", "teamlist"],
    ["logging", "Logs", "logging"],
    ["automod", "AutoMod", "automod"],
    ["sticky", "Sticky-Nachricht", "sticky"],
    ["applications", "Bewerbungen", "applications"],
    ["supportqueue", "Support-Warteraum", "supportqueue"],
  ].map(([key, label, path], i) => ({
    key,
    label,
    path,
    enabled: i !== 9,
    configured: i !== 5,
    entries: 3,
  })),
  guild: {
    name: "CloudTIX Community",
    member_count: 2480,
    channel_count: 32,
    role_count: 24,
    bot_count: 7,
    category_count: 8,
    bot_joined_at: 1792000000,
    boost_level: 2,
    boost_count: 8,
    verification_level: "medium",
    created_at: 1700000000,
    owner_id: user.id,
  },
};
const methods: any = {
  ...teamApi,
  getGuildDetails: async (id: string) => ({
    id,
    name:
      id === "1558791919444697191"
        ? "CloudTIX Community"
        : "Original Community",
    icon: null,
    owner_id: user.id,
    member_count: 2480,
    channel_count: 32,
    role_count: 24,
  }),
  getAdminConfig: async () => ({
    global_notification: "",
    maintenance_mode: false,
  }),
  getOwnAccess: async () => ({ is_owner: false, roles: [] }),
  getMyPremium: async () => ({ premium: { premium: false } }),
  getBotSettings: async () => ({ settings: [] }),
  getCustomBot: async () => ({ allowed: false }),
  getDashboardAiAccess: async () => ({ allowed: false }),
  getGuildModuleStates: async () => ({
    modules: { tickets: true, teamupdate: true, automod: false },
  }),
  getGuildSupportCases: async () => ({ pending_count: 0 }),
  getBotStatus: async () => ({ latency: 72 }),
  getModuleStatus: async () => status,
  getServerPremium: async () => ({ active: false }),
  getGuildActivity: async (_: string, days: number) => {
    (window as any).activityRequests = [
      ...((window as any).activityRequests || []),
      days,
    ];
    if ((window as any).failActivity) throw new Error("Local test failure");
    const daily = Array.from({ length: days }, (_, i) =>
      Math.round(
        35 + Math.sin(i * 0.65) * 16 + i * 1.4 + (i % 6 === 0 ? 23 : 0),
      ),
    );
    return {
      days: daily.map((_, i) =>
        new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10),
      ),
      daily,
      total: daily.reduce((a, b) => a + b, 0),
      types: [{ label: "Commands", count: 200 }],
      commands: [],
      complete: true,
    };
  },
};
export const api = new Proxy(methods, {
  get: (target, key) => (key in target ? target[key] : async () => ({})),
});
export const CloudyDashboardMotion = ({ children }: any) => <>{children}</>;
export const CloudyServerName = ({ children }: any) => <>{children}</>;
export const CloudySetupCurtain = () => null;
export const isDashboardMotionEnabled = () => false;
export const RoleImpactReviewHost = () => null;
export const DashboardDetailsMotion = () => null;
export const DiscordIdInspector = () => null;
export const CoinBadge = () => null;
export const CoinPanel = () => null;
export const ThemeToggle = () => null;
export const GlobalSearch = () => null;
