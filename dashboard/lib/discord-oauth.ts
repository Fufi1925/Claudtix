export const DISCORD_USER_SCOPES = "identify guilds";

// One-time cutover: cookies from before the expanded consent must sign in again.
export const DASHBOARD_AUTH_VERSION = "discord-minimal-scopes-2026-10-v2";

export function hasDashboardConsent(scope: string, required = DISCORD_USER_SCOPES): boolean {
  const granted = new Set(scope.split(/\s+/));
  return required.split(" ").every(value => granted.has(value));
}

export const DISCORD_EXTENDED_SCOPES = `${DISCORD_USER_SCOPES} connections guilds.members.read`;
