"use client";

import Link from "next/link";
import { ArrowRight, Upload } from "lucide-react";
import { usePathname } from "next/navigation";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { MonochromeFeature, MonochromeFeatureMark } from "./monochrome-feature";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { GUILD_TAB_DETAILS } from "@/lib/dashboard-tab-details";
import {
  DashboardTabFrame,
  DashboardPrimaryAction,
} from "./dashboard-page-header";

export function GuildTabFrame({
  guildId,
  children,
}: {
  guildId: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { language } = useLanguage();
  const en = language === "en";
  const route =
    pathname.split(`/dashboard/guild/${guildId}`)[1]?.replace(/^\//, "") || "";
  const details = GUILD_TAB_DETAILS[route];
  // Die Übersicht bringt ihre eigene Begrüßung mit.
  if (route === "") return isMonochromeGuild(guildId) ? <>{children}</> : <div data-user-tab="">{children}</div>;
  // Diese Seiten beginnen wie die Übersicht mit einem eigenen Himmel.
  if (!details || (["setup", "settings", "design", "jail", "honeypot", "booster", "tracking", "vanityroles", "notify", "custom-bot", "server-stats", "autorole", "reactionroles", "antinuke", "automod"].includes(route) && !isMonochromeGuild(guildId))) return <div data-user-tab={route}>{children}</div>;
  const root = `/dashboard/guild/${guildId}`;
  const navigationAction =
    route === "templates"
      ? {
          href: `${root}/template-upload`,
          label: en ? "Upload template" : "Vorlage hochladen",
          icon: Upload,
        }
      : route === "leveling/leaderboard"
        ? {
            href: `${root}/leveling`,
            label: en ? "Set up leveling" : "Level-System einstellen",
            icon: ArrowRight,
          }
        : null;
  const content = (
    <DashboardTabFrame
      key={pathname}
      title={details[0]}
      description={en && details[2] ? details[2] : details[1]}
      decoration={
        isMonochromeGuild(guildId) ? (
          <MonochromeFeatureMark route={route} />
        ) : undefined
      }
    >
      {navigationAction && (
        <DashboardPrimaryAction priority={0}>
          <Link href={navigationAction.href}>
            <navigationAction.icon size={16} />
            {navigationAction.label}
          </Link>
        </DashboardPrimaryAction>
      )}
      {children}
    </DashboardTabFrame>
  );
  return isMonochromeGuild(guildId) ? (
    <div data-user-tab={route}><MonochromeFeature route={route}>{content}</MonochromeFeature></div>
  ) : (
    <div data-user-tab={route}>{content}</div>
  );
}
