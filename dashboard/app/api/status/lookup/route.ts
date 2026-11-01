import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { signedActorHeader } from "@/lib/internal-claims";
import { statusMonitorFetch } from "@/lib/status-monitor-tls";

export const dynamic = "force-dynamic";
const reply = (value: unknown, status = 200) => Response.json(value, {
  status, headers: { "Cache-Control": "no-store" },
});
const failure = (status: number, message: string, code = "") => reply({ detail: { message, code } }, status);
const snowflake = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value) && BigInt(value) < BigInt("18446744073709551616");

async function requestProof(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return "";
  let text = "", bytes = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return text;
      bytes += value.byteLength;
      if (bytes > 128) { await reader.cancel(); return ""; }
      text += new TextDecoder().decode(value);
    }
  } finally { reader.releaseLock(); }
}

/** A private Discord lookup authorized by a one-use proof from our trusted monitor.
 * Never accept an actor or guild supplied by this HTTP caller. The monitor gets
 * both from the actual modal interaction; the main bot still checks guild rights.
 */
export async function POST(request: Request) {
  try {
    const proof = await requestProof(request);
    if (!/^[a-f0-9]{64}$/.test(proof)) return failure(400, "Invalid lookup request.");
    const base = (process.env.STATUS_BOT_URL || "").replace(/\/$/, "");
    if (!base || !process.env.DASHBOARD_API_KEY) return failure(503, "The website lookup connection is not configured yet.");
    const origin = new URL(base);
    if (origin.protocol !== "https:" || origin.username || origin.password) throw Error("Invalid monitor origin");
    const url = `${origin.origin}/lookup-request/${proof}`;
    const signal = AbortSignal.timeout(3000);
    const confirmation = process.env.STATUS_BOT_TLS_CA_CERT
      ? await statusMonitorFetch(url, signal, "POST")
      : await fetch(url, { method: "POST", signal, cache: "no-store", redirect: "error" });
    if (!confirmation.ok) {
      await confirmation.body?.cancel();
      return failure(401, "This lookup request has expired. Please submit the form again.", "lookup_expired");
    }
    const identity = await confirmation.json();
    if (!snowflake(identity.actor_id) || !snowflake(identity.guild_id)) throw Error("Invalid lookup identity");
    const target = new URL(`${backendApiBaseUrl()}/admin/status-lookup/${identity.guild_id}`);
    target.searchParams.set("actor_id", identity.actor_id);
    const headers: Record<string, string> = { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY}` };
    headers["X-Cloudtix-Actor"] = await signedActorHeader(target, "GET", identity.actor_id, false, headers);
    const backend = await backendFetch(target, { headers, signal: AbortSignal.timeout(8000) });
    if (!backend.ok) {
      let detail: { code?: string; invite_url?: string } = {};
      try { const value = await backend.json(); if (value.detail && typeof value.detail === "object") detail = value.detail; }
      catch { /* Upstream errors are never shown verbatim. */ }
      if (backend.status === 404 && detail.code === "bot_not_in_guild") {
        let invite = "";
        try {
          const candidate = new URL(detail.invite_url || "");
          if (candidate.origin === "https://discord.com" && candidate.pathname === "/oauth2/authorize") invite = candidate.toString();
        } catch { /* No unverified invitation link. */ }
        return reply({ detail: { code: "bot_not_in_guild", message: "CloudTIX is not in this server yet.", invite_url: invite } }, 404);
      }
      if (backend.status === 403) return failure(403, "You need the Manage Server permission in the server you are looking up.");
      return failure(503, "The main bot lookup is currently unavailable. Please try again shortly.");
    }
    const data = await backend.json();
    if (data.id !== identity.guild_id || typeof data.name !== "string") throw Error("Invalid lookup result");
    const count = (value: unknown) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
    return reply({ id: data.id, name: data.name.slice(0, 100), members: count(data.members),
      channels: count(data.channels), roles: count(data.roles), total: count(data.total),
      unavailable_databases: count(data.unavailable_databases),
      entries: (Array.isArray(data.entries) ? data.entries : []).slice(0, 2000)
        .filter((entry: { table?: unknown; count?: unknown } | null) => entry && typeof entry.table === "string" && count(entry.count) !== null)
        .map((entry: { table: string; count: number }) => ({ table: entry.table.slice(0, 256), count: entry.count })),
    });
  } catch {
    return failure(503, "The website lookup connection is unavailable. Please try again shortly.");
  }
}
