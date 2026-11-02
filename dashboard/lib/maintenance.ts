import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { requireSecurityKey } from "./security-keys";

/** The maintenance grant is independent of Discord identity and permissions. */
export const BYPASS_COOKIE = "wartung_bypass";
export const BYPASS_PATH = "/werkstatt-bcedc61df7462a209fa6";
export const BYPASS_MAX_AGE = 60 * 60 * 2;
/** Only the public verification flow survives a future maintenance window. */
export function maintenanceVerificationPath(pathname: string, method = "GET"): boolean {
  if (["GET", "HEAD"].includes(method)) return /^\/verify\/(?:\d{1,22}(?:\/security)?|invalid)\/?$/.test(pathname) ||
    ["/api/verify/start", "/api/verify/callback"].includes(pathname);
  return method === "POST" && pathname === "/api/verify/security";
}
const PURPOSE = "cloudtix:maintenance:v2:";

export function maintenanceOn(): boolean {
  const raw = (process.env.WARTUNG || "").trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes" || raw === "ja" || raw === "on";
}

function password(): string {
  const value = process.env.WARTUNG_PASSWORT || "";
  return value.length >= 32 && value.length <= 256 && value === value.trim() && new Set(value).size >= 12 ? value : "";
}
function signingKey(): string { try { return requireSecurityKey("NEXTAUTH_SECRET"); } catch { return ""; } }
export function maintenanceAccessConfigured(): boolean { return Boolean(password() && signingKey()); }

/** Compare fixed-size digests; no credential or fallback password is shipped. */
export function checkBypassPassword(entered: unknown): boolean {
  const expected = password();
  if (!expected || !signingKey() || typeof entered !== "string" || entered.length > 256) return false;
  return timingSafeEqual(createHash("sha256").update(entered).digest(), createHash("sha256").update(expected).digest());
}
function signature(body: string, secret: string, key: string): Buffer {
  return createHmac("sha256", key).update(PURPOSE).update(createHash("sha256").update(secret).digest("hex")).update(".").update(body).digest();
}

export function bypassToken(now = Date.now()): string {
  const secret = password(), key = signingKey();
  if (!secret || !key || !Number.isSafeInteger(now) || now < 0) throw new Error("Maintenance access is not configured");
  const body = Buffer.from(JSON.stringify({ v: 2, iat: now, exp: now + BYPASS_MAX_AGE * 1000, nonce: randomBytes(18).toString("base64url") })).toString("base64url");
  return `${body}.${signature(body, secret, key).toString("base64url")}`;
}

/** Expiry is enforced on the server even if a browser keeps an old cookie. */
export function readBypassToken(token: string | undefined, now = Date.now()): { expiresAt: number } | null {
  const secret = password(), key = signingKey();
  if (!secret || !key || !token || token.length > 1024 || !Number.isSafeInteger(now) || now < 0) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[0]) || !/^[A-Za-z0-9_-]{43}$/.test(parts[1])) return null;
  const [body, supplied] = parts;
  const actual = Buffer.from(supplied, "base64url"), expected = signature(body, secret, key);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
  try {
    const grant = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (grant.v !== 2 || !Number.isSafeInteger(grant.iat) || !Number.isSafeInteger(grant.exp) || grant.iat < 0 || grant.iat > now + 30_000 || grant.exp - grant.iat !== BYPASS_MAX_AGE * 1000 || now >= grant.exp || !/^[A-Za-z0-9_-]{24}$/.test(grant.nonce)) return null;
    return { expiresAt: grant.exp };
  } catch { return null; }
}
