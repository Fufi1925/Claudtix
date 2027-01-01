import { useSyncExternalStore } from "react";
import { SYSTEM_REDUCED_MOTION_QUERY } from "./website-motion";

/** What the honeypot does with an account. The order is from mild to strict. */
export const HONEYPOT_ACTIONS = ["observe", "timeout", "kick", "softban", "ban"] as const;
export type HoneypotAction = (typeof HONEYPOT_ACTIONS)[number];
type Copy = (de: string, en: string) => string;

export type HoneypotSettings = {
  custom_channel_id: string | null;
  action: HoneypotAction;
  timeout_minutes: number;
  delete_days: number;
  whitelist_roles: string[];
  whitelist_users: string[];
  protect_staff: boolean;
  notify_member: boolean;
  log_channel_id: string | null;
  ping_role_id: string | null;
  notice_title: string | null;
  notice_text: string | null;
};
export type HoneypotIssue = { code: string; level: "error" | "warning" | "info"; text: [string, string] };
export type HoneypotEvent = {
  id: number; at: number; action: HoneypotAction; result: string; messages: number;
  person: { id: string; name: string | null; avatar: string | null };
};
export type HoneypotDay = { day: string; moderations: number | null; detections: number | null; messages: number | null };
export type HoneypotState = {
  /** False while an older bot answers that only knows channel, days and roles. */
  current: boolean;
  enabled: boolean;
  settings: HoneypotSettings;
  channelId: string | null;
  channelName: string | null;
  channels: { id: string; name: string; can_send: boolean }[];
  issues: HoneypotIssue[];
  total: number;
  week: number | null;
  detections: number | null;
  history: HoneypotDay[];
  events: HoneypotEvent[];
  eventDays: number;
  exempt: { id: string; name: string | null; avatar: string | null }[];
  language: "de" | "en";
  notices: Partial<Record<HoneypotAction, { title: string; text: string }>>;
  limits: { title: number; text: number };
};

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const count = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
const list = (value: unknown) => (Array.isArray(value) ? value : []);
const action = (value: unknown): HoneypotAction => (HONEYPOT_ACTIONS.includes(value as HoneypotAction) ? (value as HoneypotAction) : "softban");

export function readHoneypot(raw: any): HoneypotState {
  if (!raw || typeof raw.enabled !== "boolean") throw new Error("Invalid honeypot answer");
  const current = Array.isArray(raw.issues);
  const old: HoneypotIssue[] = [];
  if (!current && raw.channel_missing)
    old.push({ code: "channel_missing", level: "error", text: ["Den Köderkanal gibt es nicht mehr. Wähle einen anderen oder lass ihn neu anlegen.", "The bait channel no longer exists. Choose another one or have it created again."] });
  if (!current && raw.permissions?.ok === false)
    old.push({ code: "no_ban", level: "error", text: ["Dem Bot fehlt die Berechtigung „Mitglieder bannen“.", "The bot needs the “Ban Members” permission."] });
  return {
    current,
    enabled: raw.enabled,
    settings: {
      custom_channel_id: text(raw.custom_channel_id),
      action: action(raw.action),
      timeout_minutes: count(raw.timeout_minutes) ?? 1440,
      delete_days: count(raw.delete_days) ?? 1,
      whitelist_roles: list(raw.whitelist_roles).map(String),
      whitelist_users: list(raw.whitelist_users).map(String),
      protect_staff: raw.protect_staff !== false,
      notify_member: raw.notify_member !== false,
      log_channel_id: text(raw.log_channel_id),
      ping_role_id: text(raw.ping_role_id),
      notice_title: text(raw.notice_title),
      notice_text: text(raw.notice_text),
    },
    channelId: text(raw.channel_id),
    channelName: text(raw.channel_name),
    channels: list(raw.channels),
    issues: current ? raw.issues.map((item: any) => ({ code: String(item.code), level: item.level, text: [item.de, item.en] })) : old,
    total: count(raw.kicks) ?? 0,
    week: count(raw.stats?.moderations_7d),
    detections: count(raw.stats?.detections),
    history: list(raw.stats?.history),
    events: list(raw.events).map((item: any) => ({ id: item.id, at: item.at, action: action(item.action), result: String(item.result), messages: count(item.messages) ?? 1, person: item.person })),
    eventDays: count(raw.event_days) ?? 30,
    exempt: list(raw.exempt_members),
    language: raw.language === "de" ? "de" : "en",
    notices: raw.default_notices ?? {},
    limits: { title: count(raw.limits?.title) ?? 200, text: count(raw.limits?.text) ?? 1500 },
  };
}

export function honeypotAction(value: HoneypotAction, t: Copy): { name: string; short: string; text: string } {
  return {
    observe: { name: t("Nur beobachten", "Observe only"), short: t("Nichts passiert", "Nothing happens"), text: t("Kein Konto wird bestraft. Gut zum Ausprobieren.", "No account is punished. Good for a trial.") },
    timeout: { name: "Timeout", short: t("Wird stumm", "Gets muted"), text: t("Das Konto bleibt auf dem Server und kann eine Zeit lang nicht schreiben.", "The account stays on the server and cannot write for a while.") },
    kick: { name: "Kick", short: t("Wird entfernt", "Gets removed"), text: t("Das Konto verlässt den Server. Seine Nachrichten in anderen Kanälen bleiben.", "The account leaves the server. Its messages in other channels stay.") },
    softban: { name: "Softban", short: t("Wird entfernt, Spam gelöscht", "Removed, spam deleted"), text: t("Bannen, Nachrichten löschen, sofort entbannen. Wer gehackt wurde, kann zurückkommen.", "Ban, delete messages, unban right away. People whose account was hacked can come back.") },
    ban: { name: t("Bann", "Ban"), short: t("Dauerhaft gebannt", "Banned for good"), text: t("Das Konto bleibt gebannt, bis dein Team es entbannt.", "The account stays banned until your team lifts it.") },
  }[value];
}

/** One sentence for what happened to a single account. */
export function honeypotResult(event: Pick<HoneypotEvent, "action" | "result">, t: Copy): { ok: boolean; text: string } {
  if (event.result === "observed") return { ok: true, text: t("Nur beobachtet", "Only observed") };
  if (event.result === "done")
    return { ok: true, text: { observe: t("Nur beobachtet", "Only observed"), timeout: t("Im Timeout", "Timed out"), kick: t("Vom Server entfernt", "Removed from the server"), softban: t("Entfernt und wieder entbannt", "Removed and unbanned"), ban: t("Gebannt", "Banned") }[event.action] };
  const reason = event.result.split(":")[1];
  return { ok: false, text: {
    rank: t("Nicht möglich: Die Rolle steht über der Bot-Rolle", "Not possible: the role is above the bot role"),
    no_ban: t("Nicht möglich: Dem Bot fehlt „Mitglieder bannen“", "Not possible: the bot lacks “Ban Members”"),
    no_kick: t("Nicht möglich: Dem Bot fehlt „Mitglieder kicken“", "Not possible: the bot lacks “Kick Members”"),
    no_timeout: t("Nicht möglich: Dem Bot fehlt „Mitglieder im Timeout“", "Not possible: the bot lacks “Timeout Members”"),
  }[reason] ?? t("Discord hat die Maßnahme abgelehnt", "Discord refused the action") };
}

// ── public numbers ──────────────────────────────────────────────────

export const HONEYPOT_METRICS = ["moderations", "detections", "messages", "servers"] as const;
export type HoneypotMetric = (typeof HONEYPOT_METRICS)[number];
export type PublicHoneypotDay = { day: string } & Record<HoneypotMetric, number | null>;
export type PublicHoneypot = {
  total: number; servers: number; active: number | null; week: number; weekServers: number;
  detections: number | null; messages: number | null;
  history: PublicHoneypotDay[]; since: string; detailsSince: string | null; updated: string;
};

/** Numbers an older bot does not send stay null and are left out on the page. */
export function readPublicHoneypot(raw: any): PublicHoneypot {
  if (!raw || count(raw.total_moderations) === null || !Array.isArray(raw.history)) throw new Error("Invalid statistics");
  return {
    total: raw.total_moderations, servers: count(raw.total_servers) ?? 0, active: count(raw.active_honeypots),
    week: count(raw.moderations_7d) ?? 0, weekServers: count(raw.triggered_servers_7d) ?? 0,
    detections: count(raw.total_detections), messages: count(raw.total_messages),
    history: raw.history.map((point: any) => ({ day: String(point.day), moderations: count(point.moderations), detections: count(point.detections), messages: count(point.messages), servers: count(point.servers) })),
    since: raw.tracking_since, detailsSince: text(raw.details_since), updated: raw.updated_at,
  };
}

export type HoneypotBar = { from: string; to: string; value: number | null };
/** Days as they are, or whole weeks ending today. A week without any counted day stays unknown. */
export function honeypotBars(history: PublicHoneypotDay[], metric: HoneypotMetric, days: number): HoneypotBar[] {
  const shown = history.slice(-days);
  // Servers cannot be added up over days: the same server would count several times.
  const size = days > 31 && metric !== "servers" ? 7 : 1;
  const bars: HoneypotBar[] = [];
  for (let end = shown.length; end > 0; end -= size) {
    const part = shown.slice(Math.max(0, end - size), end);
    const known = part.map((point) => point[metric]).filter((value): value is number => value !== null);
    bars.unshift({ from: part[0].day, to: part[part.length - 1].day, value: known.length ? known.reduce((sum, value) => sum + value, 0) : null });
  }
  return bars;
}

/** A round top for the axis, never below 4, so single hits do not look like a flood. */
export function honeypotScale(values: (number | null)[]): number {
  const top = Math.max(4, ...values.map((value) => value ?? 0));
  const unit = 10 ** Math.floor(Math.log10(top));
  return [1, 2, 4, 5, 8, 10].map((step) => step * unit).find((step) => step >= top && step % 2 === 0) ?? 10 * unit;
}

const watch = (change: () => void) => {
  const media = window.matchMedia(SYSTEM_REDUCED_MOTION_QUERY);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
};
/** The honeypot pages respect the setting of the device. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(watch, () => window.matchMedia(SYSTEM_REDUCED_MOTION_QUERY).matches, () => false);
}
