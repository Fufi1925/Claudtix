import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { previewImagePath, type LinkPreviewPage } from "@/lib/link-previews";
import { websiteOrigin } from "@/lib/website";
import { NO_INDEX, PUBLIC_ROBOTS } from "@/lib/seo";
import { publicPageCopy, publicPageUrl, publicLanguageAlternates, type PublicLanguage } from "@/lib/public-seo";

export function linkPreviewMetadata(page: LinkPreviewPage, language: PublicLanguage = "en"): Metadata {
  const origin = websiteOrigin();
  const url = publicPageUrl(page.path, language);
  const copy = publicPageCopy(page, language);
  const image = new URL(previewImagePath(page), origin).href;
  return {
    title: { absolute: copy.title },
    description: copy.description,
    applicationName: BRAND,
    alternates: { canonical: url, ...(!page.protected && !page.path.startsWith("/team/") ? { languages: publicLanguageAlternates(page.path) } : {}) },
    robots: page.protected || process.env.VERCEL_ENV === "preview" ? NO_INDEX : PUBLIC_ROBOTS,
    openGraph: {
      type: "website",
      locale: language === "de" ? "de_DE" : "en_GB",
      alternateLocale: [language === "de" ? "en_GB" : "de_DE"],
      siteName: BRAND,
      title: copy.title,
      description: copy.description,
      url,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: page.imageSlug ? BRAND : copy.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.description,
      images: [{ url: image, alt: page.imageSlug ? BRAND : copy.title }],
    },
  };
}
