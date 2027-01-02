import { TOGGLEABLE_GUILD_MODULES } from "@/lib/guild-modules";

/** An intent is a description, never a URL, API method or executable code. */
export type CloudyChangeValue = string | number | boolean | null | string[];
export type CloudyChange = Readonly<{
  module: string;
  field: string;
  value: CloudyChangeValue;
}>;
export type CloudyModerationAction =
  | "ban"
  | "kick"
  | "mute"
  | "unmute"
  | "warn";
export type CloudyIntent = Readonly<{
  kind: "navigate" | "configure" | "moderate" | "search" | "back" | "ui";
  destination?: string;
  guild_query?: string;
  changes?: ReadonlyArray<CloudyChange>;
  moderation?: Readonly<{
    action: CloudyModerationAction;
    member_query: string;
    reason?: string;
    duration_minutes?: number;
  }>;
  /** Controls of the page this message was sent from; never selectors or code. */
  steps?: ReadonlyArray<CloudyStep>;
  /** Suggested by the language model: every change needs a confirmation. */
  review?: boolean;
  question?: string;
}>;
export type CloudyStepAction = "press" | "on" | "off" | "choose" | "fill";
export type CloudyStep = Readonly<{
  control: string;
  action: CloudyStepAction;
  value?: string;
}>;
export type CloudyGuild = Readonly<{
  id: string;
  name: string;
  can_open: boolean;
}>;

export type CloudyFieldRule = Readonly<{
  kind:
    | "boolean"
    | "string"
    | "integer"
    | "enum"
    | "channel"
    | "category"
    | "role"
    | "roles"
    | "image";
  min?: number;
  max?: number;
  values?: ReadonlyArray<string>;
  nullable?: boolean;
}>;

const boolean: CloudyFieldRule = { kind: "boolean" };
const text = (max: number): CloudyFieldRule => ({ kind: "string", max });
const integer = (max: number): CloudyFieldRule => ({
  kind: "integer",
  min: 0,
  max,
});
const channel: CloudyFieldRule = { kind: "channel", nullable: true };
const role: CloudyFieldRule = { kind: "role", nullable: true };

/** This same bounded registry is supplied to the planner. Unknown fields fail closed. */
export const CLOUDY_ACTION_FIELDS: Readonly<
  Record<string, Readonly<Record<string, CloudyFieldRule>>>
> = {
  // Multi-panel configuration needs an explicit panel/category target. The
  // current intent schema supports only the tickets module switch.
  prefix: { prefix: { kind: "string", min: 1, max: 10 } },
  leveling: {
    min_xp: integer(10000),
    max_xp: integer(10000),
    cooldown_seconds: integer(86400),
    channel_id: channel,
    announce_mode: { kind: "enum", values: ["channel", "dm", "off"] },
    level_message: { kind: "string", min: 1, max: 1000 },
    thumbnail_enabled: boolean,
    delete_command_message: boolean,
    stack_roles: boolean,
    card_style: { kind: "enum", values: ["image", "text"] },
    delete_after: integer(86400),
    command_delete_after: integer(86400),
    embed_color: integer(0xffffff),
  },
  welcome: {
    welcome_message: text(2000),
    channel_id: channel,
    welcome_type: { kind: "enum", values: ["simple", "embed"] },
    auto_delete_duration: { ...integer(86400), nullable: true },
  },
  autorole: {
    bots: { kind: "roles", max: 25 },
    humans: { kind: "roles", max: 25 },
  },
  "server-stats": Object.fromEntries(
    ["humans", "bots", "boosts", "online", "roles", "channels"].map((kind) => [`${kind}_enabled`, boolean]),
  ),
  verification: {
    verification_channel_id: channel,
    log_channel_id: channel,
    verified_role_id: role,
    unverified_role_id: role,
  },
};

export function cloudyFieldRule(
  module: string,
  field: string,
): CloudyFieldRule | null {
  if (module === "ai-chat") return null;
  if (field === "enabled" && TOGGLEABLE_GUILD_MODULES.has(module))
    return boolean;
  if (!Object.prototype.hasOwnProperty.call(CLOUDY_ACTION_FIELDS, module))
    return null;
  const fields = CLOUDY_ACTION_FIELDS[module];
  return Object.prototype.hasOwnProperty.call(fields, field)
    ? fields[field]
    : null;
}

export function validCloudyValue(
  rule: CloudyFieldRule,
  value: unknown,
): value is CloudyChangeValue {
  if (value === null) return Boolean(rule.nullable);
  if (rule.kind === "boolean") return typeof value === "boolean";
  if (rule.kind === "integer")
    return (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= (rule.min ?? 0) &&
      value <= (rule.max ?? Number.MAX_SAFE_INTEGER)
    );
  if (rule.kind === "roles")
    return (
      Array.isArray(value) &&
      value.length <= (rule.max ?? 25) &&
      value.every(
        (entry) =>
          typeof entry === "string" &&
          entry.trim().length > 0 &&
          entry.length <= 200,
      )
    );
  if (typeof value !== "string") return false;
  if (rule.kind === "enum") return Boolean(rule.values?.includes(value));
  if (
    rule.kind === "channel" ||
    rule.kind === "category" ||
    rule.kind === "role"
  )
    return value.trim().length > 0 && value.length <= 200;
  if (rule.kind === "image") {
    if (value === "") return false; // Existing ticket PATCH does not clear these fields.
    try {
      const url = new URL(value);
      return (
        value.length <= 400 &&
        url.protocol === "https:" &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }
  return value.length >= (rule.min ?? 0) && value.length <= (rule.max ?? 2000);
}

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const short = (value: unknown, max: number) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max
    ? value.trim()
    : undefined;

/** Reject an entire malformed plan; never silently execute its remaining subset. */
export function normalizeCloudyIntent(value: unknown): CloudyIntent | null {
  if (
    !record(value) ||
    !["navigate", "configure", "moderate", "search", "back", "ui"].includes(
      String(value.kind),
    )
  )
    return null;
  const kind = value.kind as CloudyIntent["kind"];
  const destination = short(value.destination, 100);
  if (destination && !/^[a-z0-9][a-z0-9_-]*$/.test(destination)) return null;
  const guild_query = short(value.guild_query, 200);
  const question = short(value.question, 600);
  let changes: CloudyChange[] | undefined;
  if (value.changes !== undefined) {
    if (!Array.isArray(value.changes) || value.changes.length > 8) return null;
    changes = [];
    const keys = new Set<string>();
    for (const change of value.changes) {
      if (!record(change)) return null;
      const moduleKey = short(change.module, 80),
        field = short(change.field, 80);
      if (!moduleKey || !field || keys.has(`${moduleKey}:${field}`))
        return null;
      const rule = cloudyFieldRule(moduleKey, field);
      if (!rule || !validCloudyValue(rule, change.value)) return null;
      keys.add(`${moduleKey}:${field}`);
      changes.push(
        Object.freeze({
          module: moduleKey,
          field,
          value: Array.isArray(change.value)
            ? (Object.freeze([...change.value]) as unknown as string[])
            : change.value,
        }),
      );
    }
  }
  let moderation: CloudyIntent["moderation"];
  if (value.moderation !== undefined) {
    if (!record(value.moderation)) return null;
    const action = value.moderation.action;
    if (!["ban", "kick", "mute", "unmute", "warn"].includes(String(action)))
      return null;
    const member_query = short(value.moderation.member_query, 200);
    if (!member_query) return null;
    const reason = short(value.moderation.reason, 500);
    const duration = value.moderation.duration_minutes;
    if (
      duration !== undefined &&
      (typeof duration !== "number" ||
        !Number.isSafeInteger(duration) ||
        duration < 1 ||
        duration > 40320)
    )
      return null;
    moderation = Object.freeze({
      action: action as CloudyModerationAction,
      member_query,
      ...(reason ? { reason } : {}),
      ...(typeof duration === "number" ? { duration_minutes: duration } : {}),
    });
  }
  let steps: CloudyStep[] | undefined;
  if (value.steps !== undefined) {
    if (kind !== "ui" || !Array.isArray(value.steps) || !value.steps.length || value.steps.length > 5)
      return null;
    steps = [];
    for (const step of value.steps) {
      if (!record(step) || typeof step.control !== "string" || !/^c\d{1,3}$/.test(step.control)) return null;
      const action = step.action as CloudyStepAction;
      if (!["press", "on", "off", "choose", "fill"].includes(action)) return null;
      const needsValue = action === "choose" || action === "fill";
      if (needsValue ? typeof step.value !== "string" || step.value.length > 500 : step.value !== undefined) return null;
      steps.push(Object.freeze({ control: step.control, action, ...(needsValue ? { value: step.value as string } : {}) }));
    }
  }
  if (kind === "ui" && !steps && !question) return null;
  if (kind === "configure" && !changes?.length && !question) return null;
  if (kind === "moderate" && !moderation && !question) return null;
  if (kind !== "configure" && changes?.length) return null;
  if (kind !== "moderate" && moderation) return null;
  return Object.freeze({
    kind,
    ...(destination ? { destination } : {}),
    ...(guild_query ? { guild_query } : {}),
    ...(changes ? { changes: Object.freeze(changes) } : {}),
    ...(moderation ? { moderation } : {}),
    ...(steps ? { steps: Object.freeze(steps) } : {}),
    ...(value.review === true ? { review: true } : {}),
    ...(question ? { question } : {}),
  });
}

/** Names remain display strings. Discord IDs always remain strings, never numbers. */
export function normalizeCloudyName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function editDistance(a: string, b: string): number {
  const rows: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(
        rows[i - 1][j] + 1,
        rows[i][j - 1] + 1,
        rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  return rows[a.length][b.length];
}

export type CloudyNameCandidate = Readonly<{
  id: string;
  name: string;
  aliases?: ReadonlyArray<string>;
}>;
export type CloudyNameMatch<T extends CloudyNameCandidate> = Readonly<{
  item: T;
  score: number;
  exact: boolean;
}>;

export function fuzzyCloudyMatches<T extends CloudyNameCandidate>(
  query: string,
  candidates: ReadonlyArray<T>,
  limit = 8,
): CloudyNameMatch<T>[] {
  const raw = query.trim().replace(/^<[@#]&?(\d+)>$/, "$1");
  const needle = normalizeCloudyName(raw);
  if (!needle || needle.length > 200) return [];
  const matches: CloudyNameMatch<T>[] = [];
  for (const item of candidates) {
    if (!/^\d{15,22}$/.test(item.id)) continue;
    if (/^\d+$/.test(raw)) {
      if (item.id === raw) matches.push({ item, score: 1, exact: true });
      continue;
    }
    let best = 0,
      exact = false;
    for (const alias of [item.name, ...(item.aliases ?? [])]) {
      const name = normalizeCloudyName(alias).slice(0, 200);
      if (!name) continue;
      if (needle === name) {
        best = 1;
        exact = true;
        break;
      }
      let score =
        1 - editDistance(needle, name) / Math.max(needle.length, name.length);
      if (name.includes(needle) && needle.length >= 3)
        score = Math.max(
          score,
          0.78 + Math.min(0.12, (needle.length / name.length) * 0.12),
        );
      const tokens = name.split(" ");
      for (const token of tokens)
        if (token.length >= 3)
          score = Math.max(
            score,
            (1 -
              editDistance(needle, token) /
                Math.max(needle.length, token.length)) *
              0.9,
          );
      best = Math.max(best, score);
    }
    if (best >= 0.5) matches.push({ item, score: best, exact });
  }
  return matches
    .sort(
      (a, b) =>
        Number(b.exact) - Number(a.exact) ||
        b.score - a.score ||
        a.item.name.localeCompare(b.item.name),
    )
    .slice(0, Math.max(1, Math.min(25, limit)));
}

/** A close second match always asks the person to choose instead of guessing. */
export function uniqueCloudyMatch<T extends CloudyNameCandidate>(
  matches: ReadonlyArray<CloudyNameMatch<T>>,
): T | null {
  if (!matches.length) return null;
  const first = matches[0],
    second = matches[1];
  if (first.exact) return second?.exact ? null : first.item;
  return first.score >= 0.76 && (!second || first.score - second.score >= 0.12)
    ? first.item
    : null;
}
