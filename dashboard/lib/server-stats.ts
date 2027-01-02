/** Reads what the bot says about statistic channels. Bots before version 2 only know switches, styles and role counters. */
import type { Copy } from "@/lib/community-events";

export type StatSource = "members" | "online" | "voice" | "joined" | "emojis" | "stickers";
export type StatPeople = "humans" | "bots" | "all";
export type StatState = "active" | "off" | "limit" | "premium" | "role_missing";
export type Stat = Readonly<{
  key: string; /** Missing for built-in statistics. */ id: string | null; source: string; state: StatState; enabled: boolean; premium: boolean;
  name: string; emoji: string; value: number | null; label: string | null; roles: readonly string[]; exclude: readonly string[]; match: "any" | "all"; people: StatPeople;
  channelId: string | null; channelName: string | null; ownChannel: boolean; problem: string | null; waiting: number; updatedAt: number | null;
}>;
export type StatOptions = Readonly<{ interval: number; number_format: "plain" | "grouped" | "short"; on_deleted: "recreate" | "disable"; auto_repair: boolean; sync_order: boolean }>;
export type StatSettings = StatOptions & Readonly<{ /** Empty means: no category. */ category_id: string }>;
export type StatIssue = Readonly<{ code: string; level: "error" | "warning" | "info"; text: readonly [string, string] }>;
export type ServerStatsState = Readonly<{
  current: boolean; premium: boolean; configured: boolean; canManage: boolean; server: string; language: string; members: number;
  stats: readonly Stat[]; defaults: Readonly<Record<string, { name: string; emoji: string }>>; slots: { limit: number; premium: number; stored: number; active: number; paused: number };
  settings: StatSettings; intervals: readonly number[]; issues: readonly StatIssue[]; problems: Readonly<Record<string, readonly [string, string]>>;
  roles: ReadonlyMap<string, string>; categories: ReadonlyArray<{ id: string; name: string; free: number; usable: boolean }>; categoryName: string | null; voiceChannels: ReadonlyArray<{ id: string; name: string; category: string | null }>;
}>;
/** What the editor changes. */
export type StatDraft = { source: StatSource; name: string; emoji: string; roles: string[]; exclude: string[]; match: "any" | "all"; people: StatPeople; channelId: string | null };

export const PRESETS = ["humans", "bots", "boosts", "online", "roles", "channels"] as const;
const GLOBAL = ["global_servers", "global_users", "global_commands"] as const;
const MEMBER_SOURCES = new Set<string>(["members", "online", "voice", "joined"]);
export const countsMembers = (source: string) => MEMBER_SOURCES.has(source);
export const DEFAULT_OPTIONS: StatOptions = { interval: 0, number_format: "plain", on_deleted: "recreate", auto_repair: true, sync_order: true };

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const whole = (value: unknown) => Number(value) || 0;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const pair = (value: unknown): [string, string] => [text(list(value)[0]), text(list(value)[1] ?? list(value)[0])];

function former(data: any): Stat[] {
  const row = (key: string, extra: Partial<Stat>, channel: any): Stat => ({
    key, id: null, source: key, state: extra.enabled ? "active" : "off", enabled: false, premium: false, name: "", emoji: "", value: null, label: null, roles: [], exclude: [], match: "any", people: "humans",
    channelId: channel?.id || null, channelName: channel?.name || null, ownChannel: false, problem: channel?.name && channel.can_update === false ? "blocked" : null, waiting: 0, updatedAt: null, ...extra,
  });
  const kinds = [...PRESETS, ...(data?.global_stats_available ? GLOBAL : [])].map((kind) => {
    const look = (data?.premium && data?.counter_styles?.[kind]) || data?.default_styles?.[kind] || { name: kind, emoji: "" };
    return row(kind, { enabled: Boolean(data?.[`${kind}_enabled`]), premium: ["online", "roles", "channels"].includes(kind), name: look.name, emoji: look.emoji, value: whole(data?.counts?.[kind]) }, data?.channels?.[kind]);
  });
  const own = list(data?.custom_counters).map((entry) => row(`custom:${entry.id}`, {
    id: String(entry.id), source: "members", enabled: entry.enabled !== false, state: entry.enabled === false ? "off" : !data?.premium ? "premium" : entry.role_missing ? "role_missing" : "active",
    problem: entry.role_missing ? "role_missing" : null, name: text(entry.name), emoji: text(entry.emoji), value: entry.count ?? null, roles: [String(entry.role_id)],
  }, { id: entry.channel_id, name: entry.channel_name, can_update: entry.can_update }));
  return [...kinds, ...own];
}

export function readServerStats(data: any): ServerStatsState {
  const current = whole(data?.version) >= 2;
  const stats = current ? list(data.stats).map((row): Stat => ({
    key: text(row.key), id: row.id ? String(row.id) : null, source: text(row.source), state: row.state || "off", enabled: Boolean(row.enabled), premium: Boolean(row.premium), name: text(row.name), emoji: text(row.emoji),
    value: row.value ?? null, label: row.label ?? null, roles: list(row.roles).map(String), exclude: list(row.exclude).map(String), match: row.match === "all" ? "all" : "any", people: row.people || "humans",
    channelId: row.channel_id ? String(row.channel_id) : null, channelName: row.channel_name || null, ownChannel: Boolean(row.own_channel), problem: row.problem || null, waiting: whole(row.waiting), updatedAt: row.updated_at || null,
  })) : former(data);
  const stored = stats.filter((stat) => stat.id).length, options = data?.options || {}, premium = Boolean(data?.premium);
  const warnings = [data?.warning, data?.custom_warning].filter(Boolean).map((line): StatIssue => ({ code: String(line), level: "warning", text: [String(line), String(line)] }));
  return {
    current, premium, canManage: data?.can_manage_channels !== false, server: text(data?.server), language: text(data?.language) || "de", members: whole(data?.members) || whole(data?.counts?.humans) + whole(data?.counts?.bots), stats,
    configured: current ? Boolean(data.configured) : stats.some((stat) => stat.enabled || stat.channelId),
    defaults: data?.default_styles || {},
    // The former bot allows custom statistics with Premium only. It answers with its own limit.
    slots: current ? { limit: whole(data.slots?.limit), premium: whole(data.slots?.premium), stored: whole(data.slots?.stored), active: whole(data.slots?.active), paused: whole(data.slots?.paused) }
      : { limit: premium ? 13 : 0, premium: 13, stored, active: stored, paused: 0 },
    settings: {
      interval: whole(options.interval), number_format: options.number_format || "plain", on_deleted: options.on_deleted || "recreate", auto_repair: options.auto_repair !== false, sync_order: options.sync_order !== false,
      category_id: text(data?.category_id),
    },
    intervals: list(data?.intervals).map(whole),
    issues: current ? list(data.issues).map((issue) => ({ code: text(issue.code), level: issue.level || "warning", text: pair(issue.text) })) : warnings,
    problems: current ? Object.fromEntries(Object.entries(data.problems || {}).map(([code, words]) => [code, pair(words)])) : {
      blocked: ["Der Bot darf diesen Kanal nicht umbenennen.", "The bot may not rename this channel."], role_missing: ["Die gezählte Rolle gibt es nicht mehr.", "The counted role no longer exists."],
      premium: ["Pausiert ohne Premium. Der Eintrag bleibt gespeichert.", "Paused without Premium. The entry stays saved."],
    },
    roles: new Map(list(data?.role_options).map((role) => [String(role.id), text(role.name)])),
    categories: list(data?.categories).map((row) => ({ id: String(row.id), name: text(row.name), free: whole(row.free), usable: row.usable !== false })), categoryName: data?.category_name || null,
    voiceChannels: list(data?.voice_channels).map((row) => ({ id: String(row.id), name: text(row.name), category: row.category || null })),
  };
}

const NUMBER = /\{(?:count|percent|total)\}/;
/** The same rules as in bot/utils/server_stats_service.py, so a draft looks like the later channel. */
export function statNumber(value: number, style: StatOptions["number_format"], language: string): string {
  const german = language === "de", words = (shown: string) => german ? shown.replace(/[,.]/g, (sign) => sign === "," ? "." : ",") : shown;
  const grouped = (amount: number) => String(amount).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (style === "short" && value >= 1000) {
    const [size, unit] = value >= 1_000_000 ? [1_000_000, ["Mio.", "M"]] as const : [1000, ["Tsd.", "K"]] as const;
    const tenths = Math.floor(value * 10 / size), shown = words(grouped(Math.floor(tenths / 10)) + (tenths % 10 ? `.${tenths % 10}` : ""));
    return german ? `${shown} ${unit[0]}` : shown + unit[1];
  }
  return style === "plain" ? String(value) : words(grouped(value));
}

export function channelName(emoji: string, name: string, value: number | null, state: Pick<ServerStatsState, "members" | "server" | "language">, style: StatOptions["number_format"] = "plain"): string {
  const shown = value === null ? "–" : statNumber(value, style, state.language), front = emoji.trim() ? `${emoji.trim()} ` : "", label = name.trim().replaceAll("{server}", state.server);
  if (!NUMBER.test(name)) return `${front}${label}: ${shown}`.slice(0, 100);
  const share = value === null || !state.members ? "–" : `${Math.round(value / state.members * 100)}${state.language === "de" ? " %" : "%"}`;
  return (front + label.replaceAll("{count}", shown).replaceAll("{percent}", share).replaceAll("{total}", value === null ? "–" : statNumber(state.members, style, state.language))).slice(0, 100);
}

/** What a statistic counts, in one line. Role names come from the page. */
export function statMeaning(stat: Pick<Stat, "source" | "roles" | "people" | "match">, roleName: (id: string) => string, t: Copy): string {
  const fixed: Record<string, string> = {
    humans: t("Mitglieder ohne Bots", "Members without bots"), bots: t("Bot-Konten", "Bot accounts"), boosts: t("Boosts des Servers", "Server boosts"), roles: t("Rollen ohne @everyone", "Roles without @everyone"),
    channels: t("Alle Kanäle und Kategorien", "All channels and categories"), emojis: t("Eigene Emojis", "Custom emojis"), stickers: t("Eigene Sticker", "Custom stickers"),
    global_servers: t("Server mit CloudTIX", "Servers with CloudTIX"), global_users: t("Mitglieder aller Server, jedes einmal", "Members of all servers, each once"), global_commands: t("Ausgeführte Befehle", "Commands run"),
  };
  if (fixed[stat.source]) return fixed[stat.source];
  const who = stat.people === "bots" ? t("Bots", "Bots") : stat.people === "all" ? t("Mitglieder und Bots", "Members and bots") : t("Mitglieder", "Members");
  const names = stat.roles.map(roleName), joined = names.join(stat.match === "all" ? t(" und ", " and ") : t(" oder ", " or "));
  const withRole = names.length ? t(`${who} mit ${joined}`, `${who} with ${joined}`) : who;
  return stat.source === "online" ? t(`${withRole}, gerade online`, `${withRole}, online now`) : stat.source === "voice" ? t(`${withRole} im Sprachkanal`, `${withRole} in voice`)
    : stat.source === "joined" ? t(`${withRole}, neu seit 24 Stunden`, `${withRole}, joined in 24 hours`) : withRole;
}

/** One change of one custom statistic, in the form the running bot understands. */
export function counterBody(state: ServerStatsState, change: { id?: string | null; remove?: boolean; patch?: Record<string, unknown> }): Record<string, unknown> {
  if (state.current) return change.remove ? { remove: change.id } : { counter: { ...(change.id ? { id: change.id } : {}), ...change.patch } };
  const rows = state.stats.filter((stat) => stat.id).map((stat) => ({ id: stat.id, name: stat.name, emoji: stat.emoji, role_id: stat.roles[0], enabled: stat.enabled }));
  const { name, emoji, roles, enabled } = (change.patch || {}) as { name?: string; emoji?: string; roles?: string[]; enabled?: boolean };
  const merged = (row: any) => ({ ...row, ...(name === undefined ? {} : { name }), ...(emoji === undefined ? {} : { emoji }), ...(roles ? { role_id: roles[0] } : {}), ...(enabled === undefined ? {} : { enabled }) });
  return { custom_counters: change.remove ? rows.filter((row) => row.id !== change.id) : change.id ? rows.map((row) => row.id === change.id ? merged(row) : row)
    : [...rows, merged({ id: `role-${Date.now().toString(36)}`, emoji: "", enabled: true })] };
}

export const emojiProblem = (emoji: string, t: Copy) => /[<>\p{L}]/u.test(emoji) || [...emoji.trim()].length > 16
  ? t("Kanalnamen zeigen nur normale Emojis, keine Custom-Emojis.", "Channel names only show regular emojis, no custom ones.") : null;
