import { DASHBOARD_AUTH_VERSION } from "./discord-oauth";

/** Only fields inside the encrypted, server-issued NextAuth JWT are trusted. */
export function hasFreshSecurityCheck(token: Record<string, unknown> | null | undefined, now = Date.now()): boolean {
  if (!token || token.authVersion !== DASHBOARD_AUTH_VERSION || token.sessionRevoked || token.securityUnavailable) return false;
  const until = token.securityVerifiedUntilMs;
  return typeof token.sub === "string" && token.securitySubject === token.sub &&
    typeof token.sessionIssuedAtMs === "number" && token.sessionIssuedAtMs > 0 &&
    token.securitySessionIssuedAtMs === token.sessionIssuedAtMs &&
    typeof until === "number" && Number.isSafeInteger(until) && until > now && until <= now + 15_000;
}
