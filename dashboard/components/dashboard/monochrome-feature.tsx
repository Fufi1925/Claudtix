"use client";
import React, { useEffect, useRef } from "react";
import {
  Activity,
  AudioLines,
  Blocks,
  Command,
  FileText,
  MessageSquare,
  Settings2,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/LanguageContext";
const groups: [string[], string, string, typeof Activity][] = [
  [
    [
      "automod",
      "antinuke",
      "emergency",
      "jail",
      "nightmode",
      "honeypot",
      "verification",
      "admin-dashboard",
      "appeals",
      "review",
    ],
    "Sicherheit",
    "Security",
    ShieldCheck,
  ],
  [["tickets", "supportqueue", "applications"], "Support", "Support", Ticket],
  [
    [
      "welcome",
      "leave",
      "joindm",
      "compose",
      "sticky",
      "notify",
      "anonchat",
      "autoresponder",
    ],
    "Nachrichten",
    "Messages",
    MessageSquare,
  ],
  [
    ["shifts", "activity-check", "teamlist", "teamupdate", "ai-chat"],
    "Dein Team",
    "Your team",
    Users,
  ],
  [["j2c", "invcrole", "music", "voice-stats"], "Sprachkanäle", "Voice", AudioLines],
  [
    ["logging", "botlogs", "tracking", "invites", "server-stats"],
    "Einblicke",
    "Insights",
    Activity,
  ],
  [
    [
      "custom-commands",
      "autoreact",
      "autorole",
      "reactionroles",
      "customroles",
      "vanityroles",
      "nickname",
      "noprefix",
    ],
    "Automatisierung",
    "Automation",
    Command,
  ],
  [
    ["templates", "template-upload", "backup"],
    "Bibliothek",
    "Library",
    FileText,
  ],
  [
    [
      "setup",
      "settings",
      "design",
      "dashboard-access",
      "custom-bot",
      "premium",
    ],
    "Einstellungen",
    "Settings",
    Settings2,
  ],
];
export function MonochromeFeatureMark({ route }: { route: string }) {
  const { language } = useLanguage();
  const group = groups.find(([routes]) => routes.includes(route.split("/")[0]));
  const Icon = group?.[3] || Blocks;
  return (
    <div className="mono-feature-mark" aria-hidden="true">
      <span>
        <Icon size={23} />
      </span>
      <i />
      <small data-no-translate>
        {group?.[language === "de" ? 1 : 2] ||
          (language === "de" ? "Community" : "Community")}
      </small>
    </div>
  );
}
export function MonochromeFeature({
  children,
  route,
}: {
  children: React.ReactNode;
  route: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node) return;
    // Annotate existing React-owned panels; never move controls or replace their handlers.
    const scan = () =>
      node
        .querySelectorAll<HTMLElement>(
          '.cloudtix-workspace-card,.cloudtix-security-card,.cloudtix-settings-card,.glass,section[class*="card"],section[class*="Card"]',
        )
        .forEach((el) => {
          if (
            el.closest(
              '[data-theme-fixed="dark"],[data-theme-fixed="light"],[data-studio-panel]',
            )
          )
            return;
          el.dataset.studioPanel = "";
        });
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(node, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [route]);
  return (
    <div ref={root} className="mono-feature" data-studio-route={route}>
      {children}
    </div>
  );
}
