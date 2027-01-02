/** Reads what the bot says about role panels and checks a draft before it is sent. Same rules as bot/utils/reaction_role_store.py. */
import type { Copy } from "@/lib/community-events";

export type PanelKind = "reaction" | "button" | "menu";
export type PanelRole = Readonly<{ role_id: string; emoji: string; label: string; description: string; style: number }>;
export type PanelCard = Readonly<{ title: string | null; message: string | null; footer: string; color: string; image: string; thumbnail: string; embed: boolean }>;
export type PanelDraft = Readonly<{
  kind: PanelKind; /** False: CloudTIX adds reactions to a message somebody else wrote. */ own: boolean; enabled: boolean; name: string; card: PanelCard; channel_id: string; message_id: string;
  roles: readonly PanelRole[]; mode: "multi" | "single"; max_roles: number; required_roles: readonly string[]; blocked_roles: readonly string[]; removable: boolean;
}>;
export type RoleInfo = Readonly<{ id: string; name: string | null; colour: string | null; problem: string | null; members: number }>;
export type Panel = PanelDraft & Readonly<{ id: string; channelName: string | null; info: readonly RoleInfo[]; problems: readonly string[]; url: string | null }>;
export type PanelState = Readonly<{
  /** False while the bot still runs the former version. */ current: boolean; server: string; panels: readonly Panel[]; dm: boolean; searching: boolean; max: number; limits: Readonly<Record<PanelKind, number>>;
  defaults: Readonly<Record<PanelKind, { title: string; message: string }>>; tokens: readonly string[]; canManage: boolean;
}>;

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown) => Number(value) || 0;
export const roleColour = (value: unknown) => (number(value) ? "#" + number(value).toString(16).padStart(6, "0") : null);

export const EMPTY_CARD: PanelCard = { title: null, message: null, footer: "", color: "", image: "", thumbnail: "", embed: true };
export const EMPTY_DRAFT: PanelDraft = {
  kind: "button", own: true, enabled: true, name: "", card: EMPTY_CARD, channel_id: "", message_id: "", roles: [], mode: "multi", max_roles: 0, required_roles: [], blocked_roles: [], removable: true,
};
const LIMITS = { reaction: 20, button: 25, menu: 25 };

function readPanel(row: any): Panel {
  const card = row.card || {};
  return {
    id: String(row.id), kind: ["reaction", "menu"].includes(row.kind) ? row.kind : "button", own: row.own !== false, enabled: row.enabled !== false, name: text(row.name),
    card: { title: typeof card.title === "string" ? card.title : null, message: card.message || null, footer: text(card.footer), color: text(card.color), image: text(card.image), thumbnail: text(card.thumbnail), embed: card.embed !== false },
    channel_id: row.channel_id ? String(row.channel_id) : "", message_id: row.message_id ? String(row.message_id) : "", channelName: row.channel_name || null, url: row.url || null,
    roles: list(row.roles).map((role) => ({ role_id: String(role.role_id), emoji: text(role.emoji), label: text(role.label), description: text(role.description), style: number(role.style) || 2 })),
    info: list(row.roles).map((role) => ({ id: String(role.role_id), name: role.name || null, colour: roleColour(role.colour), problem: role.problem || null, members: number(role.members) })),
    mode: row.mode === "single" ? "single" : "multi", max_roles: number(row.max_roles), required_roles: list(row.required_roles).map(String), blocked_roles: list(row.blocked_roles).map(String),
    removable: row.removable !== false, problems: list(row.problems).map(String),
  };
}

/** The former bot only knew messages with pairs of emoji and role. */
function readOld(message: any): Panel {
  return {
    ...EMPTY_DRAFT, kind: "reaction", own: false, id: String(message.message_id), message_id: String(message.message_id), channelName: null, url: null, problems: [],
    roles: list(message.entries).map((entry) => ({ role_id: String(entry.role_id), emoji: text(entry.emoji), label: "", description: "", style: 2 })),
    info: list(message.entries).map((entry) => ({ id: String(entry.role_id), name: entry.role_name || null, colour: roleColour(entry.role_colour), problem: entry.missing_role ? "role_missing" : null, members: 0 })),
  };
}

export function readPanels(data: any): PanelState {
  const current = number(data?.version) >= 2, fallback = { title: "", message: "" };
  return {
    current, server: text(data?.server), panels: current ? list(data.panels).map(readPanel) : list(data?.messages).map(readOld), dm: data?.dm_enabled !== false, searching: Boolean(data?.searching),
    max: number(data?.max_panels) || 25, limits: { ...LIMITS, ...(data?.limits || {}) }, tokens: list(data?.tokens).map(String), canManage: data?.can_manage !== false,
    defaults: { reaction: data?.defaults?.reaction || fallback, button: data?.defaults?.button || fallback, menu: data?.defaults?.menu || fallback },
  };
}

/** How a panel is called in lists and questions. */
export const panelTitle = (panel: Panel, state: PanelState, t: Copy) =>
  panel.name || (panel.own ? panel.card.title || state.defaults[panel.kind].title : "") || (panel.own ? t("Rollen auswählen", "Choose your roles") : t("Reaktionen auf eine Nachricht", "Reactions on a message"));

const emojiKey = (emoji: string) => emoji.match(/^<a?:\w+:(\d+)>$/)?.[1] ?? emoji.replace(/\ufe0f/g, "");

/** The first thing that stops this draft, or null. */
export function rolesProblem(draft: PanelDraft, limit: number, t: Copy): string | null {
  const { roles, kind } = draft;
  if (!roles.length) return t("Füge mindestens eine Rolle hinzu.", "Add at least one role.");
  if (roles.length > limit) return t(`Hier sind höchstens ${limit} Rollen möglich.`, `Up to ${limit} roles are possible here.`);
  if (kind !== "reaction") return null;
  if (roles.some((role) => !role.emoji.trim())) return t("Jede Rolle braucht ein Emoji.", "Every role needs an emoji.");
  return new Set(roles.map((role) => emojiKey(role.emoji))).size < roles.length ? t("Jedes Emoji darf nur einmal vorkommen.", "Each emoji can only appear once.") : null;
}

/** Only what really changed, in the words of the bot. */
export function panelChanges(before: PanelDraft, after: PanelDraft): Partial<PanelDraft> {
  const keys = ["kind", "enabled", "name", "card", "channel_id", "roles", "mode", "max_roles", "required_roles", "blocked_roles", "removable"] as const;
  return Object.fromEntries(keys.filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])).map((key) => [key, after[key]]));
}

const STARTERS = ["🔵", "🟢", "🟡", "🟠", "🔴", "🟣", "⚪", "🟤", "⚫", "⭐", "🌙", "☀️", "🔔", "🎮", "🎵", "🎨", "📚", "🌍", "💬", "🏆"];
/** A reaction needs an emoji, so a new row already has a free one. */
export const nextEmoji = (roles: readonly PanelRole[]) => STARTERS.find((emoji) => roles.every((role) => emojiKey(role.emoji) !== emojiKey(emoji))) ?? "";

export function parseMessageLink(value: string, guildId: string): { channel: string; message: string } | null {
  const match = value.trim().match(/^(?:https?:\/\/)?(?:\w+\.)?discord(?:app)?\.com\/channels\/(\d+)\/(\d+)\/(\d+)\/?$/);
  return match && match[1] === guildId ? { channel: match[2], message: match[3] } : null;
}

/** What is wrong and what helps. Codes come from bot/utils/reaction_role_service.py and vanity_service.py. */
export function roleProblem(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "role_missing": return t("Die Rolle wurde gelöscht.", "The role was deleted.");
    case "role_high": return t("Die Rolle steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.", "The role is above the bot role. Move the bot role above it in Discord.");
    case "role_managed": return t("Die Rolle gehört einer Integration und kann nicht vergeben werden.", "The role belongs to an integration and cannot be given.");
    case "no_manage_roles": case "forbidden": return t("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”.");
    case "message_gone": return t("Die Nachricht wurde in Discord gelöscht.", "The message was deleted in Discord.");
    case "channel_missing": return t("Der Kanal wurde gelöscht.", "The channel was deleted.");
    case "channel_hidden": return t("Der Bot sieht den Kanal nicht.", "The bot cannot see the channel.");
    case "channel_silent": return t("Der Bot darf in diesem Kanal nicht schreiben.", "The bot cannot write in this channel.");
    case "no_reactions": return t("Dem Bot fehlt „Reaktionen hinzufügen“ oder „Nachrichtenverlauf anzeigen“.", "The bot needs “Add Reactions” and “Read Message History”.");
    default: return t("Discord hat die Änderung abgelehnt.", "Discord refused the change.");
  }
}
