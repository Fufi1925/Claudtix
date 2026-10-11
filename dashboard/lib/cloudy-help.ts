import catalog from "@/public/cloudy-knowledge.json";
import {
  GUILD_MODULE_LABELS_DE,
  GUILD_MODULE_LABELS_EN,
} from "@/lib/guild-modules";
import { SUPPORT_INVITE } from "@/lib/legal";

export type CloudyHelp = {
  id: string;
  title: string[];
  path: string;
  text: string[];
  source: string;
};
export type CloudyDestination = { id: string; title: string[]; href: string };
export const CLOUDY_KNOWLEDGE: CloudyHelp[] = catalog;
/** These buttons only select an existing, permission-filtered admin tab. */
export const CLOUDY_ADMIN_NAVIGATION_TABS = [
  {
    id: "admin-botsettings",
    tab: "botsettings",
    href: "/dashboard/admin#botsettings",
  },
  { id: "admin-tester", tab: "tester", href: "/dashboard/admin#tester" },
] as const;

export function cloudyNavigationMetadata(
  element: HTMLElement,
  attribute: "data-cloudy-nav-destinations" | "data-cloudy-nav-tabs",
): string[] {
  try {
    const value: unknown = JSON.parse(element.getAttribute(attribute) || "[]");
    return Array.isArray(value)
      ? value
          .filter(
            (item): item is string =>
              typeof item === "string" && item.length <= 200,
          )
          .slice(0, 100)
      : [];
  } catch {
    return [];
  }
}
export function cloudyPageContext(path: string) {
  if (typeof window === "undefined") return path;
  const tab = window.location.hash;
  return ["#ticket-ai", "#botsettings", "#tester"].includes(tab)
    ? path + tab
    : path;
}
function canonical(path: string) {
  return path.split(/[?#]/, 1)[0].replace(/\/$/, "") || "/";
}
export function helpForPage(path: string): CloudyHelp {
  const tab = path.split("#", 2)[1];
  const clean = canonical(path);
  const guild = clean.match(/^\/dashboard\/guild\/(\d+)(?:\/(.*))?$/);
  const normalized = guild
    ? `/dashboard/guild/{guildId}${guild[2] ? `/${guild[2]}` : ""}`
    : clean;
  if (tab) {
    const section = catalog.find(
      (item) => item.path === `${normalized}#${tab}`,
    );
    if (section) return section;
  }
  const aliases: Record<string, string> = {
    "/account": "account",
    "/dashboard/premium": "premium",
  };
  const exact = catalog.find(
    (item) => item.path === normalized || item.id === aliases[clean],
  );
  if (exact) return exact;
  if (guild?.[2]?.includes("/")) {
    const parent = catalog.find(
      (item) =>
        item.path === `/dashboard/guild/{guildId}/${guild[2]!.split("/")[0]}`,
    );
    if (parent) return parent;
  }
  if (clean.startsWith("/dashboard/admin"))
    return catalog.find((item) => item.id === "admin")!;
  const featureSlug = guild?.[2]?.split("/")[0];
  if (featureSlug && GUILD_MODULE_LABELS_DE[featureSlug])
    return {
      id: "overview",
      path: clean,
      source: "Dashboard",
      title: [
        GUILD_MODULE_LABELS_DE[featureSlug],
        GUILD_MODULE_LABELS_EN[featureSlug] || featureSlug,
      ],
      text: [
        `Hier richtest du ${GUILD_MODULE_LABELS_DE[featureSlug]} für deinen ausgewählten Server ein. Lies die Beschriftungen und Voraussetzungen der angebotenen Optionen. Änderungen werden erst durch deine eigene Speicheraktion übernommen.`,
        `Configure ${GUILD_MODULE_LABELS_EN[featureSlug] || featureSlug} for your selected server here. Read the labels and requirements of the offered options. Changes are applied only through your own save action.`,
      ],
    };
  return catalog.find((item) => item.id === "other")!;
}
/** Resolve destinations from existing navigation. Never accept model URLs. */
export function cloudyDestinations(path: string): CloudyDestination[] {
  const guildId = path.match(/^\/dashboard\/guild\/(\d+)(?:\/|$)/)?.[1];
  const candidates = [canonical(path), "/", "/commands", "/ideas", "/premium"];
  const allowedAdminTabs = new Set<string>();
  if (typeof document !== "undefined") {
    const eligible = (element: HTMLElement) =>
      !element.closest(
        '[data-cloudy-layer], [aria-disabled="true"], [inert]',
      ) &&
      element.getAttribute("aria-disabled") !== "true" &&
      !element.hasAttribute("disabled");
    document
      .querySelectorAll<HTMLButtonElement>(
        "#cloudtix-admin-navigation button[data-admin-tab], #cloudtix-admin-navigation button[data-cloudy-nav-tabs]",
      )
      .forEach((button) => {
        if (!eligible(button)) return;
        const permitted = button.hasAttribute("data-admin-tab")
          ? [button.getAttribute("data-admin-tab") || ""]
          : cloudyNavigationMetadata(button, "data-cloudy-nav-tabs");
        CLOUDY_ADMIN_NAVIGATION_TABS.forEach((target) => {
          if (permitted.includes(target.tab)) {
            allowedAdminTabs.add(target.tab);
            candidates.push(target.href);
          }
        });
      });
    document
      .querySelectorAll<HTMLButtonElement>(
        "#public-navigation-drawer button[data-cloudy-nav-destinations]",
      )
      .forEach((button) => {
        if (!eligible(button)) return;
        cloudyNavigationMetadata(
          button,
          "data-cloudy-nav-destinations",
        ).forEach((href) => {
          const linkedGuild = href.match(
            /^\/dashboard\/guild\/(\d+)(?:\/|$)/,
          )?.[1];
          const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
            (target) => target.href === href,
          );
          if (
            /^\/(?!\/)/.test(href) &&
            !href.includes("?") &&
            (!linkedGuild || linkedGuild === guildId) &&
            (!tab || allowedAdminTabs.has(tab.tab))
          )
            candidates.push(href);
        });
      });
    document
      .querySelectorAll<HTMLAnchorElement>(
        'main a[href], [data-public-nav] a[href], #public-navigation-drawer a[href], #cloudtix-workspace-navigation a[href], #cloudtix-admin-navigation a[href], [data-cloudy-tour="account"] a[href]',
      )
      .forEach((link) => {
        if (
          link.closest(
            '[data-cloudy-layer], [aria-disabled="true"], [inert]',
          ) ||
          link.getAttribute("aria-disabled") === "true"
        )
          return;
        const href = link.getAttribute("href") || "";
        if (
          !href.startsWith("/") ||
          href.startsWith("//") ||
          href.includes("?") ||
          link.hasAttribute("download")
        )
          return;
        const linkedGuild = href.match(
          /^\/dashboard\/guild\/(\d+)(?:\/|$)/,
        )?.[1];
        if (linkedGuild && linkedGuild !== guildId) return;
        const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
          (target) => target.href === href,
        );
        if (!tab || allowedAdminTabs.has(tab.tab))
          candidates.push(href.includes("#") ? href : canonical(href));
      });
  }
  const result: CloudyDestination[] = [];
  const currentContext = cloudyPageContext(path);
  const currentHelp = helpForPage(currentContext);
  const currentAdminTab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
    (target) => target.href === currentContext,
  );
  if (
    currentContext.includes("#") &&
    currentHelp.path.includes("#") &&
    candidates.includes(currentContext) &&
    (!currentAdminTab || allowedAdminTabs.has(currentAdminTab.tab))
  ) {
    result.push({
      id: currentHelp.id,
      title: currentHelp.title,
      href: currentContext,
    });
  }
  for (const href of candidates) {
    const area = helpForPage(href);
    if (!area.path || area.id === "other") continue;
    const expectedPath = area.path.replace("{guildId}", guildId || "");
    const expected = expectedPath.includes("#")
      ? expectedPath
      : canonical(expectedPath);
    const aliases =
      (area.id === "account" && href === "/account") ||
      (area.id === "premium" && /\/premium$/.test(href)) ||
      (area.id === "admin" &&
        href.startsWith("/dashboard/admin") &&
        !href.includes("#"));
    if (href !== expected && !aliases) continue;
    if (!result.some((item) => item.id === area.id))
      result.push({ id: area.id, title: area.title, href });
  }
  result.push({
    id: "support",
    title: ["Support öffnen", "Open support"],
    href: SUPPORT_INVITE,
  });
  return result;
}

export function showCloudyPageHint() {
  const target = document.querySelector<HTMLElement>(
    '[data-cloudy-tour="save"], main button[type="submit"], main .cloudtix-workspace-module-card, main h1',
  );
  if (!target || target.closest('[inert], [aria-hidden="true"]'))
    return () => {};
  target.scrollIntoView({
    block: "nearest",
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
  target.classList.add("cloudy-help-focus");
  const timer = setTimeout(
    () => target.classList.remove("cloudy-help-focus"),
    4000,
  );
  return () => {
    clearTimeout(timer);
    target.classList.remove("cloudy-help-focus");
  };
}
