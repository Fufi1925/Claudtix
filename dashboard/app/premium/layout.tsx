import type { Metadata, Viewport } from "next";
import { BRAND } from "@/lib/brand";
import {
  PREMIUM_PREVIEW_ALT,
  PREMIUM_PREVIEW_DESCRIPTION,
  PREMIUM_PREVIEW_TITLE,
  PREMIUM_PREVIEW_VERSION,
} from "@/lib/premium-preview";
import { websiteOrigin } from "@/lib/website";
import { PUBLIC_ROBOTS } from "@/lib/seo";

const origin = websiteOrigin();
const pageUrl = new URL("/premium", origin).href;
const imageUrl = new URL(
  `/premium/opengraph-image?v=${PREMIUM_PREVIEW_VERSION}`,
  origin,
).href;

// Server-rendered metadata also reaches crawlers that do not execute the
// client page or have a Discord/dashboard session.
export const metadata: Metadata = {
  title: { absolute: PREMIUM_PREVIEW_TITLE },
  description: PREMIUM_PREVIEW_DESCRIPTION,
  applicationName: BRAND,
  alternates: { canonical: pageUrl },
  keywords: ["CloudTIX Premium", "Discord Bot", "Ticket-KI", "Discord Backups"],
  robots: PUBLIC_ROBOTS,
  openGraph: {
    type: "website",
    locale: "de_DE",
    url: pageUrl,
    siteName: BRAND,
    title: PREMIUM_PREVIEW_TITLE,
    description: PREMIUM_PREVIEW_DESCRIPTION,
    images: [
      { url: imageUrl, width: 1200, height: 630, alt: PREMIUM_PREVIEW_ALT },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: PREMIUM_PREVIEW_TITLE,
    description: PREMIUM_PREVIEW_DESCRIPTION,
    images: [{ url: imageUrl, alt: PREMIUM_PREVIEW_ALT }],
  },
};

export const viewport: Viewport = { themeColor: "#b8b8b8" };

export default function PremiumLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
