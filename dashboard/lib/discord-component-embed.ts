import "server-only";
import { unstable_cache } from "next/cache";

import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { SUPPORT_INVITE } from "@/lib/legal";
import { LINK_PREVIEW_CARDS, type CardStats } from "@/lib/link-preview-cards";
import { previewCardImagePath, type LinkPreviewPage } from "@/lib/link-previews";
import { publicTeam } from "@/lib/public-team";
import { websiteOrigin } from "@/lib/website";

const EMOJI = /^<(a?):([A-Za-z0-9_]{1,32}):(\d{17,20})>$/;
const MAX_BYTES = 3000;

async function backendJson(api: string, path: string): Promise<any> {
  const key = process.env.DASHBOARD_API_KEY;
  const response = await backendFetch(`${api}${path}`, {
    headers: key ? { Authorization: `Bearer ${key}` } : {},
    cache: "no-store",
    signal: AbortSignal.timeout(4000),
  });
  if (!response.ok) throw new Error(`Preview data unavailable: ${response.status}`);
  return response.json();
}

// Only public numbers and branding are shared between visitors. No sessions,
// guild settings, permission decisions or user data enter here. The backend URL
// is part of the key. A failed request throws and is never cached: the last good
// answer stays in use, and the next card tries again.
const application = unstable_cache(async (api: string) => {
  const data = await backendJson(api, "/bot/premium-preview");
  return { id: data.application_id as string | null, support: data.support_url as string | undefined, uses: data.command_uses as number | null };
}, ["cloudtix-card-application-v2"], { revalidate: 300 });

const monoEmojis = unstable_cache(async (api: string): Promise<Record<string, string>> => {
  const { emojis } = await backendJson(api, "/bot/cloudtix-emojis");
  const codes = emojis
    .filter((entry: any) => entry.key.startsWith("mono_") && !entry.retired && EMOJI.test(entry.discord_code || ""))
    .map((entry: any) => [entry.key.slice(5), entry.discord_code]);
  if (!codes.length) throw new Error("Emoji pack is not ready yet");
  return Object.fromEntries(codes);
}, ["cloudtix-card-emojis-v2"], { revalidate: 3600 });

type Stat = [emoji: string, text: string];
const valid = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const count = (value: unknown, one: string, many = `${one}s`): string | null => valid(value)
  ? `**${new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value)}** ${value === 1 ? one : many}`
  : null;

/** Missing numbers are left out; a card never shows placeholders. */
async function readStats(api: string, kind: CardStats): Promise<Stat[]> {
  const rows: [string, string | null][] = [];
  if (kind === "home" || kind === "features") {
    const data = await backendJson(api, "/bot/numbers");
    if (kind === "home") rows.push(["server", count(data.guilds, "server")], ["members", count(data.users, "member")]);
    else rows.push(["command", count(data.slash_commands, "slash command")], ["code", count(data.prefix_commands, "prefix command")]);
  } else if (kind === "status") {
    const latency = Math.round((await backendJson(api, "/bot/numbers")).latency_ms);
    // Discord keeps cards for a while, so the line says when it was measured.
    if (valid(latency)) rows.push(["performance", `**${latency} ms** to Discord, measured <t:${Math.floor(Date.now() / 1000)}:R>`]);
  } else if (kind === "growth" || kind === "dashboard") {
    const data = await backendJson(api, "/bot/growth");
    if (kind === "dashboard") rows.push(["edit", count(data.metrics?.panel_actions, "dashboard action")]);
    else {
      const first = data.history?.[0];
      const servers = count(data.metrics?.servers - first?.servers, "server");
      const users = count(data.metrics?.users - first?.users, "member");
      if (servers && users) rows.push(["up", `${servers.replace("**", "**+")} and ${users.replace("**", "**+")} since <t:${first.captured_at}:D>`]);
    }
  } else if (kind === "commands" || kind === "music" || kind === "moderation") {
    const data = await backendJson(api, "/commands");
    const list: { category: string; uses: number }[] = data.commands;
    if (kind === "commands") {
      rows.push(["command", count(list.length, "command")], ["category", count(new Set(list.map((row) => row.category)).size, "category", "categories")]);
      rows.push(["performance", count((await application(api).catch(() => null))?.uses, "use")]);
    } else {
      // The bot reports its categories in German.
      const own = list.filter((row) => (kind === "music" ? ["Musik"] : ["Moderation", "Schutz"]).includes(row.category));
      rows.push([kind === "music" ? "command" : "gavel", count(own.length, kind === "music" ? "music command" : "moderation and protection command")]);
      if (kind === "music") rows.push(["play", count(own.reduce((sum, row) => sum + row.uses, 0), "use in 30 days", "uses in 30 days")]);
    }
  } else if (kind === "honeypot") {
    const data = await backendJson(api, "/honeypot/live-stats");
    rows.push(["ban", count(data.total_moderations, "account caught", "accounts caught")]);
  } else {
    if (kind === "team") rows.push(["members", count(publicTeam().length, "team member")]);
    const open = (await backendJson(api, "/webapply/roles")).roles.filter((role: any) => role.open).map((role: any) => String(role.label));
    if (kind === "team") rows.push(["application_new", count(open.length, "open role")]);
    else if (open.length) rows.push(["application_new", `Open now: ${open.join(", ").slice(0, 160)}`]);
  }
  return rows.filter((row): row is Stat => row[1] !== null);
}

const cardStats = unstable_cache(readStats, ["cloudtix-card-stats-v2"], { revalidate: 300 });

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

export async function pageComponentEmbed(page: LinkPreviewPage): Promise<string> {
  const card = LINK_PREVIEW_CARDS[page.slug];
  const api = backendApiBaseUrl();
  const [app, emojis, stats] = await Promise.all([
    application(api).catch(() => ({ id: null, support: undefined })),
    monoEmojis(api).catch((): Record<string, string> => ({})),
    // The response time is always measured for this very card.
    !card.stats ? [] : (card.stats === "status" ? readStats(api, "status") : cardStats(api, card.stats)).catch((): Stat[] => []),
  ]);
  const url = (path: string) => new URL(path, websiteOrigin()).href;
  const support = publicUrl(app.support, SUPPORT_INVITE);
  const applicationId = [
    app.id,
    process.env.UNIVERSITY_DISCORD_CLIENT_ID,
    process.env.MAIN_BOT_CLIENT_ID,
    process.env.DISCORD_CLIENT_ID,
    process.env.NEXT_PUBLIC_DISCORD_CLIENT_ID,
  ].find((id) => /^\d{17,20}$/.test(id || ""));
  const invite = applicationId
    ? `https://discord.com/oauth2/authorize?client_id=${applicationId}&permissions=8&scope=bot%20applications.commands`
    : support;

  const build = (withButtonEmojis: boolean) => {
    const line = (emoji: string, text: string) => emojis[emoji] ? `${emojis[emoji]} ${text}` : text;
    const text = (content: string) => ({ type: 10, content });
    const payload = {
      component: {
        type: 17,
        accent_color: parseInt(page.accent.slice(1), 16),
        components: [
          { type: 12, items: [{ media: { url: url(previewCardImagePath(page)) }, description: card.title }] },
          text(`## ${line(card.emoji, card.title)}\n${card.text}`),
          text(card.points.map(([emoji, point]) => line(emoji, point)).join("\n")),
          ...(stats.length ? [{ type: 14, divider: true, spacing: 1 }, text(stats.map(([emoji, stat]) => line(emoji, stat)).join(" · "))] : []),
          {
            type: 1,
            components: card.buttons.map(([label, destination, emoji]) => {
              const match = withButtonEmojis ? EMOJI.exec(emojis[emoji] || "") : null;
              return {
                type: 2, style: 5, label,
                url: destination === "invite" ? invite : destination === "support" ? support : url(destination),
                ...(match ? { emoji: { id: match[3], name: match[2], animated: Boolean(match[1]) } } : {}),
              };
            }),
          },
        ],
      },
    };
    // Escape HTML-sensitive characters before measuring. Discord counts the
    // full escape sequences toward its limit for inline scripts.
    return JSON.stringify(payload)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  };
  let json = build(true);
  if (Buffer.byteLength(json, "utf8") > MAX_BYTES) json = build(false);
  if (Buffer.byteLength(json, "utf8") > MAX_BYTES) {
    throw new Error(`Discord component embed for ${page.path} exceeds ${MAX_BYTES} bytes.`);
  }
  return json;
}
