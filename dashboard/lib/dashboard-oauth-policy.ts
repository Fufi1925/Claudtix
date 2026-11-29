import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { DISCORD_USER_SCOPES, DISCORD_EXTENDED_SCOPES } from "@/lib/discord-oauth";

/** Trusted server read. Never invent a scope selection when the policy is unavailable. */
export async function configuredOAuthScopes(extendedConsent = false): Promise<string> {
  const key = process.env.DASHBOARD_API_KEY;
  if (!key) throw new Error("OAuth policy unavailable");
  const base = backendApiBaseUrl();
  const response = await backendFetch(`${base}/dashboard-settings/oauth-policy`, {
    headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("OAuth policy unavailable");
  const data = await response.json();
  const allowed = DISCORD_EXTENDED_SCOPES.split(" ");
  if (!Array.isArray(data.scopes) || data.scopes.some((scope: unknown) => typeof scope !== "string" || !allowed.includes(scope)) ||
    !data.scopes.includes("identify") || !data.scopes.includes("guilds")) throw new Error("Invalid OAuth policy");
  return allowed.filter(scope => data.scopes.includes(scope) && (extendedConsent || DISCORD_USER_SCOPES.split(" ").includes(scope))).join(" ");
}
