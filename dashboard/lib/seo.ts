import type { Metadata } from "next";
import { BRAND, brandAsset } from "@/lib/brand";
import type { LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";
import { publicPageCopy, publicPageUrl, type PublicLanguage } from "@/lib/public-seo";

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
export function publicPageStructuredData(page: LinkPreviewPage, language: PublicLanguage = "en") {
  if (page.protected) return null;
  const origin = websiteOrigin();
  const home = new URL("/", origin).href;
  const copy = publicPageCopy(page, language);
  const pageUrl = publicPageUrl(page.path, language);
  const organizationId = `${home}#organization`;
  const graph: Record<string, unknown>[] = [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: BRAND,
      alternateName: "CloudTIX Bot",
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
      alternateName: "CloudTIX Bot",
      url: home,
      description: language === "de"
        ? "Discord-Bot und Dashboard für Tickets, Moderation, Musik und Teamverwaltung."
        : "Discord bot and dashboard for tickets, moderation, music and team management.",
      inLanguage: ["de", "en"],
      publisher: { "@id": organizationId },
    },
  ];
  graph.push({
    "@type": "Service", "@id": `${home}#discord-bot`, name: "CloudTIX Bot",
    serviceType: "Discord bot", url: home, provider: { "@id": organizationId },
  }, {
    "@type": "WebPage", "@id": `${pageUrl}#webpage`, url: pageUrl,
    name: copy.title, description: copy.description, inLanguage: language,
    isPartOf: { "@id": `${home}#website` }, about: { "@id": `${home}#discord-bot` },
  });
  if (page.path !== "/") {
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: BRAND, item: publicPageUrl("/", language) },
        ...(page.path.startsWith("/features/") ? [{
          "@type": "ListItem", position: 2, name: language === "de" ? "Funktionen" : "Features", item: publicPageUrl("/features", language),
        }] : []),
        {
          "@type": "ListItem",
          position: page.path.startsWith("/features/") ? 3 : 2,
          name: copy.label,
          item: pageUrl,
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
