/** Reads the jail answer of the bot. Bots before version 2 send fewer details. */

export type JailPerson = Readonly<{ id: string; name: string | null; avatar: string | null }>;
export type JailRole = Readonly<{ id: string; name: string | null; missing: boolean; colour: number }>;
export type JailInmate = Readonly<{
  id: string; name: string | null; avatar: string | null; left: boolean; moderator: JailPerson | null;
  reason: string; startedAt: number; endsAt: number | null; roles: ReadonlyArray<JailRole>;
}>;
export type JailStay = Readonly<{
  id: string; person: JailPerson; moderator: JailPerson | null; releaser: JailPerson | null;
  reason: string; startedAt: number; releasedAt: number; outcome: string;
}>;
export type JailJob = Readonly<{ running: boolean; done: number; total: number; failed: number }>;
export type JailState = Readonly<{
  /** False while the bot still runs the former version. */
  current: boolean;
  settings: JailSettings;
  inmates: ReadonlyArray<JailInmate>;
  history: ReadonlyArray<JailStay>;
  historyDays: number;
  month: number;
  week: ReadonlyArray<number>;
  health: Readonly<{ role: string | null; channel: string | null; manageRoles: boolean; manageChannels: boolean }>;
  open: ReadonlyArray<{ id: string; name: string }>;
  openTotal: number;
  protectedTotal: number;
  job: JailJob | null;
  configured: boolean;
  /** Difference between the bot's clock and this device in seconds. */
  offset: number;
}>;
export type JailSettings = Readonly<{
  jail_role: string | null; jail_channel: string | null; mod_role: string | null; log_channel: string | null;
  notify_member: boolean; notify_channel: boolean;
}>;

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);
const id = (value: any): string | null => {
  const found = value && typeof value === "object" ? value.id : value;
  return found ? String(found) : null;
};
const person = (value: any, fallback = ""): JailPerson => ({
  id: String(value?.id || fallback), name: value?.name || null, avatar: value?.avatar || null,
});

/** The former bot wrote UTC times without a zone. */
function legacyEpoch(value: unknown) {
  const text = String(value || "");
  const time = Date.parse(/(?:Z|[+-]\d\d:\d\d)$/.test(text) ? text : `${text}Z`);
  return Number.isFinite(time) ? Math.floor(time / 1000) : 0;
}

export function readJail(data: any, now = Date.now() / 1000): JailState {
  const current = Number(data?.version) >= 2;
  const inmates = list(data?.inmates).map((row): JailInmate => {
    const startedAt = current ? Number(row.started_at) || 0 : legacyEpoch(row.jailed_at);
    return {
      id: String(row.user_id), name: row.left ? null : row.name || null, avatar: row.avatar || null, left: Boolean(row.left),
      moderator: current ? (row.moderator ? person(row.moderator) : null) : row.mod_name ? { id: String(row.mod_id || ""), name: row.mod_name, avatar: null } : null,
      reason: row.reason === "No reason provided" ? "" : String(row.reason || ""), startedAt,
      endsAt: current ? Number(row.ends_at) || null : row.duration ? startedAt + Number(row.duration) : null,
      roles: list(row.roles).map((role) => ({ id: String(role.id), name: role.name || null, missing: Boolean(role.missing), colour: Number(role.colour) || 0 })),
    };
  });
  const health = data?.health;
  return {
    current, inmates,
    settings: {
      jail_role: id(data?.jail_role), jail_channel: id(data?.jail_channel), mod_role: id(data?.mod_role), log_channel: id(data?.log_channel),
      notify_member: data?.notify_member !== false, notify_channel: data?.notify_channel !== false,
    },
    history: list(data?.history).map((row, index) => ({
      id: `${row.user_id}-${row.released_at}-${index}`, person: person(row.person, row.user_id),
      moderator: row.moderator ? person(row.moderator) : null, releaser: row.releaser ? person(row.releaser) : null,
      reason: String(row.reason || ""), startedAt: Number(row.started_at) || 0, releasedAt: Number(row.released_at) || 0, outcome: String(row.outcome || ""),
    })),
    historyDays: Number(data?.history_days) || 0,
    month: Number(data?.stats?.month) || 0,
    week: list(data?.stats?.week).map((value) => Number(value) || 0),
    health: { role: health?.role || null, channel: health?.channel || null, manageRoles: health?.manage_roles !== false, manageChannels: health?.manage_channels !== false },
    open: list(data?.channels?.open).map((channel) => ({ id: String(channel.id), name: String(channel.name) })),
    openTotal: Number(data?.channels?.open_total) || 0,
    protectedTotal: Number(data?.channels?.protected) || 0,
    job: data?.job ? { running: Boolean(data.job.running), done: Number(data.job.done) || 0, total: Number(data.job.total) || 0, failed: Number(data.job.failed) || 0 } : null,
    configured: current ? Boolean(data?.configured) : Boolean(id(data?.jail_role) && id(data?.jail_channel)),
    offset: data?.server_time ? Number(data.server_time) - Math.floor(now) : 0,
  };
}

type Copy = (de: string, en: string) => string;

/** What is wrong and what helps. Codes come from bot/utils/jail_service.py. */
export function jailProblem(code: string | null, t: Copy): string | null {
  switch (code) {
    case null: return null;
    case "not_configured": return t("Noch nicht ausgewählt.", "Not selected yet.");
    case "role_missing": return t("Die Rolle wurde gelöscht. Wähle eine andere.", "The role was deleted. Choose another one.");
    case "channel_missing": return t("Der Kanal wurde gelöscht. Wähle einen anderen.", "The channel was deleted. Choose another one.");
    case "role_high": return t("Sie steht über der Bot-Rolle. Schiebe die Bot-Rolle in Discord darüber.", "It is above the bot role. Move the bot role above it in Discord.");
    case "role_managed": return t("Sie gehört einer Integration. Wähle eine andere.", "It belongs to an integration. Choose another one.");
    case "role_admin": return t("Sie hat Administratorrechte. Nimm ihr diese Rechte in Discord.", "It has administrator permissions. Remove them in Discord.");
    case "no_manage_roles": return t("Dem Bot fehlt „Rollen verwalten“.", "The bot needs “Manage Roles”.");
    default: return t("Bitte prüfe diese Einstellung.", "Please check this setting.");
  }
}

export function jailOutcome(outcome: string, t: Copy): string {
  switch (outcome) {
    case "expired": return t("Zeit abgelaufen", "Time is up");
    case "manual": return t("Jail-Rolle in Discord entfernt", "Jail role removed in Discord");
    case "left": return t("Nicht mehr auf dem Server", "No longer on the server");
    case "banned": return t("Gebannt", "Banned");
    default: return t("Freigelassen", "Released");
  }
}

/** The two largest units are enough to read a duration at a glance. */
export function jailDuration(seconds: number, t: Copy): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60), rest = minutes % 60;
  const parts = [
    days ? (days === 1 ? t("1 Tag", "1 day") : t(`${days} Tage`, `${days} days`)) : "",
    hours ? (hours === 1 ? t("1 Stunde", "1 hour") : t(`${hours} Stunden`, `${hours} hours`)) : "",
    rest ? (rest === 1 ? t("1 Minute", "1 minute") : t(`${rest} Minuten`, `${rest} minutes`)) : "",
  ];
  return parts.filter(Boolean).slice(0, 2).join(", ");
}

export const JAIL_MAX_MINUTES = 365 * 1440;
