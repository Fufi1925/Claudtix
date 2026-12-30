import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { requireSecurityKey } from "./security-keys";
import type { CloudyWrite } from "./cloudy-policy";

/**
 * A short-lived release for exactly the writes the server has just checked.
 * It adds no permission: the proxy still authorizes every request itself.
 */
export const CLOUDY_TICKET_HEADER = "x-cloudy-ticket";
const PURPOSE = "cloudtix:cloudy-ticket:v1";
const LIFETIME_SECONDS = 90;
type Claim = { v: 1; sub: string; guild: string; writes: string[]; confirmed: boolean; iat: number; exp: number; jti: string };

export const cloudyWriteDigest = (method: string, path: string, body: string) =>
  createHash("sha256").update(`${method.toUpperCase()}\n${path}\n${body}`).digest("hex");
const signature = (payload: string) =>
  createHmac("sha256", requireSecurityKey("INTERNAL_ACTOR_SECRET")).update(`${PURPOSE}.${payload}`).digest();

export function signCloudyTicket(sub: string, guild: string, writes: ReadonlyArray<CloudyWrite>, confirmed: boolean, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const claim: Claim = {
    v: 1, sub, guild, confirmed, iat, exp: iat + LIFETIME_SECONDS, jti: randomUUID(),
    writes: writes.map((write) => cloudyWriteDigest(write.method, write.path, JSON.stringify(write.body))),
  };
  const payload = Buffer.from(JSON.stringify(claim)).toString("base64url");
  return `${payload}.${signature(payload).toString("base64url")}`;
}

export function verifyCloudyTicket(ticket: string, sub: string, method: string, path: string, body: string, now = Date.now()): { confirmed: boolean } | null {
  try {
    if (ticket.length > 4096) return null;
    const [payload, mac, extra] = ticket.split(".");
    if (!payload || !mac || extra !== undefined) return null;
    const given = Buffer.from(mac, "base64url"), expected = signature(payload);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const claim = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Claim;
    const seconds = Math.floor(now / 1000);
    if (claim.v !== 1 || claim.sub !== sub || claim.exp <= seconds || claim.iat > seconds + 5) return null;
    if (!claim.writes.includes(cloudyWriteDigest(method, path, body))) return null;
    return { confirmed: claim.confirmed === true };
  } catch {
    return null;
  }
}
