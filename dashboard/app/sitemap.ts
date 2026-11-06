import type { MetadataRoute } from "next";
import { LINK_PREVIEW_PAGES } from "@/lib/link-previews";
import { publicTeam } from "@/lib/public-team";
import { websiteOrigin } from "@/lib/website";
import { publicPageUrl, publicLanguageAlternates } from "@/lib/public-seo";

export const revalidate = 3600;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = websiteOrigin();
  const pages = LINK_PREVIEW_PAGES.filter(page => !page.protected).flatMap(page =>
    (["en", "de"] as const).map(language => ({
      url: publicPageUrl(page.path, language),
      alternates: { languages: publicLanguageAlternates(page.path) },
    })),
  );
  // Public team bios are not translated copies. Never invent modification dates.
  return [...pages, ...publicTeam().map(member => ({ url: new URL(`/team/${member.id}`, origin).href }))];
}
