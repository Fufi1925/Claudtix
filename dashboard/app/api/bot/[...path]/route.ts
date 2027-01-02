import { ownApplicationView } from "@/lib/team-application";
import { proxyPath, validProxySegments } from "@/lib/bff-path";
import { trustedIngress } from "@/lib/trusted-ingress";
import { boundedStream, MAX_ARCHIVE_BYTES } from "@/lib/bounded-stream";
import { signedActorHeader } from "@/lib/internal-claims";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { websiteOrigin } from "@/lib/website";
import { isOfficialSupportGuild } from "@/lib/official-server";
import { CLOUDY_TICKET_HEADER, verifyCloudyTicket } from "@/lib/cloudy-ticket";
/**
 * Backend-for-Frontend proxy.
 *
 * The browser talks ONLY to this route. It never sees `DASHBOARD_API_KEY`.
 * Every request is authorized here, then forwarded to the FastAPI bot API
 * with the secret key attached server-side.
 *
 *   Browser  ──►  /api/bot/guilds/<id>/automod  ──►  FastAPI /api/v1/guilds/<id>/automod
 *                 (session cookie)                    (Bearer DASHBOARD_API_KEY)
 *
 * Authorization rules:
 *   /api/bot/guilds/<id>/...  → user must have Manage Server on <id>
 *   /api/bot/admin/...        → user must be listed in ADMIN_IDS
 *   /api/bot/bot/...          → any signed-in user (read-only status info)
 */

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { validatePrivateJson } from "@/lib/private-json-validator";
import { authOptions } from "@/lib/auth";
import {
  verifyGuildAccess,
  verifyOwnerIdAccess,
  managesGuildOnDiscord,
  mayChangeGuildSetup,
  ownsGuildOnDiscord,
  verifyAdminAccess,
  isGlobalAdmin,
  isOwnerId,
  isConfiguredOwner,
  fetchTeamAccess,
  hasTeamPermission,
  hasAcceptedSupportAccess,
  fetchBanState,
} from "@/lib/guild-auth";

export const dynamic = "force-dynamic";

const API_BASE_URL =
  backendApiBaseUrl();
const API_KEY = process.env.DASHBOARD_API_KEY || "";
// Per HTTP request only. A new request always reruns session/revocation checks.
const readSession = async () => {
  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) throw new Error("Security service unavailable");
  return session;
};
const requestSessions = new WeakMap<NextRequest, ReturnType<typeof readSession>>();
function sessionForRequest(request: NextRequest) {
  let pending = requestSessions.get(request);
  if (!pending) { pending = readSession(); requestSessions.set(request, pending); }
  return pending;
}

/** Admin endpoints that take a guild_id in the body and act on that guild. */
const GUILD_SCOPED_ADMIN_ACTIONS = new Set(["member-action", "quick-action"]);

/**
 * Admin endpoints every signed-in user may READ. These only expose the global
 * notification banner and the maintenance state, which the dashboard shell
 * renders for everyone. Writes still require admin rights.
 */
const PUBLIC_ADMIN_READS = new Set(["config", "session-policy"]);
/** Endpoints any signed-in user may POST to (telemetry only). */
const PUBLIC_ADMIN_WRITES = new Set(["oauth-error"]);

/**
 * Which dashboard permission an /admin/* endpoint requires.
 * Anything not listed here falls back to "must be a global admin".
 */
const ADMIN_PERMISSIONS: Record<string, { GET?: string; WRITE?: string }> = {
  health: { GET: "health.view" },
  logs: { GET: "logs.view" },
  metrics: { GET: "metrics.view" },
  audit: { GET: "audit.view" },
  timeline: { GET: "audit.view" },
  features: { GET: "features.view", WRITE: "features.edit" },
  reports: { GET: "reports.view" },
  approvals: { GET: "approvals.view", WRITE: "approvals.resolve" },
  announcements: { WRITE: "announcements.send" },
  // Owner-only unless a team role carries announcements.send. Reads are
  // gated too: the history shows every server the bot is on.
  broadcast: { GET: "announcements.send", WRITE: "announcements.send" },
  // The report names channels and roles across every guild.
  diagnose: { GET: "health.view" },
  premium: { WRITE: "premium.manage" },
  "premium-guilds": { GET: "premium.manage" },
  "ticket-ai-access": { GET: "premium.manage", WRITE: "premium.manage" },
  "ticket-ai-test": { WRITE: "premium.manage" },
  blacklist: { WRITE: "blacklist.manage" },
  "mass-config": { WRITE: "massconfig.push" },
  stats: { GET: "dashboard.access" },
  overview: { GET: "dashboard.access" },
  "discord-entity": { GET: "dashboard.access" },
  // Die Befehls-Statistik. Ohne diesen Eintrag fiel sie auf
  // verifyAdminAccess() zurück, und die lässt ausschließlich globale
  // Admins durch: der Usage-Reiter war zwar sichtbar, gab beim Klick
  // aber "Admin access required." Die Servernamen darin maskiert der
  // Bot selbst für alle außer Ownern.
  "command-stats": { GET: "metrics.view" },
  // Der Verlauf über alle Server. Reine Zahlenreihen -- keine
  // Servernamen, keine IDs --, deshalb dieselbe Schwelle wie bei den
  // übrigen Kennzahlen und nicht die strengere der Berichte. Ohne
  // diesen Eintrag fiele er auf verifyAdminAccess() zurück und wäre
  // für jede Team-Rolle ein leeres Diagramm mit Fehlermeldung.
  history: { GET: "metrics.view" },
  // Ping-Reaktionen: wer beim Erwähnen welche Emojis bekommt. Lesen
  // darf jede Team-Rolle, ändern nur, wer Bot-Einstellungen ändern
  // darf — die Regel gilt global, nicht für einen Server.
  "ping-reactions": { GET: "health.view", WRITE: "maintenance.toggle" },
  notifications: { GET: "audit.view" },
  settings: { GET: "health.view", WRITE: "maintenance.toggle" },
  backups: { GET: "health.view", WRITE: "maintenance.toggle" },
  // Der Kontowechsel. Bewusst NICHT hier eingetragen: er faellt
  // absichtlich auf verifyAdminAccess() zurueck, und die laesst
  // ausschliesslich globale Admins durch.
  //
  // Begruendung: `POST /admin/umzug/einspielen` ueberschreibt saemtliche
  // Datenbankdateien auf einen Schlag -- jeden Server, jede
  // Einstellung, die Dashboard-Rollen inbegriffen. Wer das darf, kann
  // sich anschliessend selbst zum Eigentuemer machen. Eine Team-Rolle
  // wie `maintenance.toggle`, die sonst fuer Sicherungen reicht, ist
  // dafuer eine zu niedrige Schwelle.
};

/** Which permission an /actions/* endpoint requires. */
const ACTION_PERMISSIONS: Record<string, { GET?: string; WRITE?: string }> = {
  verification: { WRITE: "verification.edit" },
  tickets: { WRITE: "tickets.manage" },
  welcome: { WRITE: "welcome.edit" },
  message: { WRITE: "channels.manage" },
  automod: { GET: "automod.view" },
  giveaways: { GET: "guild.view", WRITE: "settings.edit" },
  autoresponder: { GET: "guild.view", WRITE: "settings.edit" },
  "custom-commands": { GET: "guild.view", WRITE: "settings.edit" },
};

/** Which permission a /moderation/* endpoint requires. */
const MODERATION_PERMISSIONS: Record<string, { GET?: string; WRITE?: string }> = {
  warnings: { GET: "members.view", WRITE: "moderation.warn" },
  members: { GET: "members.view" },
};

/** Which permission a /team/* endpoint requires. */
const TEAM_PERMISSIONS: Record<string, { GET?: string; WRITE?: string }> = {
  roles: { GET: "dashboard.access" },
  permissions: { GET: "dashboard.access" },
  members: { GET: "team.view", WRITE: "team.assign" },
};

function deny(status: number, message: string) {
  return NextResponse.json({ detail: message }, { status });
}

async function authorizeRpManagement(guildId: string, request: NextRequest): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const session = await sessionForRequest(request);
  if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
  const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
  let rpOwner = isOwnerId(session.user.id);
  if (!rpOwner && (!access.allowed || !await managesGuildOnDiscord(guildId, await sessionForRequest(request), true))) {
    // The trusted bot lookup covers deployments where only the bot knows
    // OWNER_IDS. Ordinary global dashboard/admin roles do not qualify.
    rpOwner = Boolean((await fetchTeamAccess(session.user.id, true))?.is_owner);
    if (!rpOwner) return { ok: false, response: access.allowed
    ? deny(403, "Manage Server permission is required.")
    : deny(access.status, access.reason) };
  }
  return { ok: true };
}

async function authorize(
  segments: string[],
  request: NextRequest
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const [scope, ...rest] = segments;

  // A dashboard ban blocks the API for an already-signed-in user too. The
  // middleware catches page loads; this catches everything the browser fires
  // afterwards.
  {
    const session = await sessionForRequest(request);
    if (session?.user?.id) {
      const ban = await fetchBanState(session.user.id, session);
      if (ban.banned) {
        return {
          ok: false,
          response: deny(
            403,
            ban.reason
              ? `You are banned from this dashboard: ${ban.reason}`
              : "You are banned from this dashboard."
          ),
        };
      }
    }
  }

  if (scope === "partnerships" || scope === "absences" || scope === "rp-assistant") {
    const [guildId, collection, requestId, action] = rest;
    const shape = /^[1-9][0-9]{16,19}$/.test(guildId || "") && (
      rest.length === 1 && ["GET", "PUT"].includes(request.method) ||
      scope === "rp-assistant" && rest.length === 2 && collection === "scan" && request.method === "POST" ||
      scope === "rp-assistant" && rest.length === 3 && collection === "profiles" && /^[1-9][0-9]{16,19}$/.test(requestId || "") && request.method === "PUT" ||
      scope === "rp-assistant" && rest.length === 4 && collection === "profiles" && /^[1-9][0-9]{16,19}$/.test(requestId || "") && action === "remove" && request.method === "POST" ||
      scope === "rp-assistant" && rest.length === 4 && collection === "sources" && /^[1-9][0-9]{16,19}$/.test(requestId || "") && action === "sample" && request.method === "GET" ||
      scope === "absences" && rest.length === 2 && collection === "special" && ["GET","PUT"].includes(request.method) ||
      scope === "absences" && rest.length === 2 && collection === "panel" && request.method === "POST" ||
      scope === "absences" && rest.length === 4 && collection === "entries" && /^[a-f0-9]{32}$/.test(requestId || "") && action === "end" && request.method === "POST" ||
      scope === "partnerships" && rest.length === 2 && collection === "requests" && request.method === "POST" ||
      scope === "partnerships" && rest.length === 4 && collection === "requests" && /^[a-f0-9]{32}$/.test(requestId || "") &&
        ["accept", "reject", "confirm", "cancel", "end"].includes(action) && request.method === "POST"
    );
    if (!shape) return { ok: false, response: deny(404, "Not found.") };
    if (scope === "rp-assistant") {
      const access = await authorizeRpManagement(guildId, request);
      if (!access.ok) return access;
    } else {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
      if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
      // Absences use the same per-server dashboard grant as the other tabs.
      // Partnerships retain their separate Discord manager requirement.
      if (scope !== "absences" && !await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: false, response: deny(403, "Manage Server permission is required.") };
    }
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (!request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    return { ok: true };
  }

  if (scope === "custom-bot") {
    const guildId = rest[0];
    const action = rest[1];
    const valid = rest.length === 1 ? ["GET", "DELETE"].includes(request.method)
      : rest.length === 2 && ["token", "check", "activate", "deactivate"].includes(action) && request.method === "POST";
    if (!guildId || !/^[1-9][0-9]{16,19}$/.test(guildId) || !valid)
      return { ok: false, response: deny(404, "Not found.") };
    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    if (request.method !== "GET" && !(await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)))
      return { ok: false, response: deny(403, "Manage Server permission is required to connect or remove a custom bot.") };
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (request.method !== "DELETE" && !request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    return { ok: true };
  }

  if (scope === "coins") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || !session.hasDiscordToken || session.revoked) return { ok: false, response: deny(401, "Melde dich zuerst mit Discord an.") };
    const methods: Record<string, string> = { me: "GET", claim: "POST", visibility: "PUT", leaderboard: "GET", servers: "GET", redeem: "POST", grant: "POST" };
    if (rest.length !== 1 || methods[rest[0]] !== request.method) return { ok: false, response: deny(404, "Unbekannte Coin-Aktion.") };
    if (rest[0] === "grant" && !isConfiguredOwner(session.user.id)) return { ok: false, response: deny(403, "Nur Bot-Owner dürfen Coins gutschreiben.") };
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Diese Aktion muss von CloudTIX gestartet werden.") };
    }
    return { ok: true };
  }

  if (scope === "ideas") {
    const session = await sessionForRequest(request);
    const adminAction = rest.includes("admin") || request.method === "DELETE";
    if (adminAction) {
      if (!session?.user?.id || !isGlobalAdmin(session.user.id)) {
        return { ok: false, response: deny(403, "Nur Bot-Owner dürfen Ideen verwalten.") };
      }
      return { ok: true };
    }
    const isPublicRead = request.method === "GET" && !["me", "rewards"].includes(rest[0] ?? "");
    if (isPublicRead) return { ok: true };
    if (!session?.user?.id) return { ok: false, response: deny(401, "Melde dich mit Discord an.") };
    return { ok: true };
  }

  if (scope === "voice-stats" || (scope === "guilds" && rest[1] === "modules" && rest[2] === "voice-stats")) {
    const guildId = rest[0] || "";
    const valid = scope === "voice-stats" ? rest.length === 1 && request.method === "GET" :
      rest.length === 3 && ["GET", "PATCH"].includes(request.method);
    if (!valid || !/^[1-9][0-9]{16,19}$/.test(guildId)) return { ok: false, response: deny(404, "Not found.") };
    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    if (request.method === "PATCH") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (!request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    return { ok: true };
  }

  if (scope === "guilds" && rest[1] === "modules" && rest[2] === "rp-assistant") {
    if (rest.length !== 3 || !/^[1-9][0-9]{16,19}$/.test(rest[0]) || !["GET", "PATCH"].includes(request.method)) {
      return { ok: false, response: deny(404, "Not found.") };
    }
    const access = await authorizeRpManagement(rest[0], request);
    if (!access.ok) return access;
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (!request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    return { ok: true };
  }

  if (scope === "guilds" && rest[1] === "config" && rest[2] === "transfer") {
    const guildId=rest[0]||"", action=rest[3]||"";
    const method=request.method;
    const valid=/^[1-9][0-9]{16,19}$/.test(guildId) && (
      rest.length===4 && ((["catalog","library"].includes(action)&&method==="GET") || (["create","resolve","plan","apply"].includes(action)&&method==="POST")) ||
      rest.length===5 && action==="files" && /^[a-f0-9]{32}$/.test(rest[4]) && ["GET","DELETE"].includes(method));
    if(!valid)return {ok:false,response:deny(404,"Not found.")};
    const session=await sessionForRequest(request);
    const access=await verifyGuildAccess(guildId,session);
    if(!access.allowed)return {ok:false,response:deny(access.status,access.reason)};
    if(method!=="GET") {
      if(request.headers.get("origin")!==new URL(websiteOrigin(request.nextUrl.origin)).origin)return {ok:false,response:deny(403,"Invalid request origin.")};
      if(method==="POST" && !request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return {ok:false,response:deny(415,"JSON required.")};
      if(!session?.user?.id)return {ok:false,response:deny(401,"Sign in required.")};
    }
    if(!session?.user?.id)return {ok:false,response:deny(401,"Sign in required.")};
    if(!isGlobalAdmin(session.user.id) && !await managesGuildOnDiscord(guildId,session,true)) {
      const team=await fetchTeamAccess(session.user.id);
      if(team?.roles?.length && !await hasTeamPermission(session.user.id,"settings.edit",guildId))return {ok:false,response:deny(403,"Settings permission required.")};
    }
    return {ok:true};
  }

  if (scope === "guilds") {
    // `/guilds` (list) is allowed for any signed-in user — the page filters it
    // down to the servers the user actually administrates.
    const guildId = rest[0];
    if (!guildId) {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      return { ok: true };
    }

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    // Prefix and behaviour decide how the bot acts for everyone, like the setup they are also part of.
    if ((rest[1] === "setup" && rest[2] !== "seen" || rest[1] === "behaviour" || rest[1] === "prefix") && request.method !== "GET" && !await mayChangeGuildSetup(guildId, await sessionForRequest(request))) {
      return { ok: false, response: deny(403, rest[1] === "setup" ? "Changing server setup requires Manage Server or settings.edit." : "Changing these settings requires Manage Server or settings.edit.") };
    }
    return { ok: true };
  }

  if (scope === "dashboard-ai") {
    const guildId = rest[0] ?? "";
    if (!/^\d{17,20}$/.test(guildId)) {
      return { ok: false, response: deny(400, "Invalid guild id.") };
    }
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    // Both checks are independent. The bot verifies OWNER_IDS again itself.
    const needsOwner = rest[1] === "connection" && guildId === "1530378233579704370";
    const [access, owner] = await Promise.all([
      verifyGuildAccess(guildId, session),
      !needsOwner || isOwnerId(session.user.id)
        || fetchTeamAccess(session.user.id).then(team => team?.is_owner === true),
    ]);
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    if (!owner) {
      return { ok: false, response: deny(403, "CloudTIX owner access required for the support server.") };
    }
    if (rest[1] === "connection" && !await managesGuildOnDiscord(guildId, session)) {
      return { ok: false, response: deny(403, "Manage Server required.") };
    }
    return { ok: true };
  }

  if (scope === "support-ai") {
    // Beta Ticket-KI: andere Server erhalten dieselbe Antwort wie eine unbekannte Adresse.
    const [guildId, area, id, action] = rest;
    const snowflake = /^[1-9][0-9]{16,19}$/;
    const valid = isOfficialSupportGuild(guildId) && (
      rest.length === 1 && ["GET", "PUT"].includes(request.method) ||
      rest.length === 2 && ["access", "tickets"].includes(area) && request.method === "GET" ||
      rest.length === 2 && ["test", "knowledge"].includes(area) && request.method === "POST" ||
      rest.length === 3 && area === "guides" && /^[a-z0-9-]{1,60}$/.test(id) && request.method === "GET" ||
      rest.length === 3 && area === "tickets" && snowflake.test(id) && request.method === "GET" ||
      rest.length === 4 && area === "tickets" && snowflake.test(id) && ["refresh", "resume"].includes(action) && request.method === "POST");
    if (!valid) return { ok: false, response: deny(404, "Not found.") };
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (!request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    // Der Bot prüft Teamrolle und Verwaltungsrecht anschließend selbst.
    const access = await verifyGuildAccess(guildId, session);
    return access.allowed ? { ok: true } : { ok: false, response: deny(access.status, access.reason) };
  }

  if (scope === "support-operations") {
    const guildId = rest[0] ?? "";
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (guildId !== "1530378233579704370") {
      return { ok: false, response: deny(404, "Not found.") };
    }
    // The dashboard process may not have OWNER_IDS set (the bot still has its
    // configured/default owners). Ask the trusted access API as a fallback;
    // FastAPI performs the strict OWNER_IDS check again before returning data.
    const team = await fetchTeamAccess(session.user.id, true);
    if (!isOwnerId(session.user.id) && !team?.is_owner) {
      return { ok: false, response: deny(403, "Only configured OWNER_IDS may use the support console.") };
    }
    return { ok: true };
  }

  if (scope === "guild-access" && rest[1] === "ownership") {
    if (rest.length !== 2 || !/^[1-9][0-9]{16,19}$/.test(rest[0] || "") || !["GET","POST"].includes(request.method))
      return { ok:false,response:deny(404,"Not found.") };
    if (request.method === "POST") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin,websiteOrigin()].includes(origin)) return {ok:false,response:deny(403,"Start this action in CloudTIX.")};
      if (!request.headers.get("content-type")?.startsWith("application/json")) return {ok:false,response:deny(415,"JSON required.")};
    }
    const access = await verifyOwnerIdAccess(await sessionForRequest(request));
    return access.allowed ? { ok:true } : { ok:false,response:deny(access.status,access.reason) };
  }

  if (scope === "guild-access") {
    // This list controls who may enter the entire server dashboard. Not even
    // Administrator / Manage Server alone may not widen it: only
    // the Discord owner or assigned CloudTIX owner can change the grants.
    const guildId = rest[0] ?? "";
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (!/^\d{17,20}$/.test(guildId)) {
      return { ok: false, response: deny(400, "Invalid guild id.") };
    }
    if (await ownsGuildOnDiscord(guildId, true)) return { ok: true };
    const team = await fetchTeamAccess(session.user.id, true);
    if (team?.owner_privileges?.guild_owner_bypass) return { ok: true };
    return {
      ok: false,
      response: deny(403, "Only the Discord server owner or an OWNER_ID with Inhaber-Bypass may manage dashboard access."),
    };
  }

  if (scope === "support") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    // The internal access-check endpoint is used server-to-server by
    // guild-auth.ts. It is never exposed as a browser API.
    if (rest[0] === "access") {
      return { ok: false, response: deny(404, "Not found.") };
    }

    if (rest[0] === "admin") {
      const team = await fetchTeamAccess(session.user.id);
      if (isGlobalAdmin(session.user.id) || team?.is_owner || (team?.highest_rank ?? 0) > 90) {
        return { ok: true };
      }
      return { ok: false, response: deny(403, "Only roles above Administrator may manage support cases.") };
    }

    if (rest[0] === "guild") {
      const guildId = rest[1] ?? "";
      if (!/^\d{17,20}$/.test(guildId)) return { ok: false, response: deny(400, "Invalid guild id.") };
      if (await ownsGuildOnDiscord(guildId, true)) return { ok: true };
      const team = await fetchTeamAccess(session.user.id, true);
      if (team?.owner_privileges?.guild_owner_bypass) return { ok: true };
      return { ok: false, response: deny(403, "Only the actual Discord server owner or an OWNER_ID with Inhaber-Bypass may answer support requests.") };
    }

    return { ok: false, response: deny(404, "Unknown support action.") };
  }

  if (scope === "firewall") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    const team = await fetchTeamAccess(session.user.id, true);
    if (!isGlobalAdmin(session.user.id) && !isOwnerId(session.user.id) && !team?.is_owner) {
      return { ok: false, response: deny(403, "Owner access required.") };
    }
    return { ok: true };
  }

  if (scope === "admin") {
    const action = rest[0] ?? "";

    // Read-only shell data (banner, maintenance state) for any signed-in user.
    if (request.method === "GET" && PUBLIC_ADMIN_READS.has(action)) {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      return { ok: true };
    }

    if (request.method === "POST" && PUBLIC_ADMIN_WRITES.has(action)) {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      return { ok: true };
    }

    // Actions that mutate a specific guild: allow guild managers too,
    // but only for the guild named in the request body.
    if (GUILD_SCOPED_ADMIN_ACTIONS.has(action)) {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

      let body: any = {};
      try {
        body = await request.clone().json();
      } catch {
        return { ok: false, response: deny(400, "Invalid JSON body.") };
      }
      const guildId = String(body?.guild_id ?? "");
      if (!guildId) return { ok: false, response: deny(400, "guild_id is required.") };

      // Moderation through the dashboard needs the matching team permission.
      const wanted = String(body?.action ?? "").toLowerCase();
      const permissionFor: Record<string, string> = {
        ban: "moderation.ban",
        kick: "moderation.kick",
        mute: "moderation.mute",
        unmute: "moderation.mute",
        purge: "moderation.purge",
        nickname: "members.manage",
        clear_nickname: "members.manage",
        add_role: "members.manage",
        remove_role: "members.manage",
        member_info: "members.view",
        create_role: "roles.manage",
        delete_role: "roles.manage",
        rename_role: "roles.manage",
        color_role: "roles.manage",
        toggle_role_hoist: "roles.manage",
        toggle_role_mentionable: "roles.manage",
        create_text_channel: "channels.manage",
        create_voice_channel: "channels.manage",
        create_category: "channels.manage",
        rename_channel: "channels.manage",
        delete_channel: "channels.manage",
        clone_channel: "channels.manage",
        lock_channel: "channels.manage",
        unlock_channel: "channels.manage",
        slowmode: "channels.manage",
        server_name: "server.manage",
        verification_level_low: "server.manage",
        verification_level_medium: "server.manage",
        default_notifications_mentions: "server.manage",
        default_notifications_all: "server.manage",
      };
      const required = permissionFor[wanted] ?? (wanted.startsWith("scan_") || wanted.startsWith("list_") || wanted === "audit_summary" || wanted === "server_stats" ? "security.scan" : null);

      // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
      // Dieselbe Regel wie in den Server-Bereichen weiter unten: eine
      // Dashboard-Rolle ergaenzt, sie ersetzt nicht. Ohne diese Zeile
      // konnte ein Server-Inhaber, der sich selbst eine beliebige
      // Rolle gab, auf seinem eigenen Server nicht mehr moderieren.
      if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };
      if (await hasAcceptedSupportAccess(guildId, session.user.id)) return { ok: true };

      const team = await fetchTeamAccess(session.user.id);
      const holdsRole = Boolean(team && team.roles.length > 0);

      if (holdsRole && required) {
        const allowed = await hasTeamPermission(session.user.id, required, guildId);
        if (!allowed) {
          return { ok: false, response: deny(403, `Your dashboard role does not include '${required}'.`) };
        }
        return { ok: true };
      }

      const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
      if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
      return { ok: true };
    }

    // Everything else: check the permission mapped to this endpoint.
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    const mapping = ADMIN_PERMISSIONS[action];
    if (mapping) {
      const isRead = request.method === "GET";
      const required = isRead ? mapping.GET : mapping.WRITE;
      if (required && (await hasTeamPermission(session.user.id, required))) {
        return { ok: true };
      }
      if (required) {
        return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
      }
    }

    const access = await verifyAdminAccess();
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    return { ok: true };
  }

  if (scope === "actions") {
    // Shape: /actions/<guildId>/<resource>/...
    const guildId = rest[0];
    const resource = rest[1] ?? "";

    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    // Reached here through Manage Server on Discord: keep the usual rights.
    if (!team || team.roles.length === 0) return { ok: true };

    const mapping = ACTION_PERMISSIONS[resource];
    const required = request.method === "GET" ? mapping?.GET : mapping?.WRITE;
    if (!required) return { ok: true };
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "automod") {
    // Shape: /automod/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "antinuke") {
    // ── Die vertrauten Bots: /antinuke/trusted/... ──────────────────
    //
    // Muss VOR der Guild-Pruefung stehen: die liest `rest[0]` als
    // Server-ID, und „trusted" ist keine. Ohne diesen Zweig liefe die
    // Anfrage in `verifyGuildAccess("trusted")` und scheiterte mit
    // einer irrefuehrenden Meldung.
    //
    // Die Liste gilt global. Lesen darf jede Team-Rolle -- sie steht
    // auch im Server-Reiter, damit niemand raetselt, warum ein Bot
    // ungestraft Kanaele anlegt. Aendern darf nur, wer Bot-weite
    // Einstellungen aendern darf: wer sie pro Server pflegen duerfte,
    // traegt seinen Zweitbot ein und hebelt den Schutz aus.
    if (rest[0] === "trusted") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      if (isGlobalAdmin(session.user.id)) return { ok: true };

      const required =
        request.method === "GET" ? "dashboard.access" : "maintenance.toggle";
      if (await hasTeamPermission(session.user.id, required)) return { ok: true };

      return {
        ok: false,
        response: deny(403, `This requires the '${required}' permission.`),
      };
    }

    if (rest[1] === "thresholds") {
      if (rest.length !== 2 || request.method !== "PATCH") return {ok:false,response:deny(404,"Not found.")};
      if (request.headers.get("origin") !== new URL(websiteOrigin(request.nextUrl.origin)).origin) return {ok:false,response:deny(403,"Invalid request origin.")};
      if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return {ok:false,response:deny(415,"JSON required.")};
    }

    // Shape: /antinuke/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "logging") {
    // Shape: /logging/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "beta") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    // Alles unter /beta/admin/* gehoert dem Admin-Bereich: dort wird
    // ueber Antraege entschieden und Premium vergeben oder entzogen.
    if (rest[0] === "admin") {
      if (!isGlobalAdmin(session.user.id)) {
        return { ok: false, response: deny(404, "Not found.") };
      }
      return { ok: true };
    }

    // Der Rest steht jedem Angemeldeten offen: das Formular, der
    // eigene Antrag, das Premium-Fenster.
    return { ok: true };
  }

  if (scope === "design") {
    // Shape: /design/<guildId>/...  bzw.  /design/admin/unlocked
    //
    // Die Freischaltliste gehoert dem Admin-Bereich: sie entscheidet,
    // welche Server das Design aendern duerfen, ohne dass ihr Inhaber
    // es ist. Wer sie sehen oder aendern kann, koennte sich sonst
    // selbst freischalten.
    if (rest[0] === "admin") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      if (!isGlobalAdmin(session.user.id)) {
        return { ok: false, response: deny(404, "Not found.") };
      }
      return { ok: true };
    }

    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, darf die Seite oeffnen.
    // Ob er wirklich AENDERN darf, entscheidet der Bot: dafuer
    // braucht es Premium und Inhaberschaft (oder eine
    // Freischaltung). Das hier ist nur die Tuer zur Seite.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "server.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "bot-ban") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (!isGlobalAdmin(session.user.id)) return { ok: false, response: deny(403, "Global administrator access required.") };
    const valid = rest.length === 0 || (rest.length === 1 && /^\d{17,20}$/.test(rest[0])) ||
      (rest.length === 2 && /^\d{17,20}$/.test(rest[0]) && rest[1] === "cleanup");
    if (!valid) return { ok: false, response: deny(404, "Unknown Bot Ban action.") };
    return { ok: true };
  }

  if (scope === "server-stats") {
    // Shape: /server-stats/<guildId>. Lesen braucht Zugriff auf den Server,
    // Änderungen zusätzlich die normale Berechtigung für Einstellungen.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id) || await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) {
      return { ok: true };
    }

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "backup") {
    // Shape: /backup/<guildId>/...
    //
    // Eine Sicherung liest den ganzen Server aus, und das
    // Wiederherstellen kann ihn leerräumen. Das ist die
    // eingreifendste Aktion nach dem Speedrun -- entsprechend hoch
    // liegt die Schwelle: wer den Server auf Discord verwaltet, oder
    // eine Team-Rolle mit `server.manage`.
    //
    // Lesen (GET) reicht `guild.view`: die Liste zeigt nur Kennungen
    // und Zeitpunkte, keinen Inhalt.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) {
      return { ok: false, response: deny(403, "This requires managing the server.") };
    }

    const required = request.method === "GET" ? "guild.view" : "server.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "honeypot") {
    // Shape: /honeypot/<guildId>/...
    //
    // Gleiche Schwelle wie der Warteraum: wer den Server verwaltet,
    // darf ihn einstellen. Der Honeypot bannt Leute, ist also keine
    // Kleinigkeit -- aber er wirkt nur auf diesem einen Server, und
    // "Server verwalten" ist genau die Berechtigung, die das abdeckt.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "server.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "supportqueue" || scope === "todo") {
    if (scope === "supportqueue") {
      const valid = rest.length === 1 && ["GET", "POST"].includes(request.method)
        || rest.length === 2 && rest[1] === "reconnect" && request.method === "POST"
        || rest.length === 3 && rest[1] === "audio" && ["open", "closed"].includes(rest[2]) && ["GET", "POST", "DELETE"].includes(request.method)
        || rest.length === 3 && rest[1] === "audio-jobs" && /^[a-f0-9]{32}$/.test(rest[2]) && request.method === "GET";
      if (!valid) return { ok: false, response: deny(404, "Unknown support endpoint.") };
    }

    if (scope === "todo" && !(rest.length === 1 || rest.length === 2 && rest[1] === "send")) {
      return { ok: false, response: deny(404, "Unknown To-do endpoint.") };
    }
    // Shape: /supportqueue/<guildId>/...
    //
    // Ohne diesen Zweig fiele der Warteraum ans Ende der Funktion und
    // bekäme 404 "Unknown API scope" — derselbe Fehler wie zuletzt bei
    // command-stats, nur mit anderer Nummer.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    // Über Manage Server auf Discord hereingekommen: übliche Rechte.
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : scope === "todo" && rest[1] === "send" ? "channels.manage" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "templates") {
    // Shape: /templates/<guildId>/... oder /templates/admin/...
    //
    // Ohne diesen Zweig faellt der Reiter ans Ende der Funktion und
    // bekommt 404 "Unknown API scope" — derselbe Fehler wie zuletzt
    // bei command-stats, dem Warteraum und der Musik.
    const first = rest[0];
    if (!first) return { ok: false, response: deny(400, "guild_id missing.") };

    // Die Verwaltung: nur globale Admins.
    //
    // Diese Routen zeigen JEDE hochgeladene Vorlage, auch die
    // privaten, samt Zugangscode im Klartext — und sie können jede
    // davon sperren oder löschen. Das ist nichts, was ein
    // Server-Moderator sehen darf, auch nicht für den eigenen Server.
    //
    // Die Regel steht VOR der guild_id-Prüfung: "admin" ist keine
    // achtzehnstellige Zahl. Stünde sie danach, liefe der Aufruf in
    // verifyGuildAccess("admin") und käme dort mit einer irreführenden
    // Meldung heraus, statt sauber abgewiesen zu werden.
    if (first === "admin") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      if (!isGlobalAdmin(session.user.id)) {
        return {
          ok: false,
          response: deny(403, "Only global admins can manage community templates."),
        };
      }
      return { ok: true };
    }

    const guildId = first;
    // Eine echte Server-ID, keine Ausrede. Ohne diese Prüfung würde
    // jedes weitere Wort am Anfang des Pfads als guild_id
    // durchgereicht.
    if (!/^\d{17,20}$/.test(guildId)) {
      return { ok: false, response: deny(400, "guild_id missing.") };
    }

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    // Eine Vorlage anzuwenden kann den ganzen Server umbauen — das
    // ist mehr als eine Einstellung zu aendern.
    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "operations") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    const ban = await fetchBanState(session.user.id);
    if (ban.banned) return { ok: false, response: deny(403, "You are banned from this dashboard.") };
    const valid = /^[1-9][0-9]{16,19}$/.test(rest[0] || "") && (
      request.method === "GET" && rest.length === 2 && ["team", "support", "appeals", "review"].includes(rest[1])
      || request.method === "POST" && rest.length === 3 && rest[1] === "actions" && /^[a-z_]{3,40}$/.test(rest[2]));
    // Current server membership, record ownership and management permissions are
    // checked again by the bot, including independent appeal/package reviewers.
    return valid ? { ok: true } : { ok: false, response: deny(404, "Unknown planning endpoint.") };
  }

  if (scope === "shift-tools") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    const ban = await fetchBanState(session.user.id);
    if (ban.banned) return { ok: false, response: deny(403, "You are banned from this dashboard.") };
    const valid = request.method === "GET" && rest.length === 1 && rest[0] === "servers"
      || /^[1-9][0-9]{16,19}$/.test(rest[0] || "") && (
        request.method === "GET" && rest.length === 2 && ["stats", "team"].includes(rest[1])
        || request.method === "POST" && rest.length === 3 && rest[1] === "actions" && ["on", "off", "pause", "resume"].includes(rest[2]));
    // This grants no settings access. The bot independently checks current
    // Discord membership and management roles on every personal/team request.
    return valid ? { ok: true } : { ok: false, response: deny(404, "Unknown shift action.") };
  }

  if (scope === "nicknames") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401,"Not signed in.") };
    if ((await fetchBanState(session.user.id)).banned) return { ok: false, response: deny(403,"Dashboard access denied.") };
    const valid = /^[1-9][0-9]{16,19}$/.test(rest[0] || "") && (
      rest.length === 1 && ["GET","PUT"].includes(request.method) ||
      rest.length === 3 && rest[1] === "links" && /^[1-9][0-9]{16,19}$/.test(rest[2] || "") && request.method === "DELETE");
    if (!valid) return { ok:false,response:deny(404,"Unknown Nicknames endpoint.") };
    if (request.method !== "GET") {
      const origin=request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin,websiteOrigin()].includes(origin)) return {ok:false,response:deny(403,"Start this action in CloudTIX.")};
      if (request.method === "PUT" && !request.headers.get("content-type")?.startsWith("application/json")) return {ok:false,response:deny(415,"JSON required.")};
    }
    const access=await verifyGuildAccess(rest[0],session);
    return access.allowed ? {ok:true} : {ok:false,response:deny(access.status,access.reason)};
  }

  if (scope === "case-menu" || scope === "discord-control") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    const ban = await fetchBanState(session.user.id);
    if (ban.banned) return { ok: false, response: deny(403, "Dashboard access denied.") };
    const admin = scope === "case-menu" && rest[0] === "admin";
    const valid = admin
      ? rest.length === 2 && rest[1] === "servers" && ["GET", "POST"].includes(request.method)
      : rest.length === 1 && /^[1-9][0-9]{16,19}$/.test(rest[0] || "") && ["GET", "PUT"].includes(request.method);
    if (!valid) return { ok: false, response: deny(404, "Unknown endpoint.") };
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (!request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    if (admin) return isGlobalAdmin(session.user.id) || await hasTeamPermission(session.user.id,"premium.manage")
      ? { ok: true } : { ok: false, response: deny(403, "premium.manage required.") };
    const access = await verifyGuildAccess(rest[0],session);
    return access.allowed ? { ok: true } : { ok: false, response: deny(access.status,access.reason) };
  }

  if (scope === "claudex") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    const ban = await fetchBanState(session.user.id);
    if (ban.banned) return { ok: false, response: deny(403, "Dashboard access denied.") };
    const admin = rest[0] === "admin";
    const valid = admin
      ? (rest[1] === "test" && rest.length === 2 && ["GET", "POST"].includes(request.method) || rest[1] === "requests" && (rest.length === 2 && request.method === "GET" || rest.length === 4 && /^[a-f0-9]{32}$/.test(rest[2]) && rest[3] === "decision" && request.method === "POST"))
      : /^[1-9][0-9]{16,19}$/.test(rest[0] || "") && (
        rest.length === 1 && ["GET", "PATCH"].includes(request.method) ||
        rest.length === 2 && ["sources", "requests"].includes(rest[1]) && request.method === "POST" ||
        rest.length === 3 && rest[1] === "sources" && /^[a-f0-9]{32}$/.test(rest[2]) && request.method === "DELETE");
    if (!valid) return { ok: false, response: deny(404, "Unknown Claudex endpoint.") };
    if (request.method !== "GET") {
      const origin = request.headers.get("origin");
      if (!origin || ![request.nextUrl.origin, websiteOrigin()].includes(origin)) return { ok: false, response: deny(403, "Start this action in CloudTIX.") };
      if (request.method !== "DELETE" && !request.headers.get("content-type")?.startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
    }
    if (admin) return isGlobalAdmin(session.user.id) || await hasTeamPermission(session.user.id, "premium.manage")
      ? { ok: true } : { ok: false, response: deny(403, "premium.manage required.") };
    const access = await verifyGuildAccess(rest[0], session);
    return access.allowed ? { ok: true } : { ok: false, response: deny(access.status, access.reason) };
  }

  if (scope === "team-tools") {
    const [guildId, kind] = rest;
    if (!guildId || !["activity-check", "shifts", "ai-chat"].includes(kind))
      return { ok: false, response: deny(404, "Unknown team tool.") };
    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id) || await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };
    const required = request.method === "GET" || rest[3] === "report" ? "guild.view"
      : request.method === "POST" ? (rest[3] === "retry-roles" ? "roles.manage" : "channels.manage") : "settings.edit";
    if (request.method === "PATCH" && kind === "activity-check") {
      let body: any;
      try { body = await request.clone().json(); }
      catch { return { ok: false, response: deny(400, "Invalid JSON body.") }; }
      const config = body?.config;
      if (config && (config.result_roles_enabled || (config.result_roles_enabled !== false &&
          (Object.prototype.hasOwnProperty.call(config, "active_role_id") || Object.prototype.hasOwnProperty.call(config, "inactive_role_id"))))
          && !await hasTeamPermission(session.user.id, "roles.manage", guildId))
        return { ok: false, response: deny(403, "This requires the 'roles.manage' permission.") };
    }
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "teamlist") {
    // Shape: /teamlist/<guildId>/...
    //
    // Ohne diesen Zweig faellt der Reiter ans Ende der Funktion und
    // bekommt 404 "Unknown API scope" — derselbe Fehler wie zuletzt
    // bei command-stats, dem Warteraum, der Musik und den Vorlagen.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    // Die Teamliste postet als Bot in einen Kanal — das ist näher an
    // "Nachrichten verwalten" als an einer Einstellung.
    const isPreview = request.method === "POST" && rest.length === 2 && rest[1] === "preview";
    const required = request.method === "GET" || isPreview ? "guild.view" : "channels.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "applications") {
    // Shape: /applications/<guildId>/...
    //
    // Ohne diesen Zweig faellt der Reiter ans Ende der Funktion und
    // bekommt 404 "Unknown API scope" — derselbe Fehler wie zuletzt bei
    // command-stats, dem Warteraum, der Musik, den Vorlagen und der
    // Teamliste. Jeder neue Bereich braucht hier einen Eintrag; das ist
    // inzwischen der sechste Fall.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    // Ein Bewerbungs-Panel postet als Bot in einen Kanal und entscheidet
    // über Rollen — dieselbe Messlatte wie bei den Tickets.
    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "commands") {
    // Only the public directory root is readable without a session.
    // Names, help text and aggregate counts contain no server/account data.
    if (request.method !== "GET") {
      return { ok: false, response: deny(405, "Read-only.") };
    }
    if (rest.length !== 0) {
      return { ok: false, response: deny(404, "Unknown command directory route.") };
    }
    return { ok: true };
  }

  if (scope === "webapply") {
    // Team-Bewerbungen ueber die Website.
    //
    // Drei Klassen von Routen, und die Unterschiede sind wichtig:
    //
    //   * die Rollenliste — OHNE Anmeldung. Sie ist der Aushang „wir
    //     suchen Leute": welche Rollen offen sind, wie viele Fragen
    //     dazugehoeren. Nichts davon ist persoenlich, und sie steht
    //     auf der oeffentlichen Team-Seite.
    //   * eigene Bewerbung (abgeben, ansehen, zurueckziehen) — jeder
    //     Angemeldete, aber ausschliesslich fuer sich selbst. Die
    //     Nutzer-ID kommt aus der Sitzung, NICHT aus dem Rumpf:
    //     sonst koennte jeder im Namen anderer bewerben oder deren
    //     Bewerbung zurueckziehen.
    //   * alles andere (Liste, Entscheidung, Einstellungen) — nur
    //     globale Admins oder wer die Berechtigung traegt.
    //
    // Die Ausnahme steht VOR der Anmeldepruefung, und das ist der
    // ganze Punkt: `roles` galt schon vorher als „eigene" Route, kam
    // dort aber nie an, weil die Pruefung darueber stand. Nachgemessen
    // mit curl ohne Sitzungs-Cookie:
    //
    //     /api/bot/webapply/roles -> HTTP 307
    //     location: /?callbackUrl=%2Fapi%2Fbot%2Fwebapply%2Froles
    //
    // Nur GET: das Abgeben einer Bewerbung braucht weiterhin eine
    // Sitzung.
    if (request.method === "GET" && rest[0] === "roles") {
      return { ok: true };
    }

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    const erste = rest[0] ?? "";
    const eigen = erste === "submit" || erste === "me" || erste === "withdraw"
      || erste === "roles";

    if (eigen) {
      // Bei "me" und "withdraw" steht die ID im Pfad. Sie muss die
      // eigene sein -- sonst liest jemand fremde Bewerbungen.
      if ((erste === "me" || erste === "withdraw") && rest[1] !== session.user.id) {
        return { ok: false, response: deny(403, "Nur die eigene Bewerbung.") };
      }
      return { ok: true };
    }

    if (isGlobalAdmin(session.user.id)) return { ok: true };
    if (await hasTeamPermission(session.user.id, "approvals.resolve")) {
      return { ok: true };
    }
    return {
      ok: false,
      response: deny(403, "This requires the 'approvals.resolve' permission."),
    };
  }

  if (scope === "teamupdate") {
    // Shape: /teamupdate/<guildId>/...
    //
    // Ohne diesen Zweig faellt der Reiter ans Ende der Funktion und
    // bekommt 404 "Unknown API scope" — derselbe Fehler wie zuletzt bei
    // command-stats, dem Warteraum, der Musik, den Vorlagen, der
    // Teamliste und den Bewerbungen. Jeder neue Bereich braucht hier
    // einen Eintrag; das ist inzwischen der siebte Fall.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    // Ein Team-Update steckt Rollen um und kuendigt es oeffentlich an.
    // Das ist mehr als eine Einstellung — deshalb "roles.manage" statt
    // "settings.edit".
    const required = request.method === "GET" ? "guild.view" : "roles.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "music") {
    // Shape: /music/<guildId>/...
    //
    // Ohne diesen Zweig fiele der Musik-Reiter ans Ende der Funktion
    // und bekäme 404 "Unknown API scope" — derselbe Fehler wie zuletzt
    // bei command-stats und beim Warteraum.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "verify") {
    // Shape: /verify/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    // User Pull moves an expressly consenting account into another server.
    // Every Pull read/write is therefore reserved for Discord's actual owner.
    // Global admins, Administrator, Manage Server and team roles do not bypass
    // this check. The bot independently verifies the target owner as well.
    if (rest[1] === "pull") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) {
        return { ok: false, response: deny(401, "Not signed in.") };
      }
      if (await ownsGuildOnDiscord(guildId, true)) return { ok: true };
      const team = await fetchTeamAccess(session.user.id, true);
      if (team?.owner_privileges?.guild_owner_bypass) return { ok: true };
      return {
        ok: false,
        response: deny(403, "Nur der tatsächliche Discord-Serverinhaber oder eine OWNER_ID mit Inhaber-Bypass darf User Pull verwalten."),
      };
    }

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "voice") {
    // Shape: /voice/<guildId>/...  (join to create, custom role commands)
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "speedrun") {
    // Shape: /speedrun/templates, /speedrun/steps or /speedrun/<guildId>/...
    //
    // Ein Speedrun legt Dutzende Rollen und Kanäle an und schaltet
    // Verify, Anti-Nuke und Tickets scharf. Das ist die eingreifendste
    // Aktion im ganzen Dashboard, deshalb liegt die Latte hier auf
    // "server.manage" statt auf "settings.edit".
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    const first = rest[0] ?? "";

    // Die Listen sind serverunabhängig: welche Templates es gibt und
    // welche Schritte der Bot anbietet. Für jeden Angemeldeten lesbar,
    // sie verraten nichts über einen konkreten Server.
    if (first === "templates" || first === "steps") {
      return { ok: true };
    }

    // Die Verwaltung der Beta-Zugänge: nur globale Admins.
    //
    // Diese Routen zeigen *jeden* Server, der den Code eingegeben hat,
    // samt Namen, Mitgliederzahl und dem, wer ihn wann freigeschaltet
    // hat -- und sie können jedem Server den Zugang nehmen. Das ist
    // nichts, was ein Server-Moderator sehen oder tun darf, auch nicht
    // für den eigenen Server.
    //
    // Die Regel steht *vor* der guild_id-Prüfung: "admin" ist keine
    // achtzehnstellige Zahl und würde sonst als fehlende guild_id
    // abgewiesen, noch bevor irgendjemand sie erreichen kann.
    if (first === "admin") {
      if (!isGlobalAdmin(session.user.id)) {
        return {
          ok: false,
          response: deny(403, "Only global admins can manage Speedrun access."),
        };
      }
      return { ok: true };
    }

    const guildId = first;
    if (!/^\d{17,20}$/.test(guildId)) {
      return { ok: false, response: deny(400, "guild_id missing.") };
    }

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    // Über Discords eigenes "Server verwalten" hereingekommen.
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "server.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "extras") {
    // Shape: /extras/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    // Ein Mitglied ins Jail setzen ist Moderation, keine Einstellung.
    const moderates = rest[1] === "jail" && ["members", "release"].includes(rest[2] ?? "");
    // Das Einladungs-Log hat eigene Rechte, auch unter der neuen Adresse.
    const invites = rest[1] === "invite-log";
    const required = request.method === "GET" ? invites ? "tracking.view" : "guild.view" : invites ? "tracking.edit" : moderates ? "moderation.mute" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "perks") {
    // Shape: /perks/<guildId>/...  (join DM, no-prefix, reaction roles)
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "nukealert") {
    // Shape: /nukealert/<guildId>/...
    // The history names who attacked, so it follows the antinuke rights.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "antinuke.view" : "antinuke.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };
    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "tester") {
    if (rest[0] === "bug-report") {
      if (rest.length !== 1 || request.method !== "POST") {
        return { ok: false, response: deny(404, "Not found.") };
      }
      const expected = new URL(websiteOrigin(new URL(request.url).origin)).origin;
      if (request.headers.get("origin") !== expected) {
        return { ok: false, response: deny(403, "Invalid request origin.") };
      }
    }
    // Der Tester-Bereich prüft seine Rechte im Bot selbst, über die
    // Tester-Rolle. Hier reicht deshalb "angemeldet" -- ein
    // isGlobalAdmin-Gate wie bei /admin würde genau die Leute
    // aussperren, für die der Bereich gebaut ist.
    //
    // Die user_id wird aus der Sitzung gesetzt und nicht aus dem
    // Aufruf übernommen: sonst schreibt sich jeder eine fremde ID in
    // die Anfrage und liest deren Meldungen.
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    return { ok: true };
  }

  if (scope === "premium") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (rest[0] === "admin" && rest[1] === "boosts" && request.method !== "GET" &&
        request.headers.get("origin") !== new URL(websiteOrigin(new URL(request.url).origin)).origin)
      return {ok:false,response:deny(403,"Invalid request origin.")};
    if (rest[0] === "boosts") {
      const valid = (request.method === "GET" && (rest.length === 1 ||
        (rest.length === 4 && rest[1] === "orders" && /^[a-f0-9]{32}$/.test(rest[2]) && rest[3] === "confirmation"))) ||
        (request.method === "POST" && ((rest.length === 2 && ["orders", "check"].includes(rest[1])) ||
        (rest.length === 4 && rest[1] === "orders" && /^[a-f0-9]{32}$/.test(rest[2]) && rest[3] === "withdraw")));
      if (!valid) return {ok:false,response:deny(404,"Unknown boost redemption action.")};
      if (request.method === "POST" && request.headers.get("origin") !== new URL(websiteOrigin(new URL(request.url).origin)).origin)
        return {ok:false,response:deny(403,"Invalid request origin.")};
      return {ok:true};
    }
    if (rest[0] === "slots") {
      const valid = request.method === "POST" && (
        (rest.length === 2 && rest[1] === "assign") ||
        (rest.length === 3 && /^[1-3]$/.test(rest[1]) && rest[2] === "release")
      );
      if (!valid) return { ok: false, response: deny(404, "Unknown Premium slot action.") };
      const origin = request.headers.get("origin");
      const expected = new URL(websiteOrigin(new URL(request.url).origin)).origin;
      if (origin !== expected) return { ok: false, response: deny(403, "Invalid request origin.") };
      return { ok: true };
    }

    // `grant` gehoert dem Template-Bot, nicht dem Browser.
    //
    // Die Route traegt sich selbst mit dem Partner-Token ab; erreichbar
    // ueber den Proxy waere sie ein Weg, sich per Klick eine Probewoche
    // auf ein beliebiges Konto zu schreiben. Derselbe Grund wie bei
    // `check` weiter unten.
    if (rest[0] === "grant") {
      return { ok: false, response: deny(403, "Not available through the dashboard.") };
    }

    // Listing, revoking and deleting keys is staff work. Deleting most
    // of all: it cannot be undone. Die Probewochen gehoeren dazu --
    // „zuruecksetzen" verschenkt sieben Tage.
    //
    // `accounts` steht mit in der Liste, und das ist wichtig: die
    // Route zeigt JEDES Konto mit Premium samt Namen und Ablaufdatum.
    // Ohne diesen Eintrag fiele sie in den offenen Zweig unten und
    // waere fuer jeden Angemeldeten lesbar. Dort haengen auch
    // `accounts/grant` und `accounts/revoke` -- wer die erreicht,
    // koennte sich selbst Premium geben.
    if (rest[0] === "server") {
      const guildId = rest[1];
      if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };
      if (!/^[1-9][0-9]{16,19}$/.test(guildId) || !((request.method === "GET" && (rest.length === 2 || rest.length === 3 && rest[2] === "banner" || rest.length === 4 && rest[2] === "banner" && /^[0-9a-f]{64}$/.test(rest[3]))) ||
          (request.method === "POST" && rest.length === 3 && ["expiry-action", "branding", "banner"].includes(rest[2]))))
        return {ok:false,response:deny(404,"Unknown server Premium action.")};
      if (request.method === "POST" && rest[2] === "branding") {
        if (request.headers.get("origin") !== new URL(websiteOrigin(new URL(request.url).origin)).origin)
          return {ok:false,response:deny(403,"Invalid request origin.")};
        if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json"))
          return {ok:false,response:deny(415,"JSON required.")};
        if (Number(request.headers.get("content-length") || 0) > 4096)
          return {ok:false,response:deny(413,"Payload too large.")};
        try {
          const text=await request.clone().text();
          if (Buffer.byteLength(text,"utf8")>4096)return {ok:false,response:deny(413,"Payload too large.")};
          const value=JSON.parse(text);
          if (!value || typeof value!=="object" || Array.isArray(value) || typeof value.show_banner!=="boolean" || Object.keys(value).some(key=>!["show_banner","actor"].includes(key)))
            return {ok:false,response:deny(400,"Invalid banner setting.")};
        }catch{return {ok:false,response:deny(400,"Invalid JSON.")};}
      }
      if (request.method === "POST" && rest[2] === "banner") {
        if (request.headers.get("origin") !== new URL(websiteOrigin(new URL(request.url).origin)).origin) return { ok: false, response: deny(403, "Invalid request origin.") };
        if (!(request.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return { ok: false, response: deny(415, "JSON required.") };
        // Three megabytes of picture as Base64. The bot checks the real content.
        if (Number(request.headers.get("content-length") || 0) > 4_500_000) return { ok: false, response: deny(413, "Payload too large.") };
      }
      const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
      if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
      return { ok: true };
    }

    const publicCodeAction = rest[0] === "codes" && ["check", "servers", "redeem"].includes(rest[1] ?? "");
    if (["keys", "revoke", "delete", "purge", "trials", "accounts", "accounts-v2", "requests", "admin"].includes(rest[0] ?? "") || (rest[0] === "codes" && !publicCodeAction)) {
      // `premium.manage`, nicht „irgendeine Team-Rolle": sonst könnte schon
      // ein Tester Premium vergeben, entziehen und Codes erzeugen.
      if (isGlobalAdmin(session.user.id)) return { ok: true };
      if (!await hasTeamPermission(session.user.id, "premium.manage"))
        return { ok: false, response: deny(403, "This requires the 'premium.manage' permission.") };
      // Wie im Bot: Premium gilt serverübergreifend, eine auf einzelne Server
      // begrenzte Rolle reicht nicht. `null` heißt „ohne Begrenzung".
      const team = await fetchTeamAccess(session.user.id);
      if (!team?.is_owner && team?.accessible_guilds !== null)
        return { ok: false, response: deny(403, "Premium administration requires a role without a server restriction.") };
      return { ok: true };
    }

    // "Does this user have premium" belongs to the template bot, which
    // authenticates with its own token straight against the API. Serving
    // it here would let any signed-in browser read other accounts.
    if (rest[0] === "check") {
      return { ok: false, response: deny(403, "Not available through the dashboard.") };
    }

    // Der eigene Status. Die ID steht in der Adresse und kommt damit aus
    // dem Browser: nur die der angemeldeten Sitzung ist erlaubt.
    if (rest[0] === "me") {
      if (request.method !== "GET" || rest.length !== 2) return { ok: false, response: deny(404, "Unknown Premium action.") };
      if (rest[1] !== session.user.id) return { ok: false, response: deny(403, "You can only read your own Premium status.") };
      return { ok: true };
    }

    // Aktionen des angemeldeten Kontos; der Bot bindet sie an den Actor.
    // Abgeschlossene Liste: neue Routen sind erst nach Eintrag erreichbar.
    const own = `${request.method} ${rest.join("/")}`;
    if (publicCodeAction && rest.length === 2 ||
        ["POST redeem", "POST purchase-request", "POST notice/dismiss", "GET server-notice"].includes(own) ||
        /^POST server-notice\/[0-9]{1,15}\/dismiss$/.test(own)) return { ok: true };
    return { ok: false, response: deny(404, "Unknown Premium action.") };
  }

  if (scope === "compose") {
    // Shape: /compose/<guildId>/...
    // Posting as the bot into any channel is close to "manage messages",
    // so it needs a write permission, not guild.view.

    // Die Emoji-Liste ist serverunabhängig: sie zählt auf, welche
    // eigenen Emojis der Bot mitbringt, und verrät nichts über einen
    // konkreten Server. Für jeden Angemeldeten lesbar.
    //
    // Die Regel steht vor der guild_id-Prüfung, weil "emojis" keine
    // achtzehnstellige Zahl ist und sonst als fehlende guild_id
    // abgewiesen würde, bevor sie jemand erreichen kann.
    if (rest[0] === "emojis") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      return { ok: true };
    }

    // Dasselbe gilt für die vorgefertigten Texte: sie hängen an keinem
    // Server, sondern zählen auf, was der Bot an Vorlagen mitbringt.
    // Auch hier vor der guild_id-Prüfung, weil "templates" keine
    // achtzehnstellige Zahl ist.
    if (rest[0] === "templates") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      return { ok: true };
    }

    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    // Guild emoji names and CDN ids are read-only presentation data used by
    // the shared picker on every module page. Guild access above is enough;
    // channels.manage would wrongly hide them from specialised team roles.
    if (rest[1] === "emojis" && request.method === "GET") return { ok: true };
    // Viewing or loading a saved design does not send or change a message.
    // Creating codes and sending messages still require write permission.
    if (rest[1] === "codes" && request.method === "GET" &&
        (rest.length === 2 || (rest.length === 3 && /^\d{8}$/.test(rest[2])))) return { ok: true };
    if (rest.length === 3 && rest[1] === "codes" && rest[2] === "import" && request.method === "POST") return { ok: true };

    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    if (await hasTeamPermission(session.user.id, "channels.manage", guildId)) return { ok: true };
    return { ok: false, response: deny(403, "This requires the 'channels.manage' permission.") };
  }

  if (scope === "anonchat") {
    // Shape: /anonchat/<guildId>/...
    // The log here deanonymises members, so a plain guild.view is not
    // enough — reading it needs the same right as changing it.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    if (await hasTeamPermission(session.user.id, "settings.edit", guildId)) return { ok: true };
    return { ok: false, response: deny(403, "This requires the 'settings.edit' permission.") };
  }

  if (scope === "vanity") {
    // Shape: /vanity/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "leveling") {
    // Shape: /leveling/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "giveaways") {
    // Shape: /giveaways/<guildId>/...
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "settings.edit";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "tickets") {
    // Shape: /tickets/<guildId>/...
    // Same gate as the other per-guild scopes.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    // Ticket AI follows the guild dashboard access list. Once
    // verifyGuildAccess() above has admitted a signed-in user, they may view,
    // scan and edit the shared server knowledge as requested by the owner.
    if (rest[1] === "ai") return { ok: true };

    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "tickets.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "servertools") {
    // Shape: /servertools/<guildId>/<tool>/...
    // These read (and for webhooks, change) one specific guild, so the
    // gate is the same as everywhere else: Manage Server on that guild,
    // or the matching dashboard role.
    const guildId = rest[0];
    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    // Reached here through Discord's own Manage Server permission.
    if (!team || team.roles.length === 0) return { ok: true };

    const required = request.method === "GET" ? "guild.view" : "server.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "moderation") {
    // Shape: /moderation/<guildId>/<resource>/...
    const guildId = rest[0];
    const resource = rest[1] ?? "";

    if (!guildId) return { ok: false, response: deny(400, "guild_id missing.") };

    const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
    if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };

    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    // Wer den Server auf Discord verwaltet, behaelt seine Rechte.
    // Eine Dashboard-Rolle ist eine Zusatzbefugnis fuer Leute
    // OHNE solche Rechte -- sie darf niemandem etwas wegnehmen.
    // Ohne diese Zeile sperrte sich ein Server-Inhaber aus,
    // sobald er sich selbst irgendeine Rolle gab.
    if (await managesGuildOnDiscord(guildId, await sessionForRequest(request), true)) return { ok: true };

    const team = await fetchTeamAccess(session.user.id);
    // Someone who reached this point through Manage Server on Discord (and
    // holds no team role) keeps their usual rights.
    if (!team || team.roles.length === 0) return { ok: true };

    const mapping = MODERATION_PERMISSIONS[resource];
    const required = request.method === "GET" ? mapping?.GET : mapping?.WRITE;
    if (!required) return { ok: true };
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "team") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    const resource = rest[0] ?? "";

    // Jeder darf seinen *eigenen* Zugang abfragen -- und nur den.
    //
    // Die user_id steht im Pfad und kommt aus dem Browser. Vorher
    // stand hier ein bedingungsloses `return { ok: true }`, also
    // konnte jeder Angemeldete mit /team/me/<fremde-id> nachsehen,
    // welche Dashboard-Rollen jemand anderes hat. Keine Geheimnisse,
    // aber eine Auskunft über andere Leute, die niemand angefordert
    // hat -- und sie war mit einer geänderten URL zu holen.
    if (resource === "me") {
      const wanted = rest[1] ?? "";
      if (wanted && wanted !== session.user.id) {
        return {
          ok: false,
          response: deny(403, "You can only look up your own access."),
        };
      }
      return { ok: true };
    }

    // Per-owner bypasses are stricter than ordinary global admin access:
    // only IDs explicitly listed in OWNER_IDS may see or change them.
    if (resource === "owner-privileges") {
      const access = await fetchTeamAccess(session.user.id);
      if (access?.is_configured_owner) return { ok: true };
      return {
        ok: false,
        response: deny(403, "Only configured OWNER_IDS may manage owner bypasses."),
      };
    }

    // Owner and admin management is the highest privilege in the system:
    // a team role is never enough, only real owners get through.
    if (resource === "owners") {
      const access = await fetchTeamAccess(session.user.id);
      // Reading the list is fine for any owner or admin; changing it is
      // reserved for owners.
      if (request.method === "GET" ? access?.is_owner : access?.can_manage_owners) {
        return { ok: true };
      }
      return {
        ok: false,
        response: deny(403, "Only owners can manage owner and admin access."),
      };
    }

    const mapping = TEAM_PERMISSIONS[resource];
    const required = request.method === "GET" ? mapping?.GET : mapping?.WRITE;
    if (required && (await hasTeamPermission(session.user.id, required))) {
      return { ok: true };
    }
    return {
      ok: false,
      response: deny(403, required ? `This requires the '${required}' permission.` : "Not allowed."),
    };
  }

  if (scope === "access") {
    // Dashboard user management: who signed in, who is banned. Reading the
    // list needs team.view, banning somebody needs team.assign — same bar as
    // handing out roles, because a ban is the mirror image of that.
    const session = await sessionForRequest(request);
    if (!session?.user?.id || session.revoked) return { ok: false, response: deny(401, "Not signed in.") };
    if (!["GET", "HEAD"].includes(request.method)) {
      const origin = new URL(websiteOrigin(request.nextUrl.origin)).origin;
      if (request.headers.get("origin") !== origin) return { ok: false, response: deny(403, "Invalid request origin.") };
    }
    if (isGlobalAdmin(session.user.id)) return { ok: true };
    // Full user details include account security history and follow the same
    // permission as the Dashboard Users tab. List reads retain team.view.
    const details = rest[0] === "users" && rest.length === 2;
    const required = request.method === "GET" && !details ? "team.view" : "team.assign";
    if (await hasTeamPermission(session.user.id, required)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "servers") {
    // Global server management.
    //
    // This deliberately does NOT re-implement the permission model. The bot
    // knows who the Discord application owner is and who administrates which
    // server; duplicating that here is how the previous version ended up
    // rejecting the deployer's own requests with 403. The proxy only checks
    // "is this a signed-in human", and the bot makes the real decision.
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    const guildId = /^\d{17,20}$/.test(rest[0] ?? "") ? rest[0] : undefined;

    // Someone acting on one specific server may also get in through Discord's
    // own Manage Server permission, which is what verifyGuildAccess checks.
    if (guildId) {
      const access = await verifyGuildAccess(guildId, await sessionForRequest(request));
      if (access.allowed) return { ok: true };
    }

    // Reading the fleet overview is fine for anyone with dashboard access.
    if (request.method === "GET") {
      if (await hasTeamPermission(session.user.id, "guild.view")) return { ok: true };
      return { ok: false, response: deny(403, "This requires the 'guild.view' permission.") };
    }

    const isRoleWrite = rest.includes("roles") || rest.includes("members");
    const required = isRoleWrite ? "roles.manage" : "blacklist.manage";
    if (await hasTeamPermission(session.user.id, required, guildId)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  if (scope === "privacy") {
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };

    if (rest[0] === "admin") {
      if (!isGlobalAdmin(session.user.id)) {
        return { ok: false, response: deny(403, "Owner access required.") };
      }
      return { ok: true };
    }

    if (["status", "requests", "inventory", "export"].includes(rest[0] ?? "")) {
      if (request.method !== "GET" || rest[1] !== session.user.id) {
        return { ok: false, response: deny(403, "Only your own privacy data is available.") };
      }
      return { ok: true };
    }

    if (request.method === "POST" && ["request", "cancel"].includes(rest[0] ?? "")) {
      return { ok: true };
    }
    return { ok: false, response: deny(404, "Unknown privacy action.") };
  }

  if (scope === "bot") {
    // Persönliche Kontostatistiken dürfen ausschließlich für die ID der
    // eigenen Sitzung gelesen werden. Ein bloßes „angemeldet“ würde sonst
    // das Durchprobieren fremder Discord-IDs erlauben.
    if (rest[0] === "account") {
      const session = await sessionForRequest(request);
      if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
      if (rest[1] !== session.user.id) {
        return { ok: false, response: deny(403, "Only your own account is available.") };
      }
      const action = rest[2] ?? "";
      if (action === "companion" && rest[3] === "outfits" && rest.length === 4) {
        if (request.method !== "GET" && request.method !== "PATCH") {
          return { ok: false, response: deny(405, "Unsupported wardrobe action.") };
        }
        return { ok: true };
      }
      if (action === "companion" && rest[3] === "chat" && rest.length === 4) {
        if (!["GET", "POST", "DELETE"].includes(request.method)) {
          return { ok: false, response: deny(405, "Unsupported Cloudy action.") };
        }
        if (request.method === "POST") {
          let page: unknown;
          try {
            page = (await request.clone().json()).page;
          } catch {
            return { ok: false, response: deny(400, "Invalid Cloudy context.") };
          }
          if (typeof page !== "string" || page.length > 200 || !/^\/[A-Za-z0-9_/-]*$/.test(page)) {
            return { ok: false, response: deny(400, "Invalid Cloudy page.") };
          }
          const guild = page.match(/^\/dashboard\/guild\/(\d{17,20})(?:\/|$)/);
          if (guild) {
            const access = await verifyGuildAccess(guild[1]);
            if (!access.allowed) return { ok: false, response: deny(access.status, access.reason) };
          }
          if (page.startsWith("/dashboard/admin")) {
            const team = await fetchTeamAccess(session.user.id);
            if (!isGlobalAdmin(session.user.id) && !team?.is_owner && !team?.roles?.length) {
              return { ok: false, response: deny(403, "Dashboard team access required.") };
            }
          }
        }
        return { ok: true };
      }
      if (action === "companion" && rest.length !== 3) return { ok: false, response: deny(404, "Unknown Cloudy action.") };
      const allowed =
        (request.method === "GET" && ["", "security", "session-valid", "support", "preferences", "companion"].includes(action)) ||
        (request.method === "POST" && ["session", "revoke"].includes(action)) ||
        (request.method === "PATCH" && ["preferences", "companion"].includes(action));
      if (!allowed) return { ok: false, response: deny(404, "Unknown account action.") };
      return { ok: true };
    }

    // Die Zahlen der Startseite: ohne Anmeldung lesbar. Sie stehen
    // ohnehin auf jeder oeffentlichen Bot-Liste, und die Startseite
    // ist nun einmal oeffentlich.
    if (rest.length === 1 && ["numbers", "featured-servers", "growth"].includes(rest[0] ?? "") && request.method === "GET") {
      return { ok: true };
    }
    // Öffentliche Weltkarte: GET liest ausschließlich aggregierte Länderwerte,
    // POST zählt einen Seitenaufruf. Das Land kommt aus dem Hosting-Header und
    // wird unten serverseitig als X-Firewall-Country weitergereicht.
    if (rest[0] === "visitor-map" && ["GET", "POST"].includes(request.method)) {
      return { ok: true };
    }
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    return { ok: true };
  }

  if (scope === "cookies") {
    // Genau EINE Route ist ohne Anmeldung erreichbar: das Festhalten
    // der Bestaetigung. Sie muss es sein -- der Hinweis erscheint auf
    // der oeffentlichen Startseite, lange bevor sich jemand anmeldet.
    // Wer angemeldet ist, dessen Discord-ID haengt der Handler weiter
    // unten aus der Sitzung an; aus dem Browser wird sie nie
    // uebernommen.
    if (request.method === "POST" && rest[0] === "consent") {
      return { ok: true };
    }

    // Alles Uebrige ist die Nachweisliste. Sie nennt Discord-Konten
    // und Zeitpunkte, also gilt dieselbe Schwelle wie fuer die
    // Dashboard-Nutzer: team.view zum Lesen, team.assign zum Loeschen.
    // Ein Loeschen ist hier keine Kleinigkeit -- es entfernt den
    // Nachweis einer Einwilligung.
    const session = await sessionForRequest(request);
    if (!session?.user?.id) return { ok: false, response: deny(401, "Not signed in.") };
    if (isGlobalAdmin(session.user.id)) return { ok: true };

    const required = request.method === "GET" ? "team.view" : "team.assign";
    if (await hasTeamPermission(session.user.id, required)) return { ok: true };

    return { ok: false, response: deny(403, `This requires the '${required}' permission.`) };
  }

  return { ok: false, response: deny(404, "Unknown API scope.") };
}

async function handler(request: NextRequest, context: { params: Promise<{ path?: string[] }> }) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(websiteOrigin(request.nextUrl.origin)).origin)) return deny(403, "Invalid request origin.");
  }
  const segments = (await context.params).path ?? [];
  if (segments.length === 0) return deny(404, "Not found.");
  // Vor jeder Rechteprüfung: geprüfter und aufgerufener Pfad müssen gleich sein.
  if (!validProxySegments(segments)) return deny(404, "Not found.");

  let auth;
  try { auth = await authorize(segments, request); }
  catch (error) {
    console.error("[BFF] Security authorization unavailable", error instanceof Error ? error.name : "Error");
    return NextResponse.json({ detail: "Die Verbindung wird wiederhergestellt. Bitte gleich erneut versuchen.", code: "security_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "2" } });
  }
  if (!auth.ok) return auth.response;

  // Preserve the trailing slash the FastAPI router expects on collection routes.
  const trailing = request.nextUrl.pathname.endsWith("/") ? "/" : "";
  const url = new URL(`${API_BASE_URL}/${proxyPath(segments)}${trailing}`);
  request.nextUrl.searchParams.forEach((value, key) => url.searchParams.set(key, value));

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (API_KEY) headers.Authorization = `Bearer ${API_KEY}`;
  if (segments[0] === "admin" && (segments[1] === "umzug" && ["download", "einspielen"].includes(segments[2]) || segments[1] === "backups" && ["download", "restore", "export-all", "import-all"].includes(segments.at(-1) || ""))) {
    const code = request.headers.get("x-dashboard-maintenance-totp") || "";
    if (!/^[0-9]{6}$/.test(code)) return deny(403, "Owner-TOTP erforderlich.");
    headers["X-Dashboard-Maintenance-Totp"] = code;
  }
  const ingress = trustedIngress(request.headers);
  headers["X-Firewall-Client-IP"] = ingress.ip;
  if (ingress.country) headers["X-Firewall-Country"] = ingress.country;
  const browserAgent = request.headers.get("user-agent");
  if (browserAgent) headers["User-Agent"] = browserAgent;

  const session = await sessionForRequest(request);
  const actorId = session?.user?.id;
  if (actorId && segments[0] === "bot" && segments[1] === "account" && segments[2] === actorId && segments[3] === "session") {
    // The browser cannot fabricate another authentication timestamp or identity.
    const issued = Number(session?.sessionIssuedAtMs || 0);
    if (!Number.isSafeInteger(issued) || issued <= 0) return deny(401, "Please sign in again.");
    headers["X-Account-Session-Issued-At"] = String(issued);
    // A destination is captured on the server at OAuth completion. Legacy
    // confirmations have no recorded destination; do not infer one from URLs.
    headers["X-Account-Entry-Path"] = "";
  }
  if (actorId) headers["X-Firewall-Actor"] = String(actorId);
  if (actorId) {
    if (isOwnerId(actorId)) headers["X-Firewall-Owner"] = "1";
  }

  // Support identities are derived from the signed session and trusted role
  // lookup here. The browser cannot impersonate another supporter or owner by
  // placing names, avatars or roles in its JSON body.
  if (actorId && segments[0] === "support") {
    const team = await fetchTeamAccess(actorId);
    const role = team?.is_owner ? "Owner" : team?.roles?.[0]?.label ?? "Member";
    headers["X-Dashboard-User-Id"] = actorId;
    headers["X-Dashboard-User-Name"] = encodeURIComponent(session?.user?.name ?? "Discord-Nutzer");
    headers["X-Dashboard-User-Avatar"] = encodeURIComponent(session?.user?.image ?? "");
    headers["X-Dashboard-User-Role"] = encodeURIComponent(role);
    headers["X-Dashboard-Actor-Kind"] = segments[1] === "guild" ? "owner" : "supporter";
  }

  // ── Binaerer Upload: unveraendert durchreichen ─────────────────────
  //
  // Der Umzug schickt eine ZIP-Datei. `request.text()` weiter unten
  // dekodiert den Rumpf als UTF-8, und jedes Byte, das keine gueltige
  // UTF-8-Folge ist, wird dabei durch U+FFFD ersetzt. Bei einem Archiv
  // ist das die Mehrzahl der Bytes -- es kaeme unbrauchbar an, und der
  // Fehler ("keine gueltige ZIP-Datei") entstuende erst im Bot, weit
  // weg von der Ursache.
  //
  // Deshalb hier vorher abbiegen und den Datenstrom unangetastet
  // weiterreichen. Die JSON-Behandlung darunter bleibt, wie sie war.
  const istBinaer = (request.headers.get("content-type") || "")
    .toLowerCase()
    .includes("zip");

  if (["supportqueue", "teamlist", "teamupdate"].includes(segments[0]) && !["GET", "HEAD", "DELETE"].includes(request.method)
      && !(request.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return deny(415, ["teamlist", "teamupdate"].includes(segments[0]) ? "Team-Einstellungen und Bilder erwarten JSON." : "Support-Einstellungen und Audioimporte erwarten JSON.");
  }

  if (istBinaer && segments[0] !== "supportqueue" && !["GET", "HEAD"].includes(request.method)) {
    if (segments[0] !== "admin" || segments[1] !== "umzug" || !["pruefen", "einspielen"].includes(segments[2]) || !actorId) return deny(415, "Unsupported archive endpoint.");
    if (!request.body || Number(request.headers.get("content-length") || 0) > MAX_ARCHIVE_BYTES) return deny(413, "Archive is empty or too large.");
    url.searchParams.set("actor", actorId);
    headers["Content-Type"] = "application/zip";
    headers["X-Cloudtix-Actor"] = await signedActorHeader(url, request.method, actorId, isOwnerId(actorId), headers, undefined, "bff", true);
    try {
      const upstream = await backendFetch(url.toString(), {
        method: request.method,
        headers,
        body: boundedStream(request.body),
        duplex: "half",
        cache: "no-store", signal: AbortSignal.timeout(125_000),
      } as RequestInit & { duplex: string });

      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: {
          "Content-Type":
            upstream.headers.get("content-type") || "application/json",
          "Cache-Control": "no-store",
        },
      });
    } catch (error: any) {
      console.error(`[BFF] Upload fehlgeschlagen fuer ${url}:`, error?.message ?? error);
      return deny(502, "Bot API is unreachable. Is the bot running?");
    }
  }

  let body: string | undefined;
  if (!["GET", "HEAD"].includes(request.method)) {
    const customBotPayload = segments[0] === "custom-bot" || segments[0] === "admin" && ["custom-bots", "music-bots"].includes(segments[1]);
    if ((["supportqueue", "teamlist", "teamupdate", "partnerships", "absences", "rp-assistant", "claudex", "case-menu", "nicknames", "discord-control", "support-ai"].includes(segments[0]) || customBotPayload) && request.body) {
      const smallPayload = ["partnerships", "absences", "rp-assistant", "case-menu", "nicknames", "discord-control", "support-ai"].includes(segments[0]);
      const limit = segments[0] === "claudex" ? 384 * 1024 : segments[0] === "support-ai" ? 48 * 1024 : smallPayload ? 16 * 1024 : customBotPayload ? 2048 : (segments[0] === "teamupdate" ? 24 : 12) * 1024 * 1024;
      const reader = request.body.getReader();
      const decoder = new TextDecoder();
      let size = 0;
      const parts: string[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > limit) { await reader.cancel(); return deny(413, smallPayload ? `Request is too large (${limit / 1024} KiB maximum).` : customBotPayload ? "Custom Bot request is too large." : "Die Datei darf höchstens 8 MiB groß sein."); }
        parts.push(decoder.decode(value, { stream: true }));
      }
      parts.push(decoder.decode());
      body = parts.join("");
    } else {
      const reader = request.body?.getReader(); const parts: Uint8Array[] = []; let size = 0;
      if (Number(request.headers.get("content-length") || 0) > 24 * 1024 * 1024) return deny(413, "Request too large.");
      if (reader) while (true) {
        const { done, value } = await reader.read(); if (done) break;
        size += value.byteLength; if (size > 24 * 1024 * 1024) { await reader.cancel(); return deny(413, "Request too large."); }
        parts.push(value);
      }
      const bytes = new Uint8Array(size); let offset = 0;
      for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
      body = new TextDecoder().decode(bytes);
    }

    // Aenderungen ueber Cloudy brauchen eine frische Freigabe fuer genau
    // diesen Pfad und Inhalt. Sie ersetzt keine Rechtepruefung: authorize()
    // ist oben bereits gelaufen. Der Vermerk landet signiert im Protokoll.
    const cloudyTicket = request.headers.get(CLOUDY_TICKET_HEADER);
    if (cloudyTicket !== null) {
      const release = actorId ? verifyCloudyTicket(cloudyTicket, actorId, request.method, `/${segments.join("/")}`, body ?? "") : null;
      if (!release) return deny(403, "Die Freigabe für Cloudy ist abgelaufen oder passt nicht zu dieser Änderung.");
      headers["X-Dashboard-Via"] = "cloudy";
      headers["X-Dashboard-Via-Confirmed"] = release.confirmed ? "1" : "0";
    } else if (actorId && request.headers.get("x-cloudy-page") === "1") {
      // Cloudy hat ein vorhandenes Bedienelement der Seite betaetigt.
      headers["X-Dashboard-Via"] = "cloudy-page";
    }

    // ── Ohne Sitzung: die Konto-Felder ausdruecklich leeren ──────────
    //
    // Der Block darunter laeuft nur MIT `actorId`. Das reichte, solange
    // jede schreibende Route eine Anmeldung verlangte. Die
    // Cookie-Bestaetigung tut das nicht -- sie kommt von der
    // oeffentlichen Startseite --, und damit rutschte ein aus dem
    // Browser mitgeschicktes `user_id` unveraendert durch: der
    // „Nachweis" haette behauptet, ein fremdes Konto habe bestaetigt.
    //
    // Nachgemessen mit einer POST-Anfrage ohne Sitzungs-Cookie, bevor
    // diese Zeilen hier standen.
    if (body && !actorId) {
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          delete parsed.actor;
          parsed.user_id = "";
          parsed.user_name = "";
          body = JSON.stringify(parsed);
        }
      } catch {
        // kein JSON, unveraendert weiterreichen
      }
    }

    // The `actor` must come from the session, never from the client — a
    // forged actor would bypass the rank check when assigning roles.
    if (body && actorId) {
      try {
        const parsed = JSON.parse(body);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          parsed.actor = actorId;
          // Redeeming binds a key to an account for good. The account has
          // to be the signed-in one: a user_id from the browser would let
          // anyone activate premium onto someone else's id.
          if (segments[0] === "premium" && segments[1] === "redeem") {
            parsed.user_id = actorId;
          }
          // Dasselbe für den Tester-Bereich: der Bot entscheidet
          // anhand der user_id, wer Tester ist und wessen Meldungen
          // jemand sieht. Käme sie aus dem Browser, schriebe sich
          // jeder eine fremde ID hinein.
          if (segments[0] === "tester") {
            parsed.user_id = actorId;
            if (segments[1] === "bug-report") {
              parsed.user_name = session?.user?.name ?? "";
            }
          }
          // Datenschutzanträge gehören immer zur aktuellen Sitzung. Weder
          // Nutzer-ID noch Prüfer dürfen aus einem Browserfeld stammen.
          if (segments[0] === "privacy") {
            if (segments[1] === "request" || segments[1] === "cancel") {
              parsed.user_id = actorId;
              parsed.username = session?.user?.name ?? "";
            }
            if (segments[1] === "admin" && segments[2] === "decide") {
              parsed.actor = actorId;
            }
          }
          // Team-Bewerbungen: die Bewerbung gehoert der angemeldeten
          // Person. Kaeme die user_id aus dem Browser, koennte jeder
          // im Namen anderer bewerben -- und die Regel "eine
          // Bewerbung pro Person" waere mit einer erfundenen ID
          // beliebig oft zu umgehen.
          //
          // Name und Bild kommen aus derselben Quelle, damit im
          // Admin-Dashboard nicht steht, was jemand sich selbst
          // ausgedacht hat.
          if (segments[0] === "webapply" && segments[1] === "submit") {
            parsed.user_id = actorId;
            parsed.user_name = session?.user?.name ?? "";
            parsed.avatar = session?.user?.image ?? "";
          }
          if (segments[0] === "webapply" && segments[1] === "decide") {
            parsed.actor_name = session?.user?.name ?? "";
          }
          // Die Cookie-Bestaetigung. Sie ist der Nachweis nach Art. 7
          // Abs. 1 DSGVO -- und ein Nachweis, in den der Browser eine
          // beliebige Discord-ID schreiben darf, belegt nichts.
          // Deshalb kommen Konto und Name ausschliesslich aus der
          // Sitzung; ein mitgeschickter Wert wird ueberschrieben.
          //
          // Ist niemand angemeldet, stehen hier leere Zeichenketten.
          // Das ist der Normalfall: der Hinweis erscheint auf der
          // oeffentlichen Startseite.
          if (segments[0] === "cookies" && segments[1] === "consent") {
            parsed.user_id = actorId ?? "";
            parsed.user_name = session?.user?.name ?? "";
          }
          // Beta-Antraege: die erste der fuenf Fragen ist das
          // Discord-Konto, und sie laesst sich im Formular
          // ausdruecklich nicht ausfuellen. Damit das auch stimmt,
          // wird sie hier aus der Sitzung gesetzt.
          //
          // Kaeme sie aus dem Browser, koennte jeder einen Antrag auf
          // ein fremdes Konto stellen -- und bei Annahme bekaeme das
          // fremde Konto Premium.
          //
          // Name und Bild aus derselben Quelle, damit im
          // Admin-Dashboard nicht steht, was jemand sich selbst
          // ausgedacht hat.
          if (segments[0] === "beta") {
            parsed.user_id = actorId;
            parsed.user_name = session?.user?.name ?? "";
            parsed.avatar = session?.user?.image ?? "";
          }
          if (segments[0] === "ideas") {
            parsed.user_id = actorId;
            parsed.user_name = session?.user?.name ?? "";
            parsed.avatar = session?.user?.image ?? "";
            parsed.admin = isGlobalAdmin(actorId);
          }
          body = JSON.stringify(parsed);
        }
      } catch {
        // not JSON, forward unchanged
      }
    }
  }

  // Der `actor` als Abfrageparameter -- für JEDE Methode, nicht nur
  // DELETE.
  //
  // Vorher stand hier `request.method === "DELETE"`. Das reichte genau
  // so lange, wie ausschließlich schreibende Routen den Aufrufer
  // brauchten: POST und PATCH bekommen ihn im JSON-Körper, DELETE hat
  // keinen Körper und deshalb diesen Zweig. Eine **lesende** Route, die
  // eine Rechteprüfung macht, fiel durch beide Raster — sie bekam
  // `actor=""` und antwortete zuverlässig mit 403. Genau das ist beim
  // Nutzer-Nachschlag passiert: "Du darfst Nutzer nachschlagen nicht.",
  // egal wer angemeldet war.
  //
  // `set` statt `append`: ein aus dem Browser mitgeschickter Wert wird
  // überschrieben, nicht ergänzt. Sonst könnte jemand eine fremde ID in
  // die URL schreiben und damit fremde Rechte erben.
  if (actorId) {
    url.searchParams.set("actor", actorId);
    if (segments[0] === "ideas" && isGlobalAdmin(actorId)) {
      url.searchParams.set("admin", "true");
    }
  } else {
    // Ohne Sitzung darf erst recht kein Wert aus dem Browser
    // durchrutschen.
    url.searchParams.delete("actor");
  }

  // Der Tester-Bereich liest die user_id auch bei GET. Sie kommt
  // immer aus der Sitzung -- ein mitgeschickter Wert wird
  // überschrieben, nicht ergänzt.
  if (segments[0] === "tester" && actorId) {
    url.searchParams.set("user_id", actorId);
  }

  // Die Community-Vorlagen zeigen, wie DER ANGEMELDETE Nutzer
  // abgestimmt hat. Die ID kommt aus der Sitzung, nie aus dem Browser
  // -- sonst liest jeder die Stimmen eines anderen aus, indem er eine
  // fremde ID in die URL schreibt. Ein mitgeschickter Wert wird
  // überschrieben, nicht ergänzt.
  if (segments[0] === "templates" && request.method === "GET") {
    url.searchParams.set("user_id", actorId ?? "");
  }

  // Die Befehls-Statistik zeigt die Namen jedes Servers, auf dem der
  // Bot ist. Der Bot maskiert sie für alle außer Ownern -- dafür muss
  // er wissen, wer fragt. Die ID kommt aus der Sitzung, nie aus dem
  // Browser: ein mitgeschickter Wert wird überschrieben, sonst setzt
  // sich jeder eine Owner-ID in die URL.
  if (segments[0] === "admin" && segments[1] === "command-stats") {
    url.searchParams.set("actor", actorId ?? "");
  }

  // Der Beta-Bereich beim LESEN. Die Antwort haengt daran, wer fragt:
  // welchen Antrag jemand hat, ob sein Premium-Fenster erscheint.
  //
  // Aus der Sitzung, nie aus dem Browser -- sonst liest jeder den
  // Antrag eines anderen aus, indem er eine fremde ID in die Adresse
  // schreibt. Name und Bild kommen mit, damit das Formular das echte
  // Discord-Konto anzeigt und nicht eines, das jemand hineinschreibt.
  if (segments[0] === "beta" && request.method === "GET") {
    url.searchParams.set("user_id", actorId ?? "");
    url.searchParams.set("user_name", session?.user?.name ?? "");
    url.searchParams.set("avatar", session?.user?.image ?? "");
  }

  if (((segments[0] === "dashboard-ai" && segments[2] === "connection") || ["absences", "nicknames", "discord-control", "support-ai"].includes(segments[0]) || ["claudex", "case-menu"].includes(segments[0]) && segments[1] !== "admin") && actorId) {
    // authorize() has verified this exact guild. Never copy this proof from
    // browser headers: it is signed, actor/path/body-bound and expires in 30s.
    headers["X-Dashboard-Guild-Access"] = segments[1];
  }
  if (actorId || !["GET", "HEAD"].includes(request.method)) headers["X-Cloudtix-Actor"] = await signedActorHeader(url, request.method, actorId || "public",
    Boolean(actorId && isOwnerId(actorId)), headers, body, actorId ? "bff" : "public");
  const targetUrl = url.toString();
  const configTransfer = segments[0] === "guilds" && segments[2] === "config" && segments[3] === "transfer";
  const exporting = configTransfer && ["catalog", "create"].includes(segments[4]);

  try {
    const upstream = await backendFetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
    });

    const headersOut: Record<string, string> = {
      "Content-Type": upstream.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    };

    // File downloads (config export, backup zips) only work if the
    // Content-Disposition survives the proxy. Without it the browser just
    // renders the JSON in a tab instead of saving it.
    if (["teamlist", "teamupdate", "extras"].includes(segments[0])) headersOut["X-Content-Type-Options"] = "nosniff";
    const contentPolicy = upstream.headers.get("content-security-policy");
    if (segments[0] === "extras" && contentPolicy) headersOut["Content-Security-Policy"] = contentPolicy;
    const disposition = upstream.headers.get("content-disposition");
    if (disposition) headersOut["Content-Disposition"] = disposition;

    const length = upstream.headers.get("content-length");
    // Fetch decodes compressed upstream bodies, so their original length no longer applies.
    if (length && (!configTransfer || !upstream.headers.has("content-encoding"))) headersOut["Content-Length"] = length;
    const retryAfter = upstream.headers.get("retry-after");
    if (exporting && retryAfter) headersOut["Retry-After"] = retryAfter;

    // RP only: validate the freshly authorized current representation. No
    // upstream/auth cache, no public data cache, no buffering file streams.
    if (request.method === "GET" && segments[0] === "rp-assistant" && segments.length === 2 && actorId) {
      const validated = await validatePrivateJson(request, upstream, actorId, targetUrl);
      if (validated) return validated;
    }

    // Applicants read their own application without the staff account behind it.
    if (segments[0] === "webapply" && ["me", "submit"].includes(segments[1]) && headersOut["Content-Type"].includes("json")) {
      const own = ownApplicationView(await upstream.json());
      return NextResponse.json(own, { status: upstream.status, headers: { "Cache-Control": "no-store" } });
    }

    // Pass the body straight through as a stream. Buffering it first
    // (arrayBuffer/text) holds the whole file in memory, which breaks large
    // backup downloads on a small container — and reading it as text would
    // corrupt the zip archives on top of that.
    return new NextResponse(upstream.body, {
      status: upstream.status,
      headers: headersOut,
    });
  } catch (error: any) {
    console.error("[BFF] Upstream request failed:", error?.name || "RequestError");
    if (exporting && ["TimeoutError", "AbortError"].includes(error?.name)) {
      return deny(504, "Das Laden der Exporteinstellungen hat zu lange gedauert. Bitte versuche es erneut.");
    }
    return deny(502, "Bot API is unreachable. Is the bot running?");
  }
}

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
export const DELETE = handler;
