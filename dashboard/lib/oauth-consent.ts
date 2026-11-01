import { createHmac, timingSafeEqual } from "node:crypto";
import { requireSecurityKey } from "./security-keys";
import { DISCORD_EXTENDED_SCOPES, DISCORD_USER_SCOPES, hasDashboardConsent } from "./discord-oauth";
export const CONSENT_COOKIE = "cloudtix-oauth-consent";
const purpose = "cloudtix:oauth-consent:v1:";
export function consentToken(extended: boolean, scopes = DISCORD_USER_SCOPES): string {
  const payload = Buffer.from(JSON.stringify({ extended, scopes, exp: Date.now() + 600_000 })).toString("base64url");
  return payload + "." + createHmac("sha256", requireSecurityKey("INTERNAL_ACTOR_SECRET")).update(purpose + payload).digest("base64url");
}
function readConsent(token?: string): { extended: boolean; scopes?: string } | null {
  if (!token || token.length > 768) return null;
  try {
    const [payload, signature] = token.split(".");
    const expected = createHmac("sha256", requireSecurityKey("INTERNAL_ACTOR_SECRET")).update(purpose + payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof data.exp === "number" && data.exp > Date.now() && data.exp <= Date.now() + 600_000 ? data : null;
  } catch { return null; }
}
export function extendedConsent(token?: string): boolean {
  return readConsent(token)?.extended === true;
}
/** Reuse the signed policy selection from consent, not another backend read. */
export function consentedScopes(token?: string): string {
  const data = readConsent(token);
  if (!data || typeof data.scopes !== "string" || !hasDashboardConsent(data.scopes)) return DISCORD_USER_SCOPES;
  const allowed = new Set((data.extended ? DISCORD_EXTENDED_SCOPES : DISCORD_USER_SCOPES).split(" "));
  return data.scopes.split(/\s+/).every(scope => allowed.has(scope)) ? data.scopes : DISCORD_USER_SCOPES;
}
