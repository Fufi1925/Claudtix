/** Reads what the bot says about vanity roles. Bots before version 2 only know rules and numbers. */
import type { CardSettings, Copy, Person } from "@/lib/community-events";
import { readCard } from "@/lib/community-events";

export type VanityMatch = "invite" | "text";
export type VanityKind = "granted" | "removed";
export type VanityRule = Readonly<{
  vanity: string; display: string; match: VanityMatch; enabled: boolean; roleId: string; roleName: string | null; roleColour: string | null;
  logId: string | null; logName: string | null; logProblem: string | null; holders: number; given: number; taken: number; problem: string | null; problemText: string | null;
}>;
export type VanitySettings = Readonly<{
  granted: CardSettings; removed: CardSettings; log_granted: boolean; log_removed: boolean; log_channel_id: string | null;
  exempt_roles: readonly string[]; exempt_users: readonly string[]; remove_after: number; restore: boolean;
}>;
export type VanityEvent = Readonly<{ id: string; kind: string; error: string | null; at: number; display: string; person: Person }>;
export type VanityState = Readonly<{
  current: boolean; server: string; members: number; rules: readonly VanityRule[]; settings: VanitySettings; exemptPeople: readonly Person[];
  defaults: Readonly<Record<VanityKind, { title: string; message: string }>>; tokens: readonly string[]; suggestion: string | null; presence: boolean; maxRules: number;
  holders: number; granted: number; removed: number; days: Readonly<Record<VanityKind, readonly number[]>>; events: readonly VanityEvent[]; historyDays: number;
}>;

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const number = (value: unknown) => Number(value) || 0;
const text = (value: unknown) => (typeof value === "string" ? value : "");
export const colour = (value: unknown) => (number(value) ? "#" + number(value).toString(16).padStart(6, "0") : null);
const person = (value: any): Person => ({ id: String(value?.id || ""), name: value?.name || null, avatar: value?.avatar || null });

export function readVanity(data: any): VanityState {
  const current = number(data?.version) >= 2;
  const rules = list(data?.setups).map((row): VanityRule => ({
    vanity: text(row.vanity), display: text(row.display) || text(row.vanity), match: row.match === "invite" ? "invite" : "text", enabled: row.enabled !== false,
    roleId: String(row.role_id || ""), roleName: row.role_name || null, roleColour: colour(row.role_colour),
    logId: row.log_channel_id ? String(row.log_channel_id) : null, logName: row.log_channel_name || null, logProblem: row.log_problem || null,
    holders: number(row.holders), given: number(row.granted_total), taken: number(row.removed_total),
    problem: row.problem || null, problemText: current ? row.problem_text || null : row.problem || null,
  }));
  const settings = data?.settings || {};
  const fallback = { title: "", message: "" };
  return {
    current, server: text(data?.server), members: number(data?.member_count), rules,
    settings: {
      granted: readCard(data?.cards?.granted), removed: readCard(data?.cards?.removed), log_granted: settings.log_granted !== false, log_removed: settings.log_removed !== false,
      log_channel_id: rules.find((rule) => rule.logId)?.logId ?? null, exempt_roles: list(settings.exempt_roles).map(String), exempt_users: list(settings.exempt_users).map(String),
      remove_after: settings.remove_after === undefined ? 1 : number(settings.remove_after), restore: Boolean(settings.restore),
    },
    exemptPeople: list(data?.exempt_people).map(person), defaults: { granted: data?.defaults?.granted || fallback, removed: data?.defaults?.removed || fallback },
    tokens: list(data?.tokens).map(String), suggestion: data?.suggestion || null, presence: data?.presence_intent !== false, maxRules: number(data?.max_rules) || 20,
    holders: number(data?.stats?.holders), granted: number(data?.stats?.granted), removed: number(data?.stats?.removed),
    days: { granted: list(data?.stats?.days?.granted).map(number), removed: list(data?.stats?.days?.removed).map(number) },
    events: list(data?.events).map((row) => ({ id: String(row.id), kind: text(row.kind), error: row.error || null, at: number(row.at), display: text(row.display), person: person(row.person) })),
    historyDays: number(data?.history_days) || 30,
  };
}

const PREFIX = /^(?:https?:\/\/)?(?:www\.)?(?:discord(?:app)?\.com\/invite\/|discord\.gg\/|\.?gg\/|\/)/i;

/** The same spelling rule as in bot/utils/vanity_store.py. */
export const normaliseTrigger = (value: string) => value.trim().split(/\s+/).join(" ").toLowerCase().replace(PREFIX, "").split("?")[0].split("/")[0].trim();

/** Mirrors the bot, so somebody can try a status without changing their own. */
export function statusMatches(trigger: string, status: string, match: VanityMatch): boolean {
  const word = normaliseTrigger(trigger);
  if (!word || !status) return false;
  const end = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{N}_-])";
  const before = "(?:^|[^\\p{L}\\p{N}_./-])(?:https?:\\/\\/)?(?:www\\.)?(?:discord(?:app)?\\.com\\/invite|discord\\.gg|\\.?gg)?\\/";
  return new RegExp(before + end, "iu").test(status) || match === "text" && new RegExp("(?:^|[^\\p{L}\\p{N}_/.])" + end, "iu").test(status);
}

export const shownTrigger = (vanity: string, match: VanityMatch) => (match === "invite" ? `.gg/${vanity}` : vanity);

/** What is wrong and what helps. Codes come from bot/utils/vanity_service.py. */
export function vanityProblem(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "role_missing": return t("Die Rolle wurde gelöscht. Wähle eine andere.", "The role was deleted. Choose another one.");
    case "role_high": return t("Die Rolle steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.", "The role is above the bot role. Move the bot role above it in Discord.");
    case "role_managed": return t("Die Rolle gehört einer Integration. Wähle eine andere.", "The role belongs to an integration. Choose another one.");
    case "no_manage_roles": case "forbidden": return t("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”.");
    case "channel_missing": return t("Der Protokollkanal wurde gelöscht.", "The log channel was deleted.");
    case "channel_hidden": case "channel_silent": return t("Der Bot darf im Protokollkanal nicht schreiben.", "The bot cannot write in the log channel.");
    default: return t("Discord hat die Änderung abgelehnt. CloudTIX versucht es erneut.", "Discord refused the change. CloudTIX tries again.");
  }
}
