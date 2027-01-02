/** Reads what the bot says about Anti-Nuke and AutoMod. Bots before version 2 only tell whether they are on. */
import type { Copy, Person } from "@/lib/community-events";

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const text = (value: unknown) => (typeof value === "string" ? value : "");
const number = (value: unknown) => Number(value) || 0;
const person = (value: any): Person => ({ id: String(value?.id ?? ""), name: value?.name || null, avatar: value?.avatar || null });

export type Words = readonly [de: string, en: string];
export type Issue = Readonly<{ code: string; level: "error" | "warning" | "info"; text: Words }>;
const issues = (value: unknown): Issue[] => list(value).map((item) => ({ code: text(item.code), level: ["error", "info"].includes(item.level) ? item.level : "warning", text: [text(item.de), text(item.en)] }));

/** One decimal place is enough, and "1.440 Minuten" helps nobody. */
export function duration(seconds: number, t: Copy): string {
  const [value, one, many]: [number, Words, Words] = seconds % 86400 === 0 && seconds ? [seconds / 86400, ["Tag", "day"], ["Tage", "days"]]
    : seconds % 3600 === 0 && seconds ? [seconds / 3600, ["Stunde", "hour"], ["Stunden", "hours"]]
      : seconds % 60 === 0 && seconds ? [seconds / 60, ["Minute", "minute"], ["Minuten", "minutes"]] : [seconds, ["Sekunde", "second"], ["Sekunden", "seconds"]];
  return `${value} ${t(...(value === 1 ? one : many))}`;
}

// ── Anti-Nuke ───────────────────────────────────────────────────────

export const RESPONSES = ["ban", "kick", "strip", "observe"] as const;
export type Response = (typeof RESPONSES)[number];
export const LEVELS = ["strict", "balanced", "relaxed"] as const;
export type Level = (typeof LEVELS)[number];
/** A limit of null acts on the first change. */
export type AreaRule = Readonly<{ enabled: boolean; limit: number | null; window: number }>;
export type Area = Readonly<{ key: string; name: Words; text: Words; recommended: { limit: number; window: number } }>;
export type NukeSettings = Readonly<{
  response: Response; restore: boolean; areas: Readonly<Record<string, AreaRule>>;
  exceptions: Readonly<Record<string, readonly string[]>>; trusted: readonly string[];
  reports: boolean; channel_id: string | null; create_channel: boolean; clean_channels: boolean; dm_owner: boolean; offer_rebuild: boolean; post_incidents: boolean;
}>;
export type NukeIncident = Readonly<{
  id: string; at: number; outcome: string; result: string | null; undone: number; failed: number; person: { id: string; name: string };
  events: ReadonlyArray<{ count: number; name: Words }>;
}>;
export type NukeState = Readonly<{
  current: boolean; configured: boolean; enabled: boolean; settings: NukeSettings; areas: readonly Area[]; people: readonly Person[]; trustedBots: readonly Person[];
  target: { id: string; name: string } | null; incidents: readonly NukeIncident[]; issues: readonly Issue[]; powerful: number; mayWeaken: boolean; isOwner: boolean;
}>;

const ALERTS = ["create_channel", "clean_channels", "dm_owner", "offer_rebuild", "post_incidents"] as const;

export function readAntinuke(data: any): NukeState {
  const current = number(data?.version) >= 2, alerts = data?.alerts ?? {};
  const exceptions = list(data?.exceptions), trusted = list(data?.trusted);
  return {
    current, configured: !current || Boolean(data.configured), enabled: Boolean(current ? data.enabled : data?.status),
    settings: {
      response: RESPONSES.includes(data?.response) ? data.response : "ban", restore: data?.restore !== false,
      areas: Object.fromEntries(list(data?.areas).map((area) => [String(area.key), { enabled: area.enabled !== false, limit: area.limit === null || area.limit === undefined ? null : number(area.limit), window: number(area.window) || 60 }])),
      exceptions: Object.fromEntries(exceptions.map((row) => [String(row.id), list(row.areas).map(String)])), trusted: trusted.map((row) => String(row.id)),
      reports: alerts.enabled !== false, channel_id: alerts.channel_id ? String(alerts.channel_id) : null,
      ...Object.fromEntries(ALERTS.map((key) => [key, key === "post_incidents" ? Boolean(alerts[key]) : alerts[key] !== false])) as Pick<NukeSettings, (typeof ALERTS)[number]>,
    },
    areas: list(data?.areas).map((area) => ({ key: String(area.key), name: [text(area.de), text(area.en)], text: [text(area.de_text), text(area.en_text)], recommended: { limit: number(area.recommended?.limit), window: number(area.recommended?.window) || 60 } })),
    people: [...exceptions, ...trusted].map(person), trustedBots: list(data?.trusted_bots).map(person),
    target: alerts.target?.id ? { id: String(alerts.target.id), name: text(alerts.target.name) } : null,
    incidents: list(data?.incidents).map((row) => ({
      id: String(row.id), at: number(row.at), outcome: text(row.outcome), result: row.result || null, undone: number(row.undone), failed: number(row.failed),
      person: { id: String(row.person?.id ?? ""), name: text(row.person?.name) }, events: list(row.events).map((event) => ({ count: number(event.count), name: [text(event.de), text(event.en)] })),
    })),
    issues: issues(data?.issues), powerful: number(data?.powerful), mayWeaken: data?.may_weaken !== false, isOwner: Boolean(data?.is_owner),
  };
}

/** The limits of one level, from the recommendation the bot sends along. */
export function levelRules(level: Level, areas: readonly Area[], now: NukeSettings["areas"]): Record<string, AreaRule> {
  return Object.fromEntries(areas.map(({ key, recommended }) => [key, level === "strict" ? { ...now[key], limit: null }
    : { ...now[key], limit: recommended.limit * (level === "relaxed" ? 2 : 1), window: recommended.window }]));
}

export function levelOf(areas: readonly Area[], now: NukeSettings["areas"]): Level | "custom" {
  return LEVELS.find((level) => Object.entries(levelRules(level, areas, now)).every(([key, rule]) => rule.limit === now[key]?.limit && (rule.limit === null || rule.window === now[key]?.window))) ?? "custom";
}

export function levelWords(level: Level | "custom", t: Copy) {
  return {
    strict: { name: t("Streng", "Strict"), text: t("Die erste Änderung zählt. Nur für Server, auf denen sonst niemand verwaltet.", "The first change counts. Only for servers nobody else manages.") },
    balanced: { name: t("Ausgewogen", "Balanced"), text: t("Normale Teamarbeit bleibt möglich, ein Angriff fällt nach Sekunden auf.", "Normal team work stays possible, an attack is noticed within seconds.") },
    relaxed: { name: t("Locker", "Relaxed"), text: t("Doppelt so viele Änderungen. Für Teams, die oft umbauen.", "Twice as many changes. For teams that rebuild often.") },
    custom: { name: t("Eigene Werte", "Own values"), text: t("Du hast einzelne Bereiche angepasst.", "You adjusted single areas.") },
  }[level];
}

export function responseWords(response: Response, t: Copy) {
  return {
    ban: { name: t("Bannen", "Ban"), short: t("wird gebannt", "is banned"), text: t("Das Konto kann sofort nichts mehr anrichten.", "The account can do no more harm at once.") },
    kick: { name: t("Kicken", "Kick"), short: t("wird vom Server entfernt", "is removed from the server"), text: t("Das Konto verliert alle Rollen und kann neu beitreten.", "The account loses all roles and can join again.") },
    strip: { name: t("Teamrollen entziehen", "Remove team roles"), short: t("verliert die Teamrollen", "loses the team roles"), text: t("Die Person bleibt auf dem Server. Bots werden entfernt.", "The person stays on the server. Bots are removed.") },
    observe: { name: t("Nur melden", "Only report"), short: t("wird nur gemeldet", "is only reported"), text: t("Zum Testen. Es wird nichts gestoppt und nichts wiederhergestellt.", "For testing. Nothing is stopped and nothing is restored.") },
  }[response];
}

export function limitWords(rule: AreaRule, t: Copy): string {
  if (!rule.enabled) return t("Nicht geschützt", "Not protected");
  if (!rule.limit) return t("Ab der ersten Änderung", "From the first change");
  return t(`Bis ${rule.limit} in ${duration(rule.window, t)}`, `Up to ${rule.limit} in ${duration(rule.window, t)}`);
}

export function incidentWords(incident: NukeIncident, t: Copy): { ok: boolean; text: string } {
  switch (incident.result ?? incident.outcome) {
    case "banned": return { ok: true, text: t("Gebannt", "Banned") };
    case "kicked": return { ok: true, text: t("Vom Server entfernt", "Removed from the server") };
    case "stripped": return { ok: true, text: t("Teamrollen entzogen", "Team roles removed") };
    case "timed_out": return { ok: true, text: t("Eine Stunde Timeout", "Timed out for an hour") };
    case "gone": return { ok: true, text: t("Hat den Server verlassen", "Left the server") };
    case "stopped": return { ok: true, text: t("Gestoppt", "Stopped") };
    case "observed": return { ok: false, text: t("Nur gemeldet", "Only reported") };
    default: return { ok: false, text: t("Discord hat die Maßnahme verweigert", "Discord refused the action") };
  }
}

/** Two requests, because reports have their own settings on the bot. */
export function splitNuke(draft: Partial<NukeSettings>, saved: NukeSettings): { rules: Record<string, unknown>; alerts: Record<string, unknown> } {
  const rules: Record<string, unknown> = {}, alerts: Record<string, unknown> = {};
  for (const key of ["response", "restore", "trusted"] as const) if (draft[key] !== undefined) rules[key] = draft[key];
  if (draft.areas) rules.areas = Object.fromEntries(Object.entries(draft.areas).filter(([key, rule]) => JSON.stringify(rule) !== JSON.stringify(saved.areas[key])));
  if (draft.exceptions) {
    const next = draft.exceptions;
    rules.exceptions = Object.fromEntries([...Object.keys(saved.exceptions).filter((id) => !next[id]).map((id) => [id, null]),
      ...Object.entries(next).filter(([id, areas]) => JSON.stringify([...areas].sort()) !== JSON.stringify([...(saved.exceptions[id] ?? [])].sort()) || !saved.exceptions[id])]);
  }
  if (draft.reports !== undefined) alerts.enabled = draft.reports;
  for (const key of ["channel_id", ...ALERTS] as const) if (draft[key] !== undefined) alerts[key] = draft[key];
  return { rules, alerts };
}

// ── AutoMod ─────────────────────────────────────────────────────────

export const MOD_ACTIONS = ["log", "delete", "warn", "mute", "kick", "ban"] as const;
export type ModAction = (typeof MOD_ACTIONS)[number];
export type ModRule = Readonly<{ enabled: boolean; punishment: ModAction; threshold: number; window: number; duration: number }>;
export type RuleInfo = Readonly<{ key: string; name: Words; text: Words; unit: Words; min: number; max: number; hasWindow: boolean; recommended: boolean; defaults: { threshold: number; window: number; duration: number } }>;
export type WordRule = Readonly<{ id?: string; name: string; words: readonly string[]; whole: boolean; enabled: boolean; punishment: ModAction; duration: number }>;
export type ModSettings = Readonly<{
  rules: Readonly<Record<string, ModRule>>; words: readonly WordRule[]; ignored_roles: readonly string[]; ignored_channels: readonly string[];
  log_channel: string | null; protect_staff: boolean; notify: boolean; allowed_domains: readonly string[]; explicit: boolean;
}>;
export type ModEvent = Readonly<{ id: string; at: number; person: Person; rules: readonly Words[]; action: ModAction; result: string; messages: number; channel: string | null }>;
export type ModState = Readonly<{
  current: boolean; configured: boolean; enabled: boolean; settings: ModSettings; rules: readonly RuleInfo[]; events: readonly ModEvent[]; issues: readonly Issue[];
  stats: { total: number; week: number; messages: number; perRule: Readonly<Record<string, number>> }; eventDays: number; logName: string | null;
  limits: { words: number; wordRules: number; word: number; domains: number };
}>;
const action = (value: unknown): ModAction => (MOD_ACTIONS.includes(value as ModAction) ? value as ModAction : "mute");

export function readAutomod(data: any): ModState {
  const current = number(data?.version) >= 2;
  return {
    current, configured: !current || Boolean(data.configured), enabled: Boolean(data?.enabled),
    settings: {
      rules: Object.fromEntries(list(data?.rules).map((rule) => [String(rule.key), { enabled: Boolean(rule.enabled), punishment: action(rule.punishment), threshold: number(rule.threshold), window: number(rule.window) || 10, duration: number(rule.duration) || 1 }])),
      words: list(data?.words).map((rule) => ({ id: String(rule.id), name: text(rule.name), words: list(rule.words).map(String), whole: rule.whole !== false, enabled: rule.enabled !== false, punishment: action(rule.punishment), duration: number(rule.duration) || 10 })),
      ignored_roles: list(data?.ignored_roles).map(String), ignored_channels: list(data?.ignored_channels).map(String), log_channel: data?.log_channel ? String(data.log_channel) : null,
      protect_staff: data?.protect_staff !== false, notify: data?.notify !== false, allowed_domains: list(data?.allowed_domains).map(String), explicit: Boolean(data?.explicit),
    },
    rules: list(data?.rules).map((rule) => ({
      key: String(rule.key), name: [text(rule.de) || text(rule.label), text(rule.en) || text(rule.label)], text: [text(rule.de_text) || text(rule.description), text(rule.en_text) || text(rule.description)],
      unit: [text(rule.de_unit), text(rule.en_unit)], min: number(rule.threshold_min) || 1, max: number(rule.threshold_max) || 100, hasWindow: Boolean(rule.has_window), recommended: Boolean(rule.recommended),
      defaults: { threshold: number(rule.defaults?.threshold), window: number(rule.defaults?.window) || 10, duration: number(rule.defaults?.duration) || 1 },
    })),
    events: list(data?.events).map((row) => ({
      id: String(row.id), at: number(row.at), person: { id: String(row.user_id ?? ""), name: row.name || null, avatar: row.avatar || null }, rules: list(row.rules).map((rule) => [text(rule.de), text(rule.en)] as const),
      action: action(row.action), result: text(row.result), messages: number(row.messages) || 1, channel: row.channel || null,
    })),
    issues: issues(data?.issues), eventDays: number(data?.event_days) || 30, logName: data?.log_channel_info?.name || null,
    stats: { total: number(data?.stats?.total), week: number(data?.stats?.week), messages: number(data?.stats?.messages), perRule: Object.fromEntries(Object.entries(data?.stats?.per_rule ?? {}).map(([key, value]) => [key, number(value)])) },
    limits: { words: number(data?.limits?.words) || 50, wordRules: number(data?.limits?.word_rules) || 10, word: number(data?.limits?.word) || 60, domains: number(data?.limits?.domains) || 50 },
  };
}

export function modActionWords(value: ModAction, t: Copy) {
  return {
    log: { name: t("Nur protokollieren", "Only log"), text: t("Die Nachricht bleibt stehen. Gut zum Testen.", "The message stays. Good for testing.") },
    delete: { name: t("Löschen", "Delete"), text: t("Die Nachricht verschwindet, sonst passiert nichts.", "The message disappears, nothing else happens.") },
    warn: { name: t("Verwarnen", "Warn"), text: t("Löschen und eine Verwarnung als Direktnachricht.", "Delete and send a warning as a direct message.") },
    mute: { name: t("Timeout", "Timeout"), text: t("Löschen, und die Person kann eine Weile nicht schreiben.", "Delete, and the person cannot write for a while.") },
    kick: { name: t("Kicken", "Kick"), text: t("Löschen und vom Server entfernen.", "Delete and remove from the server.") },
    ban: { name: t("Bannen", "Ban"), text: t("Löschen und dauerhaft sperren.", "Delete and block for good.") },
  }[value];
}

export function modResult(event: ModEvent, t: Copy): { ok: boolean; text: string } {
  const done = { log: t("Protokolliert", "Logged"), delete: t("Gelöscht", "Deleted"), warn: t("Verwarnt", "Warned"), mute: t("Timeout", "Timed out"), kick: t("Gekickt", "Kicked"), ban: t("Gebannt", "Banned") }[event.action];
  if (!event.result.startsWith("failed")) return { ok: true, text: done };
  const why = { "failed:rank": t("steht nicht unter der Bot-Rolle", "is not below the bot role"), "failed:permission": t("dem Bot fehlt das Recht", "the bot lacks the permission") }[event.result] ?? t("Discord hat es verweigert", "Discord refused it");
  return { ok: false, text: `${modActionWords(event.action, t).name}: ${why}` };
}

/** "https://www.Example.com/page" and "example.com" are the same entry. Null if it is none. */
export function domainOf(value: string): string | null {
  const host = value.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, "").split(/[/?#]/)[0].replace(/^.*@/, "").replace(/:\d+$/, "").replace(/^www\./, "");
  return /^(?=.{4,253}$)(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}][\p{L}\p{N}-]{1,62}$/u.test(host) ? host : null;
}
