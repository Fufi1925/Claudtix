import { requireSecurityKey } from "./security-keys";
import { canonicalBackendUrl } from "./backend-request-url";
const encoder = new TextEncoder();
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
export async function bodyDigest(body?: string): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(body || ""))), byte => byte.toString(16).padStart(2, "0")).join("");
}
export async function signedActorHeader(url: URL, method: string, actor: string, owner: boolean,
  headers: Record<string, string>, body?: string, service = "bff", streaming = false): Promise<string> {
  if (typeof window !== "undefined") throw new Error("Internal assertions are server-only");
  url = canonicalBackendUrl(url, method);
  const now = Math.floor(Date.now() / 1000);
  const proofHeaders = Object.fromEntries(Object.entries(headers).filter(([name]) => /^(x-dashboard-|x-account-|x-louckup-)/i.test(name)).map(([name, value]) => [name.toLowerCase(), value]));
  const claim = { v: 1, iat: now, exp: now + 30, jti: Array.from(crypto.getRandomValues(new Uint8Array(16)), value => value.toString(16).padStart(2, "0")).join(""),
    actor, owner, service, method: method.toUpperCase(), path: decodeURIComponent(url.pathname), query: url.search.slice(1),
    ip: headers["X-Firewall-Client-IP"] || "unknown", country: headers["X-Firewall-Country"] || "", headers: proofHeaders,
    body: streaming ? "stream" : await bodyDigest(body) };
  const payload = encode(encoder.encode(JSON.stringify(claim)));
  const key = await crypto.subtle.importKey("raw", encoder.encode(requireSecurityKey("INTERNAL_ACTOR_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(`cloudtix:actor:v1.${payload}`));
  return `${payload}.${encode(new Uint8Array(signature))}`;
}

/** Only existing internal bookkeeping, never generic administration/writes. */
export function serviceWriteAllowed(path: string, method: string): boolean {
  return method === "POST" && (/^\/api\/v1\/bot\/account\/[1-9][0-9]{0,19}\/session$/.test(path)
    || ["/api/v1/access/logins", "/api/v1/owner-louckup/oauth-snapshot", "/api/v1/admin/oauth-error", "/api/v1/firewall/check", "/api/v1/verify/oauth/complete", "/api/v1/verify/oauth/security/view", "/api/v1/verify/oauth/security/solve",
      "/api/v1/social/push/youtube", "/api/v1/social/push/twitch", "/api/v1/social/connected"].includes(path));
}
