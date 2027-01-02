/** Reads what the bot says about auto roles. Bots before version 2 only know the two lists. */
import type { Copy, Person } from "@/lib/community-events";
import { roleColour } from "@/lib/role-panels";

export type AutoGroup = "humans" | "bots";
export type AutoRole = Readonly<{ id: string; name: string | null; colour: string | null; problem: string | null; powerful: boolean }>;
export type AutoSettings = Readonly<{
  humans: readonly string[]; bots: readonly string[]; humans_enabled: boolean; bots_enabled: boolean; delay: number; min_account_days: number;
  wait_for_rules: boolean; exempt_users: readonly string[]; log_channel_id: string | null; log_given: boolean; log_failed: boolean; retry: boolean;
}>;
export type AutoState = Readonly<{
  current: boolean; configured: boolean; max: number; settings: AutoSettings; roles: readonly AutoRole[]; exemptPeople: readonly Person[];
  logProblem: string | null; canManage: boolean; botRole: string | null; screening: boolean; waiting: number;
  days: ReadonlyArray<{ day: string; given: number; failed: number }>; given: number; failed: number; lastError: string | null;
}>;
export const GROUPS: readonly AutoGroup[] = ["humans", "bots"];

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const number = (value: unknown) => Number(value) || 0;

export function readAutorole(data: any): AutoState {
  const current = number(data?.version) >= 2, settings = data?.settings || {};
  const humans = list(data?.humans).map(String), bots = list(data?.bots).map(String);
  return {
    current, configured: current ? Boolean(data.configured) : humans.length + bots.length > 0, max: number(data?.max_roles) || 3,
    settings: {
      humans, bots, humans_enabled: settings.humans_enabled !== false, bots_enabled: settings.bots_enabled !== false, delay: number(settings.delay),
      min_account_days: number(settings.min_account_days), wait_for_rules: Boolean(settings.wait_for_rules), exempt_users: list(settings.exempt_users).map(String),
      log_channel_id: settings.log_channel_id ? String(settings.log_channel_id) : null, log_given: settings.log_given !== false, log_failed: settings.log_failed !== false, retry: settings.retry !== false,
    },
    roles: [...list(data?.roles?.humans), ...list(data?.roles?.bots)].map((role) => ({ id: String(role.id), name: role.name || null, colour: roleColour(role.colour), problem: role.problem || null, powerful: Boolean(role.powerful) })),
    exemptPeople: list(data?.exempt_people).map((person) => ({ id: String(person.id), name: person.name || null, avatar: person.avatar || null })),
    logProblem: data?.log_channel?.problem || null, canManage: data?.can_manage !== false, botRole: data?.bot_role || null, screening: Boolean(data?.rules_screening), waiting: number(data?.waiting),
    days: list(data?.history?.days).map((day) => ({ day: String(day.day), given: number(day.given), failed: number(day.failed) })), given: number(data?.history?.given), failed: number(data?.history?.failed), lastError: data?.last_error || null,
  };
}

/** Rights that turn every newcomer into a team member. The same list as in bot/utils/boost_service.py. */
const POWERFUL = [0x8, 0x20, 0x10000000, 0x10, 0x20000000, 0x4, 0x2, 0x10000000000, 0x2000, 0x20000].reduce((sum, bit) => sum | BigInt(bit), BigInt(0));
export const isPowerful = (permissions: unknown): boolean => {
  try { return permissions ? (BigInt(String(permissions)) & POWERFUL) !== BigInt(0) : false; } catch { return false; }
};

export function delayWords(seconds: number, t: Copy): string {
  if (!seconds) return t("Sofort", "Immediately");
  if (seconds < 60) return t(`Nach ${seconds} Sekunden`, `After ${seconds} seconds`);
  if (seconds < 3600) { const minutes = Math.round(seconds / 60); return minutes === 1 ? t("Nach 1 Minute", "After 1 minute") : t(`Nach ${minutes} Minuten`, `After ${minutes} minutes`); }
  const hours = Math.round(seconds / 3600);
  return hours === 1 ? t("Nach 1 Stunde", "After 1 hour") : t(`Nach ${hours} Stunden`, `After ${hours} hours`);
}
