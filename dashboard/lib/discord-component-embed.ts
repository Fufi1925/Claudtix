import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import "server-only";
import { unstable_cache } from "next/cache";

import { brandAsset } from "@/lib/brand";
import { SUPPORT_INVITE } from "@/lib/legal";
import { previewCardImagePath, type LinkPreviewPage } from "@/lib/link-previews";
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

// Only public link-preview numbers/branding are shared for 60 seconds.
// No sessions, guild settings, permission decisions or user data enter here.
// The backend URL is part of the key, so environments cannot share results.
const previewData = unstable_cache(async (api: string): Promise<PreviewData> => {
  const key = process.env.DASHBOARD_API_KEY;
  try {
    const response = await backendFetch(`${api}/bot/premium-preview`, {
      headers: key ? { Authorization: `Bearer ${key}` } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return {};
    const data = await response.json();
    return {
      guilds: data.guilds, users: data.users, command_uses: data.command_uses,
      application_id: data.application_id, support_url: data.support_url,
      emojis: data.emojis,
    };
  } catch {
    // The public preview still renders while the bot is restarting.
    return {};
  }
}, ["cloudtix-public-component-preview-v1"], { revalidate: 60 });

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

export async function pageComponentEmbed(
  page: LinkPreviewPage,
): Promise<string> {
  const data = await previewData(backendApiBaseUrl());
  const origin = websiteOrigin();
  const url = (path: string) => new URL(path, origin).href;
  const pageUrl = url(page.path);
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
  const fallbackIcons: Record<string, string> = {
    settings: "⚙️",
    plus: "➕",
    discord: "💬",
    book: "📖",
    edit: "✏️",
    members: "👥",
    servers: "🌐",
    statistics: "📊",
    gift: "🎁",
    lock: "🔒",
    mail: "✉️",
  };
  const buttons: LinkButton[] = page.buttons.map((action) => ({
    type: 2,
    style: 5,
    label: action.label,
    url:
      action.destination === "invite"
        ? invite
        : action.destination === "support"
          ? support
          : url(action.destination),
    emoji: custom(action.icon) || { name: fallbackIcons[action.icon] || "↗️" },
  }));
  let detail = `-# ${page.highlights.join(" · ")}`;
  if (page.stats === "bot") {
    detail = `${textEmoji("servers", "🌐")} **${count(data.guilds)}** Server · ${textEmoji("members", "👥")} **${count(data.users)}** Mitglieder\n${textEmoji("statistics", "📊")} **${count(data.command_uses)}** Befehlsnutzungen`;
  } else if (page.stats === "commands") {
    detail = `${textEmoji("statistics", "📊")} **${count(data.command_uses)}** Befehlsnutzungen · Suche nach Kategorie und Stichwort`;
  }
  const payload = {
    component: {
      type: 17,
      accent_color: parseInt(page.image.accent.slice(1), 16),
      components: [
        {
          type: 9,
          components: [
            {
              type: 10,
              content: `## [${page.title}](${pageUrl})`,
            },
            { type: 10, content: page.description },
            {
              type: 10,
              content: detail,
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
                url: url(previewCardImagePath(page)),
              },
              description: page.title,
            },
          ],
        },
        { type: 14, divider: true, spacing: 1 },
        { type: 1, components: buttons },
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
    for (const item of buttons) delete item.emoji;
    json = serialize();
  }
  if (Buffer.byteLength(json, "utf8") > 3000) {
    throw new Error("Discord component embed exceeds the 3,000-byte limit.");
  }
  return json;
}
