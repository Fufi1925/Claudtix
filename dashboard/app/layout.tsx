/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                                                                  ║
 * ║   ░█▀▀░█▀█░█▀▄░█▀▀░█░█   ░█▀▄░█▀▀░█░█░█▀▀                     ║
 * ║   ░█░░░█░█░█░█░█▀▀░▄▀▄   ░█░█░█▀▀░▀▄▀░▀▀█                     ║
 * ║   ░▀▀▀░▀▀▀░▀▀░░▀▀▀░▀░▀   ░▀▀░░▀▀▀░░▀░░▀▀▀                     ║
 * ║                                                                  ║
 * ║           © 2026 CloudTIX Devs — All Rights Reserved               ║
 * ║                                                                  ║
 * ║   discord  ──  https://discord.gg/F3TedBAVZT                      ║
 * ║   website  ──  https://cloudtix.vercel.app                              ║
 * ║                                                                  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { BYPASS_COOKIE, maintenanceOn, readBypassToken } from "@/lib/maintenance";
import { MaintenanceAccessLease } from "@/components/maintenance-access-lease";
import type { Metadata, Viewport } from "next";
import { websiteOrigin } from "@/lib/website";
import { cookies, headers } from "next/headers";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { brandAsset, normalisiereMarke } from "@/lib/brand";
import "./globals.css";
import "@/components/cloudy/cloudy.css";
import "@/components/cloudy/cloudy-menu.css";
import "@/components/cloudy/cloudy-wardrobe.css";
import "@/components/cloudy/cloudy-chat.css";
import "@/components/cloudy/cloudy-motion.css";
import "@/components/cloudy/cloudy-guide.css";
import "./theme-palette.css";
import "@/components/season/christmas.css";
import "@/components/ui/interaction-motion.css";

import { Toaster } from "@/components/ui/sonner";
import { CoinsProvider } from "@/components/coins/coins-provider";
import { OutsideDesignPreview } from "@/components/outside-design-preview";
import { GlobalNavigation } from "@/components/global-navigation";
import { AuthProvider } from "@/components/auth-provider";
import { AccountAccentProvider } from "@/components/account-accent-provider";
import { WebsiteSeasonProvider } from "@/components/season/website-season-provider";
import { SeasonDock } from "@/components/season/season-dock";
import { CloudyProvider } from "@/components/cloudy/cloudy-provider";
import { GlobalPopups } from "@/components/global-popups";
import { ThemeToggle } from "@/components/theme-toggle";
import { PublicFooter } from "@/components/public-footer";
import { PublicWebsiteSurface } from "@/components/public-website-surface";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import { SUPPORT_INVITE } from "@/lib/legal";
import { BugReportButton } from "@/components/dashboard/bug-report-button";
import { pageComponentEmbed } from "@/lib/discord-component-embed";
import { previewBySlug } from "@/lib/link-previews";
import { linkPreviewMetadata } from "@/lib/link-preview-metadata";
import {
  NO_INDEX,
  publicPageStructuredData,
  serializeStructuredData,
} from "@/lib/seo";

const brandName = normalisiereMarke(process.env.NEXT_PUBLIC_BRAND_NAME);
const footerEmail = process.env.FOOTER_EMAIL || "fufi1925@proton.me";

const baseMetadata: Metadata = {
  metadataBase: new URL(websiteOrigin()),
  // Der Name allein, kein Werbe-Anhaengsel. Frueher stand hier
  // „- Ultimate Discord Bot“ — eine erfundene Behauptung, die in
  // jedem Browser-Tab und in jedem Suchergebnis stand. Unterseiten
  // kriegen ihren eigenen Titel vorangestellt.
  title: {
    default: brandName,
    template: `%s · ${brandName}`,
  },
  description:
    "Discord-Bot und Dashboard für Tickets, Moderation und Community-Verwaltung.",
  applicationName: brandName,
  robots: NO_INDEX,
  verification: process.env.GOOGLE_SITE_VERIFICATION?.trim()
    ? { google: process.env.GOOGLE_SITE_VERIFICATION.trim() }
    : undefined,
  icons: {
    icon: [
      { url: brandAsset("favicon-16.png"), sizes: "16x16", type: "image/png" },
      { url: brandAsset("favicon-32.png"), sizes: "32x32", type: "image/png" },
      { url: brandAsset("icon-192.png"), sizes: "192x192", type: "image/png" },
      { url: brandAsset("icon-512.png"), sizes: "512x512", type: "image/png" },
    ],
    shortcut: brandAsset("favicon.ico"),
    apple: brandAsset("apple-touch-icon.png"),
  },
};

export async function generateMetadata(): Promise<Metadata> {
  if (maintenanceOn() && !readBypassToken((await cookies()).get(BYPASS_COOKIE)?.value)) return { ...baseMetadata, title: "Wartung · CloudTIX", robots: NO_INDEX };
  const page = previewBySlug((await headers()).get("x-cloudtix-public-page") || "");
  return page
    ? { ...baseMetadata, ...linkPreviewMetadata(page, await websiteLanguage()) }
    : baseMetadata;
}

/**
 * Without this a phone renders the page at roughly 980px and then zooms
 * out to fit, which is why everything was tiny and every tap landed
 * next to the thing it was aimed at. Next only emits the tag when a
 * viewport export exists.
 *
 * maximumScale is deliberately not set: capping zoom locks out anybody
 * who needs to enlarge text.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0a0c",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jar = await cookies();
  const maintenance = maintenanceOn();
  const access = maintenance ? readBypassToken(jar.get(BYPASS_COOKIE)?.value) : null;
  const locked = maintenance && !access;
  const language = await websiteLanguage();
  const previewPage = locked ? undefined : previewBySlug(
    (await headers()).get("x-cloudtix-public-page") || "",
  );
  const preview = previewPage ? await pageComponentEmbed(previewPage) : null;
  const structuredData = previewPage
    ? publicPageStructuredData(previewPage, language)
    : null;
  return (
    <html
      lang={language}
      data-theme="dark"
      data-admin-accent="white"
      suppressHydrationWarning
    >
      <head>
        {structuredData && (
          <script
            id="cloudtix-structured-data"
            type="application/ld+json"
            dangerouslySetInnerHTML={{
              __html: serializeStructuredData(structuredData),
            }}
          />
        )}
        {preview && (
          <script
            id="discord:component-embed"
            type="application/json"
            dangerouslySetInnerHTML={{ __html: preview }}
          />
        )}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('dashboard-theme');var v=t==='light'?'light':'dark';document.documentElement.dataset.theme=v;document.documentElement.style.colorScheme=v}catch(e){}})();`,
          }}
        />
      </head>
      <body className="font-sans antialiased text-slate-200">
        {locked ? <LanguageProvider initialLanguage={language}><PublicWebsiteSurface maintenance>{children}</PublicWebsiteSurface></LanguageProvider> : <>
        {maintenance && access && <MaintenanceAccessLease remainingMs={Math.max(0, access.expiresAt - Date.now())} />}
        <div id="cloudtix-cloudy-root" data-no-translate />
        <AuthProvider>
          <WebsiteSeasonProvider>
          <AccountAccentProvider>
            <LanguageProvider initialLanguage={language}>
              <CloudyProvider>
                <CoinsProvider>
                  <OutsideDesignPreview><GlobalNavigation /></OutsideDesignPreview>
                  <PublicWebsiteSurface>
                    {children}
                    <OutsideDesignPreview>
                      <PublicFooter supportInvite={SUPPORT_INVITE} email={footerEmail} />
                    </OutsideDesignPreview>
                  </PublicWebsiteSurface>
                  <Toaster position="top-center" closeButton />
                  {/* Globale Hinweise bleiben während der wichtigen
                  Login-Erfolgsanzeige geschlossen. Erst nach der Weiterleitung
                  ins Dashboard dürfen Cookie-, Premium- und Supportdialoge
                  erscheinen. Innerhalb des AuthProviders, weil sie die Sitzung
                  des angemeldeten Discord-Kontos benötigen. */}
                  <OutsideDesignPreview>
                    <GlobalPopups />
                    <ThemeToggle />
                    <SeasonDock />
                    <BugReportButton supportInvite={SUPPORT_INVITE} />
                  </OutsideDesignPreview>
                </CoinsProvider>
              </CloudyProvider>
            </LanguageProvider>
          </AccountAccentProvider>
          </WebsiteSeasonProvider>
        </AuthProvider>
        </>}
      </body>
    </html>
  );
}
