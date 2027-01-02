/** Reads what the bot says about boosts and invites. Bots before version 2 send fewer details. */

export type Copy = (de: string, en: string) => string;
export type Person = Readonly<{ id: string; name: string | null; avatar: string | null }>;
export type BannerMode = "cloudtix" | "custom" | "none";
export type BannerImage = Readonly<{ digest: string; name: string; width: number; height: number }>;
export type BannerDraft = Readonly<{ mode: BannerMode; url: string; upload?: { data_url: string; name: string }; remove?: boolean }>;
export type CardSettings = Readonly<{
  message: string | null; title: string | null; color: string; footer: string; image: string; thumbnail: string;
  embed: boolean; ping: boolean; ping_role: string | null; autodel: number; banner: BannerDraft;
}>;
export type Target = Readonly<{ id: string; name: string | null; problem: string | null }>;
type Shared = Readonly<{
  /** False while the bot still runs the former version. */
  current: boolean; server: string; members: number; language: "de" | "en"; image: BannerImage | null; advertising: boolean; ownBannerAllowed: boolean;
  defaults: Readonly<Record<string, string>>; tokens: readonly string[]; historyDays: number; pingProblem: string | null;
  days: readonly number[]; month: number; since: number | null; lastError: { code: string; at: number } | null;
}>;
export type BoosterSettings = CardSettings & Readonly<{ channels: readonly string[]; roles: readonly string[]; remove_roles: boolean }>;
export type BoostEvent = Readonly<{ id: string; person: Person; kind: string; amount: number; at: number; status: string; error: string | null }>;
export type BoosterState = Shared & Readonly<{
  settings: BoosterSettings; channels: readonly Target[]; roles: readonly Target[]; count: number; level: number; next: number | null;
  boosters: ReadonlyArray<Person & { since: number | null }>; boostersTotal: number; events: readonly BoostEvent[]; ended: number;
}>;
export type InviteSettings = CardSettings & Readonly<{
  channel_id: string | null; log_bots: boolean; log_unknown: boolean; leave_enabled: boolean; leave_message: string | null; min_account_days: number;
}>;
export type JoinEvent = Readonly<{
  id: string; person: Person; inviter: Person | null; code: string | null; source: string; credit: string; at: number; leftAt: number | null;
  status: string; error: string | null;
}>;
export type Leader = Readonly<{ person: Person; total: number; fake: number; left: number; rejoin: number; net: number }>;
export type InviteState = Shared & Readonly<{
  settings: InviteSettings; channel: Target | null; canTrack: boolean; left: number; sources: Readonly<Record<string, number>>;
  events: readonly JoinEvent[]; leaders: readonly Leader[];
}>;

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const person = (value: any): Person => ({ id: String(value?.id || value?.user_id || ""), name: value?.name || null, avatar: value?.avatar || null });
const target = (value: any): Target => ({ id: String(value?.id || ""), name: value?.name || null, problem: value?.problem || (value?.missing ? "channel_missing" : null) });
const number = (value: unknown) => Number(value) || 0;

/** The former bot had no own wording for these cases, so the page explains them itself. */
export const BOOST_TEXT = { title: "Neuer Server-Boost", message: "{user.mention} hat den Server geboostet. Danke!\nBoosts: {server.boost_count}, {server.boost_level}" };
const BOOST_TOKENS = ["{user.mention}", "{user.name}", "{user.tag}", "{server.name}", "{server.boost_count}", "{server.boost_level}", "{server.member_count}"];

/** One message as the bot stores it. Without a banner for modules that have none. */
export const readCard = (raw: any): CardSettings => card(raw, { mode: "none" });

function card(raw: any, banner: any): CardSettings {
  return {
    message: raw?.message || null, title: typeof raw?.title === "string" ? raw.title : null, color: text(raw?.color), footer: text(raw?.footer),
    image: text(raw?.image), thumbnail: text(raw?.thumbnail), embed: raw?.embed !== false, ping: Boolean(raw?.ping),
    ping_role: raw?.ping_role ? String(raw.ping_role) : null, autodel: number(raw?.autodel),
    banner: { mode: ["cloudtix", "custom"].includes(banner?.mode) ? banner.mode : "none", url: text(banner?.url) },
  };
}

function shared(data: any, current: boolean): Shared {
  const image = data?.banner?.image;
  return {
    current, server: text(data?.server), members: number(data?.member_count), language: data?.language === "en" ? "en" : "de", advertising: data?.advertising !== false, ownBannerAllowed: data?.own_banner_allowed !== false,
    image: image?.digest ? { digest: String(image.digest), name: text(image.name), width: number(image.width), height: number(image.height) } : null,
    defaults: data?.defaults || BOOST_TEXT, tokens: list(data?.tokens).map(String), historyDays: number(data?.history_days),
    pingProblem: data?.ping_problem || null, days: list(data?.stats?.days).map(number), month: number(data?.stats?.month),
    since: number(data?.stats?.since) || null,
    lastError: data?.stats?.last_error?.code ? { code: String(data.stats.last_error.code), at: number(data.stats.last_error.at) } : null,
  };
}

export function readBooster(data: any): BoosterState {
  const current = number(data?.version) >= 2;
  const base = shared(data, current);
  return {
    ...base, tokens: current ? base.tokens : BOOST_TOKENS,
    settings: { ...card(data?.boost, data?.banner), channels: list(data?.boost?.channel).map(String), roles: list(data?.roles).map(String), remove_roles: data?.remove_roles !== false },
    channels: list(current ? data.channels : data?.boost?.channels_info).map(target), roles: list(data?.roles_info).map(target),
    count: number(data?.boost_count), level: number(data?.boost_level), next: number(data?.next_level) || null,
    boosters: list(data?.boosters).map((row) => ({ ...person(row), since: number(row.since) || null })),
    boostersTotal: number(data?.boosters_total) || list(data?.boosters).length, ended: number(data?.stats?.ended),
    events: list(data?.events).map((row) => ({ id: String(row.id), person: person(row.person), kind: text(row.kind), amount: number(row.amount) || 1, at: number(row.at), status: text(row.status), error: row.error || null })),
  };
}

export function readInviteLog(data: any): InviteState {
  const current = number(data?.version) >= 2;
  const channel = data?.channel_id ? String(data.channel_id) : null;
  return {
    ...shared(data, current),
    settings: {
      ...card(data?.card, data?.banner), channel_id: channel, log_bots: data?.log_bots !== false, log_unknown: data?.log_unknown !== false,
      leave_enabled: Boolean(data?.leave_enabled), leave_message: data?.leave_message || null, min_account_days: number(data?.min_account_days),
    },
    channel: channel ? target(data?.channel || { id: channel }) : null, canTrack: data?.can_track !== false, left: number(data?.stats?.left),
    sources: Object.fromEntries(Object.entries(data?.stats?.sources || {}).map(([key, value]) => [key, number(value)])),
    events: list(data?.events).map((row) => ({
      id: String(row.id), person: person(row.person), inviter: row.inviter ? person(row.inviter) : null, code: row.code || null, source: text(row.source),
      credit: text(row.credit), at: number(row.at), leftAt: number(row.left_at) || null, status: text(row.status), error: row.error || null,
    })),
    leaders: list(data?.leaders).map((row) => ({ person: person(row.person), total: number(row.total), fake: number(row.fake), left: number(row.left), rejoin: number(row.rejoin), net: number(row.net) })),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Keep only what differs from the saved settings. */
export function editDraft<T extends object>(draft: Partial<T>, saved: T, patch: Partial<T>): Partial<T> {
  const next: Partial<T> = { ...draft, ...patch };
  for (const key of Object.keys(next) as (keyof T)[]) if (same(next[key], saved[key])) delete next[key];
  return next;
}

/** One pass, as in the bot. Unknown placeholders stay visible so a typo is noticed. */
export function fillTokens(value: string, values: Readonly<Record<string, string>>): string {
  return value.replace(/\{[a-z]+\.[a-z_]+\}/g, (token) => values[token] ?? token);
}

/** What is wrong and what helps. Codes come from bot/utils/community_cards.py and boost_service.py. */
export function eventProblem(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "channel_missing": return t("Der Kanal wurde gelöscht. Wähle einen anderen.", "The channel was deleted. Choose another one.");
    case "channel_hidden": return t("Der Bot sieht den Kanal nicht. Gib ihm „Kanal ansehen“.", "The bot cannot see the channel. Allow “View Channel”.");
    case "channel_silent": case "forbidden": return t("Der Bot darf dort nicht schreiben. Gib ihm „Nachrichten senden“.", "The bot cannot write there. Allow “Send Messages”.");
    case "channel_files": return t("Der Bot darf dort keine Dateien anhängen. Die Nachricht kommt ohne dein Banner an.", "The bot cannot attach files there. The message arrives without your banner.");
    case "role_missing": return t("Eine Belohnungs-Rolle wurde gelöscht.", "A reward role was deleted.");
    case "role_high": return t("Eine Belohnungs-Rolle steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.", "A reward role is above the bot role. Move the bot role above it in Discord.");
    case "role_managed": return t("Eine Belohnungs-Rolle gehört einer Integration. Wähle eine andere.", "A reward role belongs to an integration. Choose another one.");
    case "no_manage_roles": return t("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”.");
    case "ping_missing": return t("Die erwähnte Rolle wurde gelöscht.", "The mentioned role was deleted.");
    case "ping_denied": return t("Der Bot darf diese Rolle nicht erwähnen. Erlaube es in der Rolle oder beim Bot.", "The bot may not mention this role. Allow it in the role or for the bot.");
    default: return t("Discord hat die Nachricht abgelehnt. Prüfe Text und Bilder.", "Discord rejected the message. Check text and pictures.");
  }
}

export const BANNER_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
export const BANNER_BYTES = 3 * 1024 * 1024;

/** Checked before the upload starts. The bot checks the real content again. */
export function bannerFileProblem(file: { type: string; size: number }, t: Copy): string | null {
  if (!BANNER_TYPES.includes(file.type)) return t("Nutze ein Bild als PNG, JPEG, GIF oder WebP.", "Use a PNG, JPEG, GIF or WebP picture.");
  if (!file.size || file.size > BANNER_BYTES) return t("Das Bild darf höchstens 3 MB groß sein.", "The picture can be up to 3 MB.");
  return null;
}
