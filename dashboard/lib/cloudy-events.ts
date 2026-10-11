/** Decorative feedback only: never include IDs, URLs or submitted values. */
export const CLOUDY_SETTINGS_SAVED_EVENT = "cloudtix:cloudy-settings-saved";

export type CloudySettingsSavedDetail = Readonly<{
  scope: "guild" | "admin" | "account";
}>;

// Only writes that persist dashboard configuration belong here. Preview,
// chat, test, moderation, billing and other action endpoints stay excluded.
const GUILD_CONFIG_WRITES = [
  /^\/guilds\/\d+\/(?:prefix|nickname|extra-settings|settings-features|admin-dashboard|tickets|welcome|verification|autorole|tracking|autoreact|reactionroles|invites|behaviour|greet-extras|modules\/[^/]+)$/,
  /^\/(?:automod|leveling|logging|verify|antinuke|nukealert|server-stats|honeypot|teamlist|music|teamupdate)\/\d+$/,
  /^\/antinuke\/\d+\/(?:modules|whitelist\/\d+)$/,
  /^\/logging\/\d+\/bot\/[^/]+$/,
  /^\/perks\/\d+\/(?:joindm|reactionroles)$/,
  /^\/extras\/\d+\/(?:booster|nightmode|jail|counting|notify\/\d+)$/,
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
  /^\/extras\/\d+\/(?:sticky|notify|jail\/setup|nightmode\/toggle)$/,
  /^\/(?:anonchat|vanity|design)\/\d+$/,
  /^\/design\/\d+\/standard$/,
  /^\/honeypot\/\d+\/toggle$/,
  /^\/backup\/\d+\/auto$/,
  /^\/(?:tickets|applications)\/\d+\/panels$/,
  /^\/actions\/\d+\/(?:autoresponder|custom-commands)$/,
  /^\/actions\/\d+\/custom-commands\/marketplace\/\d+\/import$/,
  /^\/voice\/\d+\/customroles$/,
  /^\/support-operations\/\d+\/(?:settings\/error-channel|features\/[^/]+)$/,
  /^\/premium\/server\/\d+\/expiry-action$/,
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
    if (/^\/bot\/account\/\d+\/preferences$/.test(path)) return "account";
    if (ADMIN_CONFIG_WRITES.some((route) => route.test(path))) return "admin";
    if (GUILD_CONFIG_WRITES.some((route) => route.test(path))) return "guild";
  } else {
    if (ADMIN_CONFIG_POSTS.some((route) => route.test(path))) return "admin";
    if (GUILD_CONFIG_POSTS.some((route) => route.test(path))) return "guild";
  }

  return null;
}

/** Call only after a successful response has been fully parsed. */
export function notifyCloudySettingsSaved(
  endpoint: string,
  method: string,
): void {
  if (typeof window === "undefined") return;
  const path = window.location.pathname;
  if (path !== "/dashboard" && !path.startsWith("/dashboard/")) return;

  const scope = settingsScope(endpoint, method);
  if (!scope) return;

  try {
    window.dispatchEvent(
      new CustomEvent<CloudySettingsSavedDetail>(CLOUDY_SETTINGS_SAVED_EVENT, {
        detail: Object.freeze({ scope }),
      }),
    );
  } catch {
    // Animation feedback must never turn a saved setting into an API error.
  }
}
