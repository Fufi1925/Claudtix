import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { previewImagePath, type LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";
import { NO_INDEX, PUBLIC_ROBOTS } from "@/lib/seo";

export function linkPreviewMetadata(page: LinkPreviewPage): Metadata {
  const origin = websiteOrigin();
  const url = new URL(page.path, origin).href;
  const image = new URL(previewImagePath(page), origin).href;
  return {
    title: { absolute: page.title },
    description: page.description,
    applicationName: BRAND,
    keywords: [BRAND, page.label, ...page.highlights],
    alternates: { canonical: url },
    robots: page.protected ? NO_INDEX : PUBLIC_ROBOTS,
    openGraph: {
      type: "website",
      locale: "de_DE",
      siteName: BRAND,
      title: page.title,
      description: page.description,
      url,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: `${page.title} – ${page.description}`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: page.title,
      description: page.description,
      images: [{ url: image, alt: page.title }],
    },
  };
}
