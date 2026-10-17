import { WEBSITE_REDUCED_MOTION_QUERY } from "@/lib/website-motion";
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
  keywords?: string[];
  destination?: string;
  direct_answer?: boolean;
  requires_keywords?: string[];
};
export type CloudyDestination = { id: string; title: string[]; href: string };
export const CLOUDY_KNOWLEDGE: CloudyHelp[] = catalog;
/** These buttons only select an existing, permission-filtered admin tab. */
export const CLOUDY_ADMIN_NAVIGATION_TABS = CLOUDY_KNOWLEDGE.filter(
  (entry) =>
    entry.id.startsWith("admin-") &&
    /^\/dashboard\/admin#[a-z-]+$/.test(entry.path),
).map((entry) => ({
  id: entry.id,
  tab: entry.path.split("#")[1],
  href: entry.path,
}));

/** Only real page routes are eligible. This inventory grants no permissions. */
export function cloudyRouteAllowed(href: string): boolean {
  if (
    !/^\/(?!\/)/.test(href) ||
    /[?\\\s\u0000-\u001f]/.test(href) ||
    href.includes("%")
  )
    return false;
  const clean = href.replace(/\/$/, "") || "/";
  if (/^\/dashboard\/guild\/\d{15,22}$/.test(clean)) return true;
  return CLOUDY_KNOWLEDGE.some((entry) => {
    if (!entry.path) return false;
    const pattern = entry.path.replace("{guildId}", "[0-9]{15,22}");
    return new RegExp("^" + pattern + "$", "u").test(clean);
  });
}

function localNavigationHref(raw: string): string | null {
  try {
    const origin =
      typeof window !== "undefined"
        ? window.location.origin
        : "https://cloudtix.invalid";
    const url = new URL(raw, origin);
    if (url.origin !== origin || url.search || url.username || url.password)
      return null;
    const href = (url.pathname.replace(/\/$/, "") || "/") + url.hash;
    return cloudyRouteAllowed(href) ? href : null;
  } catch {
    return null;
  }
}

export type CloudyGuild = { id: string; name: string };
/** Server names are read from the actual authorized cards and current workspace. */
export function cloudyVisibleGuilds(): CloudyGuild[] {
  if (typeof document === "undefined") return [];
  const result: CloudyGuild[] = [];
  document
    .querySelectorAll<HTMLAnchorElement>(
      "main a[href], #cloudtix-workspace-navigation a[href]",
    )
    .forEach((link) => {
      if (
        link.closest('[data-cloudy-layer], [inert], [aria-disabled="true"]') ||
        link.hasAttribute("download")
      )
        return;
      const href = localNavigationHref(link.getAttribute("href") || "");
      const id = href?.match(/^\/dashboard\/guild\/(\d{15,22})$/)?.[1];
      if (!id) return;
      const card = link.matches(".cloudtix-workspace-server-card")
        ? link
        : link.closest("article, [data-cloudy-guild-id]");
      const heading = card?.querySelector<HTMLElement>(
        "h3, [data-cloudy-guild-name]",
      );
      const name = (
        link.getAttribute("data-cloudy-guild-name") ||
        heading?.getAttribute("title") ||
        heading?.textContent ||
        ""
      )
        .trim()
        .slice(0, 200);
      if (name && !result.some((entry) => entry.id === id))
        result.push({ id, name });
    });
  const currentId =
    typeof window !== "undefined"
      ? window.location.pathname.match(
          /^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/,
        )?.[1]
      : undefined;
  const currentName = document.querySelector<HTMLElement>(
    ".cloudtix-workspace-server-switch [data-no-translate]",
  );
  const name = Array.from(currentName?.childNodes || [])
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent || "")
    .join("")
    .trim()
    .slice(0, 200);
  if (currentId && name && !result.some((entry) => entry.id === currentId))
    result.push({ id: currentId, name });
  return result.slice(0, 100);
}

/** Resolve a known page for a server already authorized by the caller. Never accept a model URL. */
export function resolveCloudyDestination(
  id: string,
  path: string,
  guild?: CloudyGuild,
): CloudyDestination | null {
  if (id === "support") return null;
  const area = CLOUDY_KNOWLEDGE.find((entry) => entry.id === id);
  const guildId =
    guild?.id || path.match(/^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/)?.[1];
  const selected = id.match(/^guild:(\d{15,22})$/)?.[1];
  if (selected) {
    const known =
      guild?.id === selected
        ? guild
        : cloudyVisibleGuilds().find((entry) => entry.id === selected);
    return known
      ? {
          id,
          title: [known.name, known.name],
          href: `/dashboard/guild/${selected}`,
        }
      : null;
  }
  if (!area?.path || area.id === "other" || area.id === "cloudy") return null;
  if (area.path.includes("{guildId}") && !guildId) return null;
  const href = area.path.replace("{guildId}", guildId || "");
  return cloudyRouteAllowed(href)
    ? { id: area.id, title: area.title, href }
    : null;
}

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
  return tab === "#ticket-ai" ||
    CLOUDY_ADMIN_NAVIGATION_TABS.some((entry) => "#" + entry.tab === tab)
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
  // A documented disabled feature can explain its state without exposing a link.
  const documented = catalog.find((item) => item.id === featureSlug);
  if (documented) return documented;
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
/** Discover real links and permission-filtered tabs; closed menus expose their own metadata. */
export function cloudyDestinations(path: string): CloudyDestination[] {
  const guildId = path.match(/^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/)?.[1];
  // Public pages and the protected dashboard landing pages are real project routes.
  // Guild controls and admin tabs are added only from existing navigation below.
  const candidates = CLOUDY_KNOWLEDGE.filter(
    (entry) =>
      entry.path &&
      !entry.path.includes("{guildId}") &&
      !entry.path.startsWith("/dashboard/admin") &&
      entry.id !== "cloudy",
  ).map((entry) => entry.path);
  candidates.push(cloudyPageContext(path));
  const allowedAdminTabs = new Set<string>();
  if (typeof document !== "undefined") {
    const eligible = (element: HTMLElement) =>
      !element.closest(
        '[data-cloudy-layer], [aria-disabled="true"], [inert]',
      ) && !element.hasAttribute("disabled");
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
      .querySelectorAll<HTMLElement>(
        "[data-public-nav] [data-cloudy-nav-destinations], #public-navigation-drawer [data-cloudy-nav-destinations], #cloudtix-workspace-navigation [data-cloudy-nav-destinations]",
      )
      .forEach((element) => {
        if (eligible(element))
          cloudyNavigationMetadata(
            element,
            "data-cloudy-nav-destinations",
          ).forEach((raw) => {
            const href = localNavigationHref(raw);
            const linkedGuild = href?.match(
              /^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/,
            )?.[1];
            if (href && (!linkedGuild || linkedGuild === guildId))
              candidates.push(href);
          });
      });
    document
      .querySelectorAll<HTMLAnchorElement>(
        'main a[href], [data-public-nav] a[href], #public-navigation-drawer a[href], #cloudtix-workspace-navigation a[href], #cloudtix-admin-navigation a[href], [data-cloudy-tour="account"] a[href]',
      )
      .forEach((link) => {
        if (
          !eligible(link) ||
          link.hasAttribute("download") ||
          (link.target && link.target !== "_self")
        )
          return;
        const href = localNavigationHref(link.getAttribute("href") || "");
        const linkedGuild = href?.match(
          /^\/dashboard\/guild\/(\d{15,22})(?:\/|$)/,
        )?.[1];
        if (href && (!linkedGuild || linkedGuild === guildId))
          candidates.push(href);
      });
  }
  const result: CloudyDestination[] = [];
  for (const href of candidates) {
    const area = helpForPage(href);
    if (!area.path || area.id === "other") continue;
    const tab = CLOUDY_ADMIN_NAVIGATION_TABS.find(
      (target) => target.href === href,
    );
    if (tab && !allowedAdminTabs.has(tab.tab)) continue;
    const expected = area.path.replace("{guildId}", guildId || "");
    if (href !== expected || !cloudyRouteAllowed(href)) continue;
    if (!result.some((item) => item.id === area.id))
      result.push({ id: area.id, title: area.title, href });
  }
  for (const guild of cloudyVisibleGuilds()) {
    result.push({
      id: `guild:${guild.id}`,
      title: [guild.name, guild.name],
      href: `/dashboard/guild/${guild.id}`,
    });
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
    behavior: matchMedia(WEBSITE_REDUCED_MOTION_QUERY).matches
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
