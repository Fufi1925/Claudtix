import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { DISCORD_USER_SCOPES, DISCORD_EXTENDED_SCOPES } from "@/lib/discord-oauth";

const USABLE_MS = 60 * 60_000, GRACE_MS = 300;
let saved: { source: string; scopes: string[]; at: number } | null = null;
let running: { source: string; work: Promise<string[]> } | null = null;

/** Trusted server read. Never invent a scope selection when the policy is unavailable.
 * The last confirmed selection bridges a slow bot for at most one hour. */
export async function configuredOAuthScopes(extendedConsent = false): Promise<string> {
  const key = process.env.DASHBOARD_API_KEY;
  if (!key) throw new Error("OAuth policy unavailable");
  const base = backendApiBaseUrl(), source = `${base}\n${key}`;
  const known = saved?.source === source && Date.now() - saved.at < USABLE_MS ? saved : null;
  const work = refresh(source, base, key);
  let scopes: string[];
  if (!known) scopes = await work;
  else {
    // A refusal or invalid answer still stops the sign-in. Only waiting ends early.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<string[]>(resolve => { timer = setTimeout(() => resolve(known.scopes), GRACE_MS); });
    try { scopes = await Promise.race([work, late]); }
    finally { clearTimeout(timer); work.catch(() => undefined); }
  }
  return DISCORD_EXTENDED_SCOPES.split(" ").filter(scope => scopes.includes(scope) && (extendedConsent || DISCORD_USER_SCOPES.split(" ").includes(scope))).join(" ");
}

function refresh(source: string, base: string, key: string): Promise<string[]> {
  if (running?.source === source) return running.work;
  const work = read(base, key).then(scopes => { saved = { source, scopes, at: Date.now() }; return scopes; })
    .finally(() => { if (running?.work === work) running = null; });
  running = { source, work };
  return work;
}

async function read(base: string, key: string): Promise<string[]> {
  const response = await backendFetch(`${base}/dashboard-settings/oauth-policy`, {
    headers: { Authorization: `Bearer ${key}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("OAuth policy unavailable");
  const data = await response.json();
  const allowed = DISCORD_EXTENDED_SCOPES.split(" ");
  if (!Array.isArray(data.scopes) || data.scopes.some((scope: unknown) => typeof scope !== "string" || !allowed.includes(scope)) ||
    !data.scopes.includes("identify") || !data.scopes.includes("guilds")) throw new Error("Invalid OAuth policy");
  return data.scopes;
}
