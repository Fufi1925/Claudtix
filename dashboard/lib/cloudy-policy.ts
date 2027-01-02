/**
 * Which registered actions Cloudy may run, and which need a confirmation.
 * Pure rules shared by the browser and the server; the server's answer counts.
 */
import {
  cloudyFieldRule,
  validCloudyValue,
  type CloudyChangeValue,
} from "./cloudy-intent";

export type CloudyMode = "auto" | "ask" | "chat";
export type CloudyWrite = Readonly<{
  path: string;
  method: "PATCH" | "POST";
  body: Readonly<Record<string, unknown>>;
}>;
export type CloudyWriteTarget = Readonly<{
  guildId: string;
  /** A module key, or "moderation". */
  module: string;
  fields: ReadonlyArray<string>;
  /** True only for an easily reversible change without security impact. */
  harmless: boolean;
}>;

export const CLOUDY_READONLY_GUILD = "1530378233579704370";
export const CLOUDY_MAX_WRITES = 16;

/**
 * Modules without influence on roles, access or protection. A new module is
 * available to Cloudy at once, but asks first until it is listed here.
 */
export const CLOUDY_HARMLESS_MODULES: ReadonlySet<string> = new Set([
  "activity-check", "applications", "autoreact", "autoresponder", "booster",
  "counting", "custom-commands", "giveaways", "invites", "j2c", "joindm",
  "leave", "leveling", "music", "notify", "server-stats", "shifts", "sticky",
  "supportqueue", "teamlist", "teamupdate", "tickets", "todo", "tracking",
  "welcome",
]);

const ID = "([1-9][0-9]{16,19})";
/** The complete list of endpoints Cloudy can write to. Everything else fails. */
const WRITES: ReadonlyArray<{
  method: CloudyWrite["method"];
  path: RegExp;
  module: (match: RegExpMatchArray) => string;
}> = [
  { method: "PATCH", path: new RegExp(`^/guilds/${ID}/modules/([a-z0-9-]{1,40})$`), module: (match) => match[2] },
  { method: "PATCH", path: new RegExp(`^/antinuke/${ID}$`), module: () => "antinuke" },
  { method: "PATCH", path: new RegExp(`^/automod/${ID}$`), module: () => "automod" },
  { method: "PATCH", path: new RegExp(`^/leveling/${ID}$`), module: () => "leveling" },
  { method: "PATCH", path: new RegExp(`^/verify/${ID}$`), module: () => "verification" },
  { method: "PATCH", path: new RegExp(`^/server-stats/${ID}$`), module: () => "server-stats" },
  { method: "PATCH", path: new RegExp(`^/guilds/${ID}/(welcome|autorole)$`), module: (match) => match[2] },
  { method: "POST", path: new RegExp(`^/guilds/${ID}/prefix$`), module: () => "prefix" },
];
const MEMBER_ACTIONS = new Set(["ban", "kick", "mute", "unmute", "warn"]);
const snowflake = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9][0-9]{14,21}$/.test(value);
const reason = (value: unknown) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 500;
const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function moderationTarget(write: CloudyWrite): CloudyWriteTarget | null {
  const { body } = write;
  const keys = Object.keys(body);
  if (write.method !== "POST" || !snowflake(body.user_id) || !reason(body.reason)) return null;
  const warning = write.path.match(new RegExp(`^/moderation/${ID}/warnings$`));
  if (warning) {
    if (keys.some((key) => !["user_id", "reason"].includes(key))) return null;
    return { guildId: warning[1], module: "moderation", fields: ["warn"], harmless: false };
  }
  if (write.path !== "/admin/member-action" || !snowflake(body.guild_id)) return null;
  if (keys.some((key) => !["guild_id", "user_id", "action", "reason", "duration_minutes"].includes(key))) return null;
  if (typeof body.action !== "string" || !MEMBER_ACTIONS.has(body.action)) return null;
  const minutes = body.duration_minutes;
  if (body.action === "mute"
    ? !Number.isSafeInteger(minutes) || Number(minutes) < 1 || Number(minutes) > 40320
    : minutes !== undefined) return null;
  return { guildId: body.guild_id, module: "moderation", fields: [body.action], harmless: false };
}

/** Resolve one write against the registry. Null means: not an action of Cloudy. */
export function cloudyWriteTarget(value: unknown): CloudyWriteTarget | null {
  if (!record(value) || !record(value.body) || typeof value.path !== "string") return null;
  if (value.method !== "PATCH" && value.method !== "POST") return null;
  const write = value as unknown as CloudyWrite;
  if (write.path.length > 200) return null;
  const moderation = moderationTarget(write);
  if (moderation) return moderation;
  for (const entry of WRITES) {
    const match = write.method === entry.method && write.path.match(entry.path);
    if (!match) continue;
    const moduleKey = entry.module(match);
    const isSwitch = write.path.includes("/modules/");
    const fields = Object.entries(write.body);
    if (!fields.length || fields.length > 8) return null;
    let harmless = CLOUDY_HARMLESS_MODULES.has(moduleKey);
    for (const [key, next] of fields) {
      // Anti-Nuke calls its own master switch "status".
      const field = moduleKey === "antinuke" && key === "status" ? "enabled" : key;
      if (isSwitch && field !== "enabled") return null;
      const rule = cloudyFieldRule(moduleKey, field);
      if (!rule || !validCloudyValue(rule, next as CloudyChangeValue)) return null;
      // Switching something off stops it for the whole server.
      if (field === "enabled" && next !== true) harmless = false;
      // A statistic that is switched off takes its Discord channel with it.
      if (moduleKey === "server-stats" && next !== true) harmless = false;
      if (rule.kind === "role" || rule.kind === "roles") harmless = false;
    }
    return { guildId: match[1], module: moduleKey, fields: fields.map(([key]) => key), harmless };
  }
  return null;
}

export type CloudyWritePlan = Readonly<{
  guildId: string;
  targets: ReadonlyArray<CloudyWriteTarget>;
  confirm: boolean;
}>;

/** One plan always belongs to exactly one server. */
export function cloudyWritePlan(writes: unknown, review = false): CloudyWritePlan | null {
  if (!Array.isArray(writes) || !writes.length || writes.length > CLOUDY_MAX_WRITES) return null;
  const targets: CloudyWriteTarget[] = [];
  for (const write of writes) {
    const target = cloudyWriteTarget(write);
    if (!target || (targets[0] && target.guildId !== targets[0].guildId)) return null;
    targets.push(target);
  }
  const modules = new Set(targets.map((target) => target.module));
  const fields = targets.reduce((sum, target) => sum + target.fields.length, 0);
  return {
    guildId: targets[0].guildId,
    targets,
    confirm: review || targets.some((target) => !target.harmless) || modules.size > 2 || fields > 4,
  };
}

/** A route Cloudy may lead to. Pages still check access themselves. */
export function cloudyDestinationScope(path: string): "public" | "guild" | "admin" | null {
  if (!/^\/(?!\/)[A-Za-z0-9_/#-]*$/.test(path) || path.length > 200) return null;
  const clean = path.split("#", 1)[0];
  if (/^\/dashboard\/admin(?:\/|$)/.test(clean)) return "admin";
  if (/^\/dashboard\/guild\//.test(clean))
    return new RegExp(`^/dashboard/guild/${ID}(?:/|$)`).test(clean) ? "guild" : null;
  return "public";
}
