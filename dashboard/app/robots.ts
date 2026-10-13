import type { MetadataRoute } from "next";
import { websiteOrigin } from "@/lib/website";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // Public data is needed to render commands, community and statistics.
      // API responses still carry noindex, even when fetching them is allowed.
      allow: [
        "/",
        "/api/bot/commands/",
        "/api/bot/bot/numbers",
        "/api/bot/bot/growth",
        "/api/bot/bot/featured-servers",
        "/api/status",
        "/api/bot/ideas$",
        "/api/bot/ideas?",
      ],
      disallow: "/api/",
    },
    sitemap: new URL("/sitemap.xml", websiteOrigin()).href,
  };
}
