import type { MetadataRoute } from "next";
import { LINK_PREVIEW_PAGES } from "@/lib/link-previews";
import { publicTeam } from "@/lib/public-team";
import { websiteOrigin } from "@/lib/website";

export const revalidate = 3600;

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = websiteOrigin();
  const paths = new Set([
    ...LINK_PREVIEW_PAGES.filter((page) => !page.protected).map(
      (page) => page.path,
    ),
    ...publicTeam().map((member) => `/team/${member.id}`),
  ]);
  // Do not invent modification dates by marking every request as an update.
  return Array.from(paths, (path) => ({ url: new URL(path, origin).href }));
}
