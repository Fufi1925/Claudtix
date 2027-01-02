/** Decorative feedback only: never include IDs, URLs or submitted content. */
export const CLOUDY_SETTINGS_SAVED_EVENT = "cloudtix:cloudy-settings-saved";
export const CLOUDY_SETTINGS_FAILED_EVENT = "cloudtix:cloudy-settings-failed";
export type CloudySettingsFailedDetail = {
  reason:
    | "permission"
    | "invalid"
    | "conflict"
    | "rate"
    | "network"
    | "unavailable";
};

export type CloudySettingsFeature =
  | "antinuke"
  | "automod"
  | "verification"
  | "logging"
  | "tickets"
  | "ticket_ai"
  | "leveling"
  | "welcome"
  | "autorole"
  | "module"
  | "feature";

export type CloudySettingsSavedDetail = Readonly<{
  scope: "guild" | "admin" | "account";
  feedback?: Readonly<{ feature: CloudySettingsFeature; enabled: boolean }>;
}>;

// Only writes that persist dashboard configuration belong here. Preview,
// chat, test, moderation, billing and other action endpoints stay excluded.
const GUILD_CONFIG_WRITES = [
  /^\/guilds\/\d+\/(?:setup|prefix|nickname|admin-dashboard|tickets|welcome|verification|autorole|tracking|autoreact|reactionroles|invites|behaviour|greet-extras|modules\/[^/]+)$/,
  /^\/(?:automod|leveling|logging|verify|antinuke|nukealert|server-stats|honeypot|teamlist|music|teamupdate|todo)\/\d+$/,
  /^\/antinuke\/\d+\/(?:modules|alerts|whitelist\/\d+)$/,
  /^\/logging\/\d+\/bot\/[^/]+$/,
  /^\/perks\/\d+\/(?:joindm|reactionroles(?:\/[a-f0-9]+)?)$/,
  /^\/extras\/\d+\/(?:booster|invite-log|jail|counting|notify\/\d+)$/,
  /^\/vanity\/\d+\/settings$/,
  /^\/voice\/\d+\/(?:j2c|customroles)$/,
  /^\/tickets\/\d+\/(?:notify|server|ai|ai\/knowledge|ai\/memories|panels\/\d+(?:\/categories)?)$/,
  /^\/applications\/\d+\/panels\/\d+(?:\/categories)?$/,
  /^\/teamupdate\/\d+\/templates\/[^/]+$/,
  /^\/teamlist\/\d+\/groups$/,
  /^\/music\/\d+\/playlists\/\d+$/,
];

const GUILD_CONFIG_POSTS = [
  /^\/guilds\/\d+\/(?:prefix|config\/import)$/,
  /^\/guild-access\/\d+\/(?:roles|users)$/,
  /^\/leveling\/\d+\/(?:rewards|multipliers|excluded|ladder)$/,
  /^\/logging\/\d+\/all$/,
  /^\/perks\/\d+\/(?:noprefix\/(?:users|roles)|reactionroles)$/,
  /^\/extras\/\d+\/(?:sticky|notify|jail\/setup)$/,
  /^\/(?:anonchat|vanity|design)\/\d+$/,
  /^\/design\/\d+\/standard$/,
  /^\/honeypot\/\d+\/toggle$/,
  /^\/backup\/\d+\/auto$/,
  /^\/(?:tickets|applications)\/\d+\/panels$/,
  /^\/actions\/\d+\/(?:autoresponder|custom-commands)$/,
  /^\/actions\/\d+\/custom-commands\/marketplace\/\d+\/import$/,
  /^\/voice\/\d+\/customroles$/,
  /^\/support-operations\/\d+\/(?:settings\/error-channel|features\/[^/]+)$/,
  /^\/premium\/server\/\d+\/(?:expiry-action|banner)$/,
  /^\/music\/\d+\/playlists(?:\/\d+\/tracks)?$/,
  /^\/dashboard-ai\/\d+\/apply$/,
];

const ADMIN_CONFIG_WRITES = [
  /^\/admin\/(?:config|settings|homepage-servers|features|features\/[^/]+\/rollout)$/,
  /^\/team\/owner-privileges\/\d+$/,
  /^\/webapply\/config$/,
  /^\/firewall\/(?:settings|rules\/\d+)$/,
];

const ADMIN_CONFIG_POSTS = [
  /^\/antinuke\/trusted$/,
  /^\/team\/(?:owners|members\/\d+\/roles)$/,
  /^\/admin\/(?:ticket-ai-access\/\d+|dashboard-ai-users\/\d+|ping-reactions(?:\/\d+\/toggle)?)$/,
  /^\/firewall\/(?:rules|rules\/\d+\/clone|operations\/preset\/[^/]+)$/,
  /^\/design\/admin\/unlocked$/,
];

function settingsScope(
  endpoint: string,
  method: string,
): CloudySettingsSavedDetail["scope"] | null {
  const verb = method.toUpperCase();
  if (verb !== "PATCH" && verb !== "PUT" && verb !== "POST") return null;

  const path = endpoint.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  if (/\/(?:companion|cloudy)(?:\/|$)/.test(path)) return null;

  if (verb !== "POST") {
    // Account preferences save on every tap and confirm beside the title. A
    // speech bubble per choice would cover the next control on a phone.
    if (ADMIN_CONFIG_WRITES.some((route) => route.test(path))) return "admin";
    if (GUILD_CONFIG_WRITES.some((route) => route.test(path))) return "guild";
  } else {
    if (ADMIN_CONFIG_POSTS.some((route) => route.test(path))) return "admin";
    if (GUILD_CONFIG_POSTS.some((route) => route.test(path))) return "guild";
  }

  return null;
}

// Bounded, browser-memory-only snapshots; values are booleans, never API data.
const knownStates = new Map<string, boolean>();

function recordState(
  key: string,
  feature: CloudySettingsFeature,
  enabled: boolean,
  seed: boolean,
): CloudySettingsSavedDetail["feedback"] {
  const previous = knownStates.get(key);
  knownStates.delete(key);
  knownStates.set(key, enabled);
  if (knownStates.size > 400) {
    const oldest = knownStates.keys().next().value;
    if (oldest !== undefined) knownStates.delete(oldest);
  }
  if (seed || previous === enabled) return undefined;
  return Object.freeze({ feature, enabled });
}

function booleanFeedback(
  endpoint: string,
  body: unknown,
  seed = false,
): CloudySettingsSavedDetail["feedback"] {
  let values = body;
  if (typeof values === "string") {
    try {
      values = JSON.parse(values);
    } catch {
      return undefined;
    }
  }
  if (!values || typeof values !== "object" || Array.isArray(values))
    return undefined;
  const data = values as Record<string, unknown>;
  const path = endpoint.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  const descriptors: ReadonlyArray<
    readonly [RegExp, string, CloudySettingsFeature]
  > = [
    [/^\/antinuke\/\d+$/, "status", "antinuke"],
    [/^\/antinuke\/\d+$/, "enabled", "antinuke"],
    [/^\/automod\/\d+$/, "enabled", "automod"],
    [
      /^\/(?:verify\/\d+|guilds\/\d+\/verification)$/,
      "enabled",
      "verification",
    ],
    [/^\/leveling\/\d+$/, "enabled", "leveling"],
    [/^\/tickets\/\d+\/ai$/, "enabled", "ticket_ai"],
    // A single guard or log category is not the whole Anti-Nuke/Logging system.
    [/^\/antinuke\/\d+\/modules$/, "enabled", "feature"],
    [/^\/logging\/\d+\/bot\/[^/]+$/, "enabled", "feature"],
  ];

  for (const [route, key, feature] of descriptors) {
    if (route.test(path) && typeof data[key] === "boolean") {
      const guard =
        /^\/antinuke\/\d+\/modules$/.test(path) &&
        typeof data.action === "string"
          ? `:${data.action}`
          : "";
      return recordState(
        `${path}:${key}${guard}`,
        feature,
        data[key] as boolean,
        seed,
      );
    }
  }

  const moduleKey = path.match(/^\/guilds\/\d+\/modules\/([^/]+)$/)?.[1];
  if (moduleKey && typeof data.enabled === "boolean") {
    const namedModules: Readonly<Record<string, CloudySettingsFeature>> = {
      antinuke: "antinuke",
      automod: "automod",
      verification: "verification",
      logging: "logging",
      tickets: "tickets",
      leveling: "leveling",
      welcome: "welcome",
      autorole: "autorole",
    };
    return recordState(
      `${path}:enabled`,
      namedModules[moduleKey] || "module",
      data.enabled,
      seed,
    );
  }

  if (
    /^\/logging\/\d+$/.test(path) &&
    data.categories &&
    typeof data.categories === "object"
  ) {
    const categories = Array.isArray(data.categories)
      ? Object.fromEntries(
          data.categories
            .filter((value) => value && typeof value.key === "string")
            .map((value) => [value.key, value]),
        )
      : (data.categories as Record<string, { enabled?: unknown }>);
    const allowed = [
      "message_events",
      "join_leave_events",
      "member_moderation",
      "voice_events",
      "channel_events",
      "role_events",
      "emoji_events",
      "reaction_events",
      "system_events",
    ];
    const states = allowed
      .map((key) => {
        const enabled = categories[key]?.enabled;
        return typeof enabled === "boolean"
          ? recordState(`${path}:category:${key}`, "feature", enabled, seed)
              ?.enabled
          : undefined;
      })
      .filter((value) => typeof value === "boolean");
    if (states.length > 0 && states.every((value) => value === states[0])) {
      return Object.freeze({
        feature: "feature",
        enabled: states[0] as boolean,
      });
    }
  }

  // Global feature writes contain only feature-name/boolean pairs. Mixed
  // activation/deactivation batches receive ordinary saved feedback.
  if (path === "/admin/features") {
    const states = Object.entries(data)
      .map(([key, enabled]) =>
        typeof enabled === "boolean"
          ? recordState(`${path}:feature:${key}`, "feature", enabled, seed)
              ?.enabled
          : undefined,
      )
      .filter((value) => typeof value === "boolean");
    if (
      states.length > 0 &&
      states.every((value) => typeof value === "boolean" && value === states[0])
    ) {
      return Object.freeze({
        feature: "feature",
        enabled: states[0] as boolean,
      });
    }
  }
  return undefined;
}

/** Seed only known switch fields from a successful, current GET response. */
export function observeCloudySettingsState(
  endpoint: string,
  response: unknown,
): void {
  if (
    typeof window === "undefined" ||
    !response ||
    typeof response !== "object" ||
    Array.isArray(response)
  )
    return;
  const data = response as Record<string, unknown>;
  const path = endpoint.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  booleanFeedback(path, data, true);

  if (
    /^\/guilds\/\d+\/modules$/.test(path) &&
    data.modules &&
    typeof data.modules === "object"
  ) {
    for (const [moduleKey, enabled] of Object.entries(data.modules)) {
      if (typeof enabled === "boolean")
        booleanFeedback(`${path}/${moduleKey}`, { enabled }, true);
    }
  }
  if (/^\/antinuke\/\d+$/.test(path) && Array.isArray(data.actions)) {
    for (const action of data.actions) {
      if (
        typeof action?.key === "string" &&
        typeof action.enabled === "boolean"
      ) {
        booleanFeedback(
          `${path}/modules`,
          { action: action.key, enabled: action.enabled },
          true,
        );
      }
    }
  }
  if (path === "/admin/features/detail" && Array.isArray(data.features)) {
    for (const feature of data.features) {
      if (
        typeof feature?.key === "string" &&
        typeof feature.enabled === "boolean"
      ) {
        recordState(
          `/admin/features:feature:${feature.key}`,
          "feature",
          feature.enabled,
          true,
        );
      }
    }
  }
}

/** Call only after a successful response has been fully parsed. */
export function notifyCloudySettingsSaved(
  endpoint: string,
  method: string,
  body?: unknown,
): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (
    path !== "/dashboard" &&
    !path.startsWith("/dashboard/") &&
    !["/konto", "/account"].includes(path)
  )
    return;

  const scope = settingsScope(endpoint, method);
  if (!scope) return;
  const feedback = booleanFeedback(endpoint, body);

  try {
    window.dispatchEvent(
      new CustomEvent<CloudySettingsSavedDetail>(CLOUDY_SETTINGS_SAVED_EVENT, {
        detail: Object.freeze({ scope, ...(feedback ? { feedback } : {}) }),
      }),
    );
  } catch {
    // Animation feedback must never turn a saved setting into an API error.
  }
}

/** No submitted data, raw error strings or retry closures enter this event. */
export function notifyCloudySettingsFailed(
  endpoint: string,
  method: string,
  status: number,
): void {
  if (typeof window === "undefined" || !settingsScope(endpoint, method)) return;
  const reason: CloudySettingsFailedDetail["reason"] =
    status === 401 || status === 403
      ? "permission"
      : status === 400 || status === 422
        ? "invalid"
        : status === 409
          ? "conflict"
          : status === 429
            ? "rate"
            : status === 0
              ? "network"
              : "unavailable";
  try {
    window.dispatchEvent(
      new CustomEvent<CloudySettingsFailedDetail>(
        CLOUDY_SETTINGS_FAILED_EVENT,
        { detail: { reason } },
      ),
    );
  } catch {}
}
