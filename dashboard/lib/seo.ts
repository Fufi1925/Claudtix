import type { Metadata } from "next";
import { BRAND, brandAsset } from "@/lib/brand";
import type { LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";

export const NO_INDEX: Metadata["robots"] = {
  index: false,
  follow: false,
  googleBot: { index: false, follow: false, noimageindex: true },
};

export const PUBLIC_ROBOTS: Metadata["robots"] = {
  index: true,
  follow: true,
  googleBot: {
    index: true,
    follow: true,
    "max-image-preview": "large",
    "max-snippet": -1,
    "max-video-preview": -1,
  },
};

/** Public descriptions only. No account, server or live statistics enter SEO. */
export function publicPageStructuredData(page: LinkPreviewPage) {
  if (page.protected) return null;
  const origin = websiteOrigin();
  const home = new URL("/", origin).href;
  const organizationId = `${home}#organization`;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: BRAND,
      url: home,
      logo: {
        "@type": "ImageObject",
        url: new URL(brandAsset("icon-512.png"), origin).href,
        width: 512,
        height: 512,
      },
    },
    {
      "@type": "WebSite",
      "@id": `${home}#website`,
      name: BRAND,
      url: home,
      description:
        "Discord-Bot und Dashboard für Tickets, Moderation und Community-Verwaltung.",
      inLanguage: ["de", "en"],
      publisher: { "@id": organizationId },
    },
  ];
  if (page.path !== "/") {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: BRAND, item: home },
        {
          "@type": "ListItem",
          position: 2,
          name: page.label,
          item: new URL(page.path, origin).href,
        },
      ],
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** Keep JSON inside its script even if a future public label contains HTML. */
export function serializeStructuredData(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}
