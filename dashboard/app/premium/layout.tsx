import type { Metadata, ResolvingMetadata, Viewport } from "next";
import { BRAND } from "@/lib/brand";
import {
  PREMIUM_PREVIEW_ALT,
  PREMIUM_PREVIEW_DESCRIPTION,
  PREMIUM_PREVIEW_TITLE,
  PREMIUM_PREVIEW_VERSION,
} from "@/lib/premium-preview";
import { websiteOrigin } from "@/lib/website";

const origin = websiteOrigin();
const pageUrl = new URL("/premium", origin).href;
const imageUrl = new URL(
  `/premium/opengraph-image?v=${PREMIUM_PREVIEW_VERSION}`,
  origin,
).href;

// Server-rendered metadata also reaches crawlers that do not execute the
// client page or have a Discord/dashboard session.
const premiumMetadata: Metadata = {
  title: { absolute: PREMIUM_PREVIEW_TITLE },
  description: PREMIUM_PREVIEW_DESCRIPTION,
  applicationName: BRAND,
  alternates: { canonical: pageUrl },
  keywords: ["CloudTIX Premium", "Discord Bot", "Ticket-KI", "Discord Backups"],
  robots: { index: true, follow: true },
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

export async function generateMetadata(
  _props: unknown,
  parent: ResolvingMetadata,
): Promise<Metadata> {
  const inheritedIcons = (await parent).icons;
  return {
    ...premiumMetadata,
    // Next's descriptor support emits this custom rel in the server-rendered
    // <head>. Keep the inherited brand icons alongside the discovery link.
    icons: {
      icon: inheritedIcons?.icon || [],
      shortcut: inheritedIcons?.shortcut || [],
      apple: inheritedIcons?.apple || [],
      other: [
        ...(inheritedIcons?.other || []),
        {
          rel: "discord:component-embed",
          type: "application/json",
          url: new URL(
            `/premium/component-embed?v=${PREMIUM_PREVIEW_VERSION}`,
            origin,
          ).href,
        },
      ],
    },
  };
}

export const viewport: Viewport = { themeColor: "#b8b8b8" };

export default function PremiumLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
