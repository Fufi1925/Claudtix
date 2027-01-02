/** Reads what the bot says about social notifications. Bots before version 2 only follow YouTube channels. */
import type { CardSettings, Copy } from "@/lib/community-events";
import { eventProblem, readCard } from "@/lib/community-events";

export const PLATFORMS = ["youtube", "twitch", "tiktok"] as const;
export type PlatformKey = (typeof PLATFORMS)[number];
export type EventKey = "video" | "short" | "live" | "upcoming" | "premiere" | "offline" | "update" | "clip";
export type EventSettings = Readonly<{ on: boolean; channel: string | null; title: string | null; message: string | null }>;
export type SocialButton = Readonly<{ label: string; url: string }>;
export type SocialCard = Omit<CardSettings, "message" | "title" | "banner" | "ping"> & Readonly<{ buttons: readonly SocialButton[] | null }>;
export type Platform = Readonly<{ key: PlatformKey; name: string; login: boolean; ready: boolean; events: ReadonlyArray<{ key: EventKey; missing: string | null }> }>;
export type CreatorSettings = Readonly<{
  enabled: boolean; channel_id: string; events: Readonly<Partial<Record<EventKey, EventSettings>>>; card: SocialCard; include: readonly string[]; exclude: readonly string[]; cooldown: number;
}>;
export type Creator = Readonly<{
  id: string; platform: PlatformKey; name: string; url: string; avatar: string | null; error: string | null; waiting: boolean; pingProblem: string | null;
  channels: ReadonlyArray<{ id: string; name: string | null; problem: string | null }>; unavailable: readonly EventKey[]; settings: CreatorSettings;
}>;
export type SocialMessage = Readonly<{
  id: string; platform: PlatformKey; creator: string; avatar: string | null; kind: EventKey; title: string; url: string; status: string; error: string | null; at: number;
  channel: string | null; messageUrl: string | null;
}>;
export type SocialState = Readonly<{
  current: boolean; server: string; platforms: readonly Platform[]; creators: readonly Creator[]; max: number; maxButtons: number; tokens: readonly string[];
  defaults: Readonly<Record<string, Readonly<Record<string, { title: string; message: string }>>>>; watch: string; openChannel: string;
  sent: number; failed: number; skipped: number; messages: readonly SocialMessage[]; historyDays: number;
}>;

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const number = (value: unknown) => Number(value) || 0;
const platform = (value: unknown): PlatformKey => (PLATFORMS.includes(value as PlatformKey) ? value as PlatformKey : "youtube");

function card(raw: any): SocialCard {
  const { message: _message, title: _title, banner: _banner, ping: _ping, ...look } = readCard(raw);
  return { ...look, image: typeof raw?.image === "string" ? raw.image : "{media.image}", buttons: Array.isArray(raw?.buttons) ? raw.buttons.map((row: any) => ({ label: String(row?.label || ""), url: String(row?.url || "") })) : null };
}

const event = (raw: any): EventSettings => ({ on: Boolean(raw?.on), channel: raw?.channel ? String(raw.channel) : null, title: typeof raw?.title === "string" ? raw.title : null, message: raw?.message || null });

/** The former bot: YouTube only, one channel, two switches. */
function formerState(data: any): SocialState {
  return {
    current: false, server: "", max: number(data?.max) || 3, maxButtons: 0, tokens: [], defaults: {}, watch: "", openChannel: "", sent: 0, failed: 0, skipped: 0, messages: [], historyDays: 30,
    platforms: [{ key: "youtube", name: "YouTube", login: false, ready: true, events: [{ key: "video", missing: null }, { key: "live", missing: null }] },
      { key: "twitch", name: "Twitch", login: false, ready: false, events: [] }, { key: "tiktok", name: "TikTok", login: true, ready: false, events: [] }],
    creators: list(data?.entries).map((row) => ({
      id: String(row.channel_id), platform: "youtube", name: row.title || row.handle || "YouTube", url: String(row.url || ""), avatar: null, error: null, waiting: false, unavailable: [],
      pingProblem: row.role_missing ? "ping_missing" : null, channels: [{ id: String(row.post_channel), name: row.post_channel_name || null, problem: row.post_channel_missing ? "channel_missing" : null }],
      settings: { enabled: true, channel_id: String(row.post_channel), events: { video: event({ on: row.on_upload }), live: event({ on: row.on_live }) }, card: card({ ping_role: row.role_id }), include: [], exclude: [], cooldown: 0 },
    })),
  };
}

export function readSocial(data: any): SocialState {
  if (number(data?.version) < 2) return formerState(data);
  return {
    current: true, server: String(data.server || ""), max: number(data.max), maxButtons: number(data.max_buttons), tokens: list(data.tokens).map(String), defaults: data.defaults || {},
    watch: String(data.default_buttons?.watch || ""), openChannel: String(data.default_buttons?.channel || ""),
    platforms: list(data.platforms).filter((row) => PLATFORMS.includes(row?.key)).map((row) => ({ key: row.key, name: String(row.name), login: row.connect === "login", ready: Boolean(row.ready), events: list(row.events).map((item) => ({ key: item.key, missing: item.missing || null })) })),
    creators: list(data.creators).map((row) => ({
      id: String(row.id), platform: platform(row.platform), name: String(row.name || row.handle || ""), url: String(row.url || ""), avatar: row.avatar || null, error: row.error || null, waiting: Boolean(row.waiting),
      pingProblem: row.ping_problem || null, channels: list(row.channels).map((item) => ({ id: String(item.id), name: item.name || null, problem: item.problem || null })), unavailable: list(row.unavailable),
      settings: { enabled: row.enabled !== false, channel_id: String(row.channel_id || ""), events: Object.fromEntries(Object.entries(row.events || {}).map(([key, value]) => [key, event(value)])), card: card(row.card),
        include: list(row.include).map(String), exclude: list(row.exclude).map(String), cooldown: number(row.cooldown) },
    })),
    sent: number(data.stats?.sent), failed: number(data.stats?.failed), skipped: number(data.stats?.skipped), historyDays: number(data.history_days) || 30,
    messages: list(data.events).map((row) => ({ id: String(row.id), platform: platform(row.platform), creator: String(row.creator || ""), avatar: row.avatar || null, kind: row.kind, title: String(row.title || ""), url: String(row.url || ""),
      status: String(row.status), error: row.error || null, at: number(row.at), channel: row.channel_name || null, messageUrl: row.message_url || null })),
  };
}

/** Name and one line for every event. Limits are said where somebody decides. */
export function eventWords(key: EventKey, platform: PlatformKey, t: Copy): { name: string; text: string } {
  switch (key) {
    case "video": return { name: t("Neue Videos", "New videos"), text: platform === "twitch" ? t("Hochgeladene Videos und Highlights. Aufzeichnungen ganzer Streams zählen nicht.", "Uploaded videos and highlights. Recordings of whole streams do not count.") : platform === "tiktok" ? t("Jedes neue öffentliche Video.", "Every new public video.") : t("Normale Uploads.", "Regular uploads.") };
    case "short": return { name: "Shorts", text: t("Kurzvideos im Hochformat.", "Short vertical videos.") };
    case "live": return { name: t("Livestream beginnt", "Live stream starts"), text: t("Sobald der Stream läuft.", "As soon as the stream is running.") };
    case "upcoming": return { name: t("Angekündigte Livestreams", "Announced live streams"), text: t("Sobald ein geplanter Stream öffentlich ist, mit Startzeit.", "As soon as a planned stream is public, with its start time.") };
    case "premiere": return { name: t("Premieren", "Premieres"), text: t("Wenn die Premiere beginnt.", "When the premiere begins.") };
    case "offline": return { name: t("Livestream endet", "Live stream ends"), text: t("Wenn der Stream vorbei ist.", "When the stream is over.") };
    case "update": return { name: t("Titel oder Kategorie geändert", "Title or category changed"), text: t("Nur während eines laufenden Streams.", "Only while a stream is running.") };
    case "clip": return { name: t("Neue Clips", "New clips"), text: t("Große Kanäle haben viele Clips. Lege dann einen Mindestabstand fest.", "Large channels have many clips. Set a minimum interval then.") };
  }
}

/** Why an event cannot be delivered. Never hidden, so nobody waits for a message in vain. */
export function missingReason(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "youtube_key": return t("Dafür braucht CloudTIX einen Zugang zur YouTube-Schnittstelle. Er ist noch nicht eingerichtet.", "CloudTIX needs access to the YouTube interface for this. It is not set up yet.");
    case "twitch_key": return t("Twitch ist auf CloudTIX noch nicht freigeschaltet.", "Twitch is not enabled on CloudTIX yet.");
    case "tiktok_key": return t("TikTok ist auf CloudTIX noch nicht freigeschaltet.", "TikTok is not enabled on CloudTIX yet.");
    case "tiktok_live": return t("TikTok bietet dafür keine offizielle Schnittstelle an.", "TikTok offers no official interface for this.");
    default: return t("Gerade nicht verfügbar.", "Not available right now.");
  }
}

/** Codes from bot/utils/social_service.py and community_cards.py. */
export function socialProblem(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "not_configured": return t("Diese Plattform ist noch nicht freigeschaltet.", "This platform is not enabled yet.");
    case "key_rejected": return t("Die Plattform lehnt den Zugang von CloudTIX ab. Der Betreiber muss ihn prüfen.", "The platform rejects CloudTIX’s access. The operator has to check it.");
    case "rate_limited": return t("Die Plattform begrenzt gerade Abfragen. Es geht automatisch weiter.", "The platform is limiting requests. It continues automatically.");
    case "login_expired": return t("Die Freigabe ist abgelaufen. Erstelle einen neuen Link für den Creator.", "The permission expired. Create a new link for the creator.");
    case "channel_gone": case "not_found": return t("Der Kanal liefert nichts mehr. Vielleicht wurde er gelöscht.", "The channel no longer delivers anything. It may have been deleted.");
    case "unavailable": case "refused": return t("Die Plattform antwortet gerade nicht. CloudTIX versucht es weiter.", "The platform is not responding. CloudTIX keeps trying.");
    case "filtered": return t("Passte nicht zu deinen Filtern.", "Did not match your filters.");
    case "cooldown": return t("Kam innerhalb des Mindestabstands.", "Came within the minimum interval.");
    case "module_off": case "off": return t("War zu dem Zeitpunkt ausgeschaltet.", "Was switched off at that time.");
    case "interrupted": return t("Der Bot wurde beim Senden unterbrochen. Um doppelte Meldungen zu vermeiden, hat er nicht noch einmal gesendet.", "The bot was interrupted while sending. It did not send again to avoid a duplicate.");
    case "too_late": case "server_missing": return t("Konnte zu lange nicht zugestellt werden.", "Could not be delivered for too long.");
    default: return eventProblem(code, t);
  }
}

/** Recognises a pasted link, so nobody has to choose the platform twice. */
export function platformOf(value: string): PlatformKey | null {
  const text = value.toLowerCase();
  return /(^|\/\/|\.)(youtube\.com|youtu\.be)\b/.test(text) ? "youtube" : /(^|\/\/|\.)twitch\.tv\b/.test(text) ? "twitch" : /(^|\/\/|\.)tiktok\.com\b/.test(text) ? "tiktok" : null;
}
