import { createHmac, timingSafeEqual } from "node:crypto";
import { requireSecurityKey } from "./security-keys";
export const CONSENT_COOKIE = "cloudtix-oauth-consent";
const purpose = "cloudtix:oauth-consent:v1:";
export function consentToken(extended: boolean): string {
  const payload = Buffer.from(JSON.stringify({ extended, exp: Date.now() + 600_000 })).toString("base64url");
  return payload + "." + createHmac("sha256", requireSecurityKey("INTERNAL_ACTOR_SECRET")).update(purpose + payload).digest("base64url");
}
export function extendedConsent(token?: string): boolean {
  if (!token || token.length > 512) return false;
  try {
    const [payload, signature] = token.split(".");
    const expected = createHmac("sha256", requireSecurityKey("INTERNAL_ACTOR_SECRET")).update(purpose + payload).digest();
    const supplied = Buffer.from(signature, "base64url");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return false;
    const data = JSON.parse(Buffer.from(payload, "base64url").toString());
    return data.extended === true && typeof data.exp === "number" && data.exp > Date.now() && data.exp <= Date.now() + 600_000;
  } catch { return false; }
}
