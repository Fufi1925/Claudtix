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
  if (typeof document !== "undefined") {
    document
      .querySelectorAll<HTMLAnchorElement>(
        'main a[href], #cloudtix-workspace-navigation a[href], #cloudtix-admin-navigation a[href], [data-cloudy-tour="account"] a[href]',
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
        if (!href.startsWith("/") || href.startsWith("//")) return;
        const linkedGuild = href.match(
          /^\/dashboard\/guild\/(\d+)(?:\/|$)/,
        )?.[1];
        if (linkedGuild && linkedGuild !== guildId) return;
        candidates.push(canonical(href));
      });
  }
  const result: CloudyDestination[] = [];
  const currentContext = cloudyPageContext(path);
  const currentHelp = helpForPage(currentContext);
  if (currentContext.includes("#") && currentHelp.path.includes("#")) {
    result.push({
      id: currentHelp.id,
      title: currentHelp.title,
      href: currentContext,
    });
  }
  for (const href of candidates) {
    const area = helpForPage(href);
    if (!area.path || area.id === "other") continue;
    const expected = canonical(area.path.replace("{guildId}", guildId || ""));
    const aliases =
      (area.id === "account" && href === "/account") ||
      (area.id === "premium" && /\/premium$/.test(href)) ||
      (area.id === "admin" && href.startsWith("/dashboard/admin"));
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
