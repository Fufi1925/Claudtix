import type { LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";
export type PublicLanguage = "de" | "en";
type PageCopy = { title: string; description: string; label: string };
const ENGLISH: Record<string, PageCopy> = {
  "/": { title: "CloudTIX – Discord Bot for Tickets, Moderation & Music", description: "Manage your Discord server with CloudTIX: tickets, AutoMod, verification, music, shifts and absences. Start for free and configure your bot in the dashboard.", label: "Discord bot" },
  "/docs": { title: "CloudTIX Docs – Discord Bot Setup & Guides", description: "Set up CloudTIX for your Discord server. Guides to tickets, verification, support waiting rooms, shifts, absences, team lists and Premium.", label: "Documentation" },
  "/commands": { title: "CloudTIX Commands – Discord Bot Command Reference", description: "Find current CloudTIX commands for moderation, music and server management. Search the command reference and check usage and permissions.", label: "Commands" },
  "/premium": { title: "CloudTIX Premium for Your Discord Servers", description: "Explore CloudTIX Premium, boost rewards, additional features and limits. See how Premium activation works for your Discord server.", label: "Premium" },
  "/status": { title: "CloudTIX Status – Bot & Website Availability", description: "Check CloudTIX bot and website availability, current service status and recorded incidents before troubleshooting your server.", label: "Status" },
  "/team": { title: "Meet the CloudTIX Team", description: "Meet the people behind CloudTIX, explore team profiles and find current opportunities to help the Discord bot community.", label: "Team" },
  "/growth": { title: "CloudTIX Growth & Development", description: "Explore current CloudTIX statistics, recorded historical measurements and the development of our Discord community.", label: "Growth" },
  "/ideas": { title: "CloudTIX Ideas & Suggestions", description: "Explore community suggestions for CloudTIX, vote for ideas and help shape the next Discord bot features.", label: "Ideas" },
  "/imprint": { title: "CloudTIX Legal Notice", description: "Who runs CloudTIX: provider, address, contact details and how to report illegal content.", label: "Legal notice" },
  "/privacy": { title: "CloudTIX Privacy Policy", description: "Which data CloudTIX stores, why, for how long and how to download or delete yours.", label: "Privacy" },
  "/terms": { title: "CloudTIX Terms of Service", description: "Read the terms for using the CloudTIX Discord bot, website and dashboard.", label: "Terms" },
  "/cookies": { title: "CloudTIX Cookie Policy", description: "Every cookie and browser storage entry on the CloudTIX website, with its purpose and lifetime.", label: "Cookies" },
  "/legal": { title: "CloudTIX Legal Information", description: "Legal notice, privacy policy, Terms of Service and cookie policy for CloudTIX, with one search across all documents.", label: "Legal" },
  "/honeypot/stats": { title: "CloudTIX Honeypot Statistics", description: "Public statistics for the CloudTIX honeypot protection system. Explore recorded detection activity and trends.", label: "Honeypot statistics" },
};
export function isLocalizedPublicPath(path: string): boolean {
  return Boolean(ENGLISH[path]) || /^\/features(?:\/(tickets|moderation|team|music))?$/.test(path);
}
export function publicPageCopy(page: LinkPreviewPage, language: PublicLanguage): PageCopy {
  const translated = language === "en" ? page.translations?.en || ENGLISH[page.path] : undefined;
  return translated || { title: page.title, description: page.description, label: page.label };
}
/** Each language has one URL. Tracking/auth query parameters never become canonicals. */
export function publicPageUrl(path: string, language: PublicLanguage = "en"): string {
  const url = new URL(path, websiteOrigin());
  url.search = "";
  url.hash = "";
  if (language === "de") url.searchParams.set("lang", "de");
  return url.href;
}
export function publicLanguageAlternates(path: string) {
  return { en: publicPageUrl(path, "en"), de: publicPageUrl(path, "de"), "x-default": publicPageUrl(path, "en") };
}
export function localizedPublicPath(path: string, language: PublicLanguage): string {
  const url = new URL(path, websiteOrigin());
  if (language === "de") url.searchParams.set("lang", "de");
  return `${url.pathname}${url.search}${url.hash}`;
}
