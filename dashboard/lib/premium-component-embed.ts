import "server-only";

import { brandAsset } from "@/lib/brand";
import { SUPPORT_INVITE } from "@/lib/legal";
import {
  PREMIUM_PREVIEW_DESCRIPTION,
  PREMIUM_PREVIEW_TITLE,
  PREMIUM_PREVIEW_VERSION,
} from "@/lib/premium-preview";
import { websiteOrigin } from "@/lib/website";

type PreviewData = {
  guilds?: number;
  users?: number;
  command_uses?: number | null;
  application_id?: string | null;
  support_url?: string;
  emojis?: Record<string, string>;
};

type LinkButton = {
  type: number;
  style: number;
  label: string;
  url: string;
  emoji?: { name: string; id?: string; animated?: boolean };
};

async function previewData(): Promise<PreviewData> {
  const api = (
    process.env.API_BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || 8080}/api/v1`
  ).replace(/\/$/, "");
  const key = process.env.DASHBOARD_API_KEY;
  try {
    const response = await fetch(`${api}/bot/premium-preview`, {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return {};
    return await response.json();
  } catch {
    // The public preview still renders while the bot is restarting.
    return {};
  }
}

function publicUrl(value: string | undefined, fallback: string): string {
  try {
    const url = new URL(value || "");
    return url.protocol === "https:" && !url.username && !url.password
      ? url.href
      : fallback;
  } catch {
    return fallback;
  }
}

export async function premiumComponentEmbed(): Promise<string> {
  const data = await previewData();
  const origin = websiteOrigin();
  const url = (path: string) => new URL(path, origin).href;
  const premiumUrl = url("/premium");
  const support = publicUrl(data.support_url, SUPPORT_INVITE);
  const candidates = [
    data.application_id,
    process.env.UNIVERSITY_DISCORD_CLIENT_ID,
    process.env.MAIN_BOT_CLIENT_ID,
    process.env.DISCORD_CLIENT_ID,
    process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID,
  ];
  const applicationId = candidates.find((id) => /^\d{17,20}$/.test(id || ""));
  const invite = applicationId
    ? `https://discord.com/oauth2/authorize?client_id=${applicationId}&permissions=8&scope=bot%20applications.commands`
    : support;
  const custom = (key: string) => {
    const match = /^<(a?):([A-Za-z0-9_]{1,32}):(\d{17,20})>$/.exec(
      data.emojis?.[key] || "",
    );
    return match
      ? { id: match[3], name: match[2], animated: Boolean(match[1]) }
      : null;
  };
  const textEmoji = (key: string, fallback: string) =>
    custom(key) ? data.emojis![key] : fallback;
  const count = (value: number | null | undefined) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
      ? new Intl.NumberFormat("de-DE", {
          notation: "compact",
          maximumFractionDigits: 1,
        }).format(value)
      : "—";
  const button = (
    label: string,
    destination: string,
    key: string,
    fallback: string,
  ) => {
    const control: LinkButton = {
      type: 2,
      style: 5,
      label,
      url: destination,
      emoji: custom(key) || { name: fallback },
    };
    return { type: 1, components: [control] };
  };
  const buttons = [
    button("Dashboard öffnen", url("/dashboard"), "settings", "⚙️"),
    button("Zu Discord hinzufügen", invite, "plus", "➕"),
    button("Support-Server", support, "discord", "💬"),
  ];
  const payload = {
    component: {
      type: 17,
      accent_color: 0xb8b8b8,
      components: [
        {
          type: 9,
          components: [
            {
              type: 10,
              content: `## [${PREMIUM_PREVIEW_TITLE}](${premiumUrl})`,
            },
            { type: 10, content: PREMIUM_PREVIEW_DESCRIPTION },
            {
              type: 10,
              content: `${textEmoji("servers", "🌐")} **${count(data.guilds)}** Server　${textEmoji("members", "👥")} **${count(data.users)}** Mitglieder\n${textEmoji("statistics", "📊")} **${count(data.command_uses)}** Befehlsnutzungen`,
            },
          ],
          accessory: {
            type: 11,
            media: { url: url(brandAsset("icon-192.png")) },
            description: "CloudTIX-Logo",
          },
        },
        {
          type: 12,
          items: [
            {
              media: {
                url: url(
                  `/premium/opengraph-image?v=${PREMIUM_PREVIEW_VERSION}`,
                ),
              },
              description: "CloudTIX Premium für deine Server",
            },
          ],
        },
        { type: 14, divider: true, spacing: 1 },
        ...buttons,
      ],
    },
  };
  // Escape HTML-sensitive characters before measuring. Discord counts the
  // full escape sequences toward its 3,000-byte limit for inline scripts.
  const serialize = () =>
    JSON.stringify(payload)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  let json = serialize();
  if (Buffer.byteLength(json, "utf8") > 3000) {
    for (const row of buttons) {
      for (const item of row.components) delete item.emoji;
    }
    json = serialize();
  }
  if (Buffer.byteLength(json, "utf8") > 3000) {
    throw new Error(
      "Premium component embed exceeds Discord's 3,000-byte limit.",
    );
  }
  return json;
}
