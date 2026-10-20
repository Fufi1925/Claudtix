import React from "react";
import { api as baseApi, usePathname, navigate } from "./monochrome-runtime";
import fixtures from "./monochrome-audit-data.json";
export {
  default,
  usePathname,
  useSession,
  signOut,
  CloudyDashboardMotion,
  CloudyServerName,
  CloudySetupCurtain,
  isDashboardMotionEnabled,
  RoleImpactReviewHost,
  DashboardDetailsMotion,
  DiscordIdInspector,
  CoinBadge,
  CoinPanel,
  ThemeToggle,
  GlobalSearch,
} from "./monochrome-runtime";
export function useParams() {
  return { guildId: usePathname().split("/")[3] };
}
export function useSearchParams() {
  usePathname();
  return new URLSearchParams(location.search);
}
export function redirect(href: string) {
  (window as any).auditRedirect = href;
  throw new Error("AUDIT_REDIRECT:" + href);
}
export function notFound() {
  throw new Error("AUDIT_NOT_FOUND");
}
const router = {
  push: navigate,
  replace: (href: string) => {
    (window as any).auditRedirect = href;
  },
  refresh: () => {},
  prefetch: () => Promise.resolve(),
  back: () => {},
};
export function useRouter() {
  return router;
}
const basics = new Set([
  "getGuildDetails",
  "getAdminConfig",
  "getOwnAccess",
  "getMyPremium",
  "getBotSettings",
  "getDashboardAiAccess",
  "getGuildModuleStates",
  "getGuildSupportCases",
  "getBotStatus",
  "getModuleStatus",
  "getServerPremium",
  "getGuildActivity",
  "getTeamUpdate",
  "teamUpdatePreview",
  "saveTeamUpdate",
  "saveTeamUpdateTemplate",
]);
export const api: any = new Proxy(
  {},
  {
    get:
      (_, key: string) =>
      async (...args: any[]) => {
        (window as any).auditCalls = [
          ...((window as any).auditCalls || []),
          key,
        ];
        if (key === "getGuildSetup")
          return {
            guild_id: args[0],
            language: document.documentElement.lang === "de" ? "de" : "en",
            prefix: ">",
            seen: true,
          };
        if (key === "getGuildModuleState") return { enabled: true };
        if (key in fixtures) return structuredClone((fixtures as any)[key]);
        if (basics.has(key)) return baseApi[key](...args);
        (window as any).auditMissing = [
          ...new Set([...((window as any).auditMissing || []), key]),
        ];
        throw new Error("Missing local UI fixture: " + key);
      },
  },
);
export function dynamic(loader: any) {
  const Component = React.lazy(async () => {
    const m = await loader();
    return { default: m.default || m };
  });
  return function Dynamic(props: any) {
    return (
      <React.Suspense fallback={<p data-audit-loading>Loading module</p>}>
        <Component {...props} />
      </React.Suspense>
    );
  };
}
