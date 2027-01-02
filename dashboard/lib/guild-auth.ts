import { getDiscordAccessToken } from "./server-discord-token";
import { fetchDashboardBan, rememberDashboardDenial } from "@/lib/auth-checks";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
/**
 * Guild authorization helpers.
 *
 * The bot API is a trusted backend: anything that reaches it may read and write
 * every guild's configuration. Therefore the dashboard must never expose the API
 * key to the browser, and every request coming from a browser must be checked
 * against the *user's* Discord permissions before it is forwarded.
 *
 * This module answers a single question: "is the logged-in user allowed to
 * manage guild X?" — by asking Discord itself with the user's OAuth token.
 */

import { getServerSession } from "next-auth/next";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";

const MANAGE_GUILD = BigInt(0x20);
const ADMINISTRATOR = BigInt(0x8);

/**
 * Discord user IDs that may access the global admin panel.
 *
 * `OWNER_IDS` steht bewusst mit in der Liste. Der Bot liest beide Namen
 * (`utils/dashboard_roles.py`), das Dashboard las lange nur `ADMIN_IDS` --
 * und auf einer Installation, die nur `OWNER_IDS` setzt, hielt der Bot
 * den Betreiber für einen Inhaber, der Proxy aber nicht. Jede
 * Admin-Anfrage wurde dann abgewiesen, bevor sie den Bot überhaupt
 * erreichte. Beide Hälften müssen dieselbe Liste sehen.
 */
export function getAdminIds(): string[] {
  // Union, never fallback: when ADMIN_IDS is set as well as OWNER_IDS the old
  // `a || b` expression silently discarded every owner. That locked owners
  // out of the Firewall and other global administration routes.
  return Array.from(new Set([
    process.env.ADMIN_IDS || "",
    process.env.OWNER_IDS || "",
    process.env.NEXT_PUBLIC_ADMIN_IDS || "",
  ].flatMap((raw) => raw.split(","))))
    .map((id) => id.trim())
    .filter(Boolean);
}

export function isGlobalAdmin(userId?: string | null): boolean {
  if (!userId) return false;
  return getAdminIds().includes(userId);
}

/** Fixed deployment owners. This list is server-only and is never exposed to clients. */
export function getConfiguredOwnerIds(): string[] {
  return (process.env.OWNER_IDS || process.env.ADMIN_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export function isConfiguredOwner(userId?: string | null): boolean {
  if (!userId) return false;
  return getConfiguredOwnerIds().includes(String(userId).trim());
}

/** Strict OWNER_IDS check for the per-owner bypass editor (ADMIN_IDS excluded). */
export function isOwnerId(userId?: string | null): boolean {
  if (!userId) return false;
  return (process.env.OWNER_IDS || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(String(userId).trim());
}

interface DiscordPartialGuild {
  banner?: string | null;
  id: string;
  name: string;
  icon: string | null;
  owner?: boolean;
  permissions: string;
  approximate_member_count?: number;
}

/**
 * Small in-memory cache so we do not hit Discord's `/users/@me/guilds`
 * rate limit (which is a strict 1 request per second per token).
 * Keyed by access token, expires after 60 seconds.
 */
const guildCache = new Map<string, { guilds: DiscordPartialGuild[]; expires: number }>();
const CACHE_TTL_MS = 60_000;

/**
 * Läuft für ein Token gerade schon eine Anfrage, hängen sich weitere
 * Aufrufer an *dieselbe* Zusage statt eine zweite Anfrage zu stellen.
 *
 * ── Warum das nötig ist ─────────────────────────────────────────────
 *
 * Eine einzige Serverseite löst ein Bündel gleichzeitiger Prüfungen aus:
 * `layout.tsx` ruft `verifyGuildAccess`, und jeder Datenabruf der Seite
 * geht durch `/api/bot/[...path]`, das noch einmal `verifyGuildAccess`
 * bzw. `managesGuildOnDiscord` aufruft. Alle starten praktisch
 * gleichzeitig, alle finden den Cache leer -- denn geschrieben wird er
 * erst *nach* der Antwort -- und alle fragen Discord.
 *
 * `/users/@me/guilds` erlaubt aber nur eine Anfrage pro Sekunde und
 * Token. Die erste kommt durch, der Rest bekommt 429. Und weil ein
 * Fehlschlag ohne Cache eine leere Liste liefert, ist der Server "nicht
 * gefunden" und der Nutzer sieht "Access Denied" -- obwohl er
 * Administrator ist. Neu laden half, weil der Cache dann warm war.
 *
 * Mit dem Sammelpunkt hier stellt ein Bündel nur noch *eine* Anfrage.
 */
const guildInFlight = new Map<string, Promise<DiscordPartialGuild[]>>();

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of guildCache.entries()) {
    if (entry.expires <= now) guildCache.delete(key);
  }
}

/** Authorization callers fail closed; the server picker distinguishes an outage
 * from a genuinely empty guild list through the strict variant below. */
export async function fetchUserGuilds(
  accessToken: string,
): Promise<DiscordPartialGuild[]> {
  try {
    return await fetchUserGuildsStrict(accessToken);
  } catch {
    return [];
  }
}

export async function fetchUserGuildsStrict(
  accessToken: string,
): Promise<DiscordPartialGuild[]> {
  pruneCache();
  const cached = guildCache.get(accessToken);
  if (cached && cached.expires > Date.now()) return cached.guilds;
  const pending = guildInFlight.get(accessToken);
  if (pending) return pending;

  const request = (async (): Promise<DiscordPartialGuild[]> => {
    for (let attempt = 0; attempt < 3; attempt++) {
      let response: Response;
      try {
        response = await fetch(
          "https://discord.com/api/v10/users/@me/guilds?with_counts=true&limit=200",
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            cache: "no-store",
            signal: AbortSignal.timeout(5000),
          },
        );
      } catch {
        if (attempt === 2)
          throw new Error("Fehler beim Verbinden mit Discord.");
        await new Promise((resolve) =>
          setTimeout(resolve, 300 * (attempt + 1)),
        );
        continue;
      }
      if (response.ok) {
        const guilds: unknown = await response.json();
        if (
          !Array.isArray(guilds) ||
          guilds.some(
            (guild) =>
              !guild ||
              typeof guild.id !== "string" ||
              !/^\d{15,22}$/.test(guild.id) ||
              typeof guild.name !== "string",
          )
        ) {
          throw new Error("Discord hat keine gültige Serverliste geliefert.");
        }
        guildCache.set(accessToken, {
          guilds,
          expires: Date.now() + CACHE_TTL_MS,
        });
        return guilds;
      }
      if (response.status === 429 && attempt < 2) {
        const body = await response.json().catch(() => null);
        const seconds = Number(
          response.headers.get("Retry-After") || body?.retry_after || 1,
        );
        // Respect the actual interval; a long limit must not cause rapid retries.
        if (!Number.isFinite(seconds) || seconds < 0 || seconds > 5) {
          throw new Error(
            "Discord begrenzt gerade die Anfragen. Bitte versuche es in Kürze erneut.",
          );
        }
        await new Promise((resolve) =>
          setTimeout(resolve, Math.max(100, seconds * 1000)),
        );
        continue;
      }
      if (response.status >= 500 && attempt < 2) {
        await new Promise((resolve) =>
          setTimeout(resolve, 300 * (attempt + 1)),
        );
        continue;
      }
      throw new Error("Deine Discord-Server konnten nicht geladen werden.");
    }
    throw new Error("Deine Discord-Server konnten nicht geladen werden.");
  })();
  guildInFlight.set(accessToken, request);
  try {
    return await request;
  } finally {
    if (guildInFlight.get(accessToken) === request)
      guildInFlight.delete(accessToken);
  }
}

export function hasManagePermission(guild: DiscordPartialGuild): boolean {
  if (guild.owner === true) return true;
  try {
    const perms = BigInt(guild.permissions);
    return (perms & ADMINISTRATOR) === ADMINISTRATOR || (perms & MANAGE_GUILD) === MANAGE_GUILD;
  } catch {
    return false;
  }
}

/**
 * Verwaltet dieser Nutzer den Server auf **Discord** selbst?
 *
 * ── Warum es diese Frage braucht ────────────────────────────────────
 *
 * Der Proxy prüfte bisher in jedem Server-Bereich so:
 *
 *     const team = await fetchTeamAccess(userId);
 *     if (!team || team.roles.length === 0) return { ok: true };
 *     if (await hasTeamPermission(...)) return { ok: true };
 *     return deny(403);
 *
 * Ohne Dashboard-Rolle kam man also durch — die Discord-Prüfung lief
 * ja darüber. **Mit** Rolle zählte ab da nur noch die Rolle. Die Rolle
 * hat die Discord-Rechte nicht ergänzt, sondern **ersetzt**.
 *
 * Wer sich als Server-Inhaber selbst eine Rolle wie „Ticket Support“
 * gab, konnte auf dem eigenen Server nichts mehr einstellen: „missing
 * permission“, bei jeder Einstellung. Rolle weg — ging wieder. Genau
 * so hat der Nutzer es gemeldet, und genau so ist es nachgemessen.
 *
 * Eine Rolle ist eine **Zusatzbefugnis** für Leute ohne Discord-Rechte.
 * Sie darf niemandem etwas wegnehmen. Diese Funktion beantwortet
 * deshalb die eine Frage, die dafür fehlte: hat der Nutzer die Rechte
 * schon von Discord? Dann gilt das weiter, ganz gleich welche Rolle er
 * sonst noch trägt.
 *
 * `false` ist die sichere Antwort: ohne Sitzung, ohne Token oder bei
 * einer fehlgeschlagenen Anfrage an Discord wird die Rollenprüfung
 * angewandt — die ist enger, nicht weiter.
 */
export async function managesGuildOnDiscord(guildId: string, checkedSession?: Session | null, allowCloudtixOwner = false): Promise<boolean> {
  const session = checkedSession === undefined ? await getServerSession(authOptions) : checkedSession;
  if (!session?.user?.id || !/^\d{17,20}$/.test(String(guildId))) return false;
  const accessToken = await getDiscordAccessToken(session);
  if (accessToken) {
    const guilds = await fetchUserGuilds(accessToken);
    const guild = guilds.find(g => String(g.id) === String(guildId));
    if (guild && hasManagePermission(guild)) return true;
  }
  return allowCloudtixOwner && await hasCloudtixOwnership(guildId,session.user.id);
}

/** Language, prefix and the setup progress belong to people who manage the server. */
export async function mayChangeGuildSetup(guildId: string, checkedSession?: Session | null): Promise<boolean> {
  const session = checkedSession === undefined ? await getServerSession(authOptions) : checkedSession;
  const actor = session?.user?.id;
  return Boolean(actor && (isGlobalAdmin(actor) || await managesGuildOnDiscord(guildId, session, true) || await hasTeamPermission(actor, "settings.edit", guildId)));
}

/** Discord ownership stays strict unless a server dashboard explicitly opts in. */
export async function ownsGuildOnDiscord(guildId: string, allowCloudtixOwner = false): Promise<boolean> {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !/^\d{17,20}$/.test(String(guildId))) return false;
  const accessToken = await getDiscordAccessToken(session);
  if (accessToken) {
    const guilds = await fetchUserGuilds(accessToken);
    if (guilds.find(item=>String(item.id)===String(guildId))?.owner === true) return true;
  }
  return allowCloudtixOwner && await hasCloudtixOwnership(guildId,session.user.id);
}

export interface GuildAccessResult {
  allowed: boolean;
  /** HTTP status to answer with when `allowed` is false. */
  status: number;
  reason: string;
  userId?: string;
}

/** Ask the trusted bot whether this member has a per-server role/user grant. */
export async function hasDelegatedGuildAccess(guildId: string, userId: string): Promise<boolean> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.DASHBOARD_API_KEY || "";
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await backendFetch(
      `${API_BASE_URL}/guild-access/${guildId}/check/${userId}`,
      { headers, cache: "no-store" }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { allowed?: boolean };
    return Boolean(data.allowed);
  } catch {
    // Fail closed: a backend outage must never manufacture dashboard access.
    return false;
  }
}

/** A per-server ownership grant never confers global bot-owner authority. */
export async function hasCloudtixOwnership(guildId: string, userId: string): Promise<boolean> {
  if (!/^\d{17,20}$/.test(guildId) || !/^\d{17,20}$/.test(userId)) return false;
  try {
    const key = process.env.DASHBOARD_API_KEY || "";
    const response = await backendFetch(`${API_BASE_URL}/guild-access/${guildId}/check/${userId}`, {
      headers: key ? { Authorization: `Bearer ${key}` } : {}, cache: "no-store",
    });
    if (!response.ok) return false;
    const value = await response.json();
    return value.allowed === true && value.source === "cloudtix_owner";
  } catch { return false; }
}

/** Strict deployment OWNER_IDS, including deployments configured only on the bot. */
export async function verifyOwnerIdAccess(checkedSession?: Session | null): Promise<GuildAccessResult> {
  const session = checkedSession === undefined ? await getServerSession(authOptions) : checkedSession;
  if (session?.securityUnavailable) return { allowed:false,status:503,reason:"Security service unavailable." };
  const userId = session?.user?.id;
  if (!userId) return { allowed:false,status:401,reason:"Not signed in." };
  if (isOwnerId(userId) || (await fetchTeamAccess(userId,true))?.is_configured_owner === true)
    return { allowed:true,status:200,reason:"OK",userId };
  return { allowed:false,status:403,reason:"Configured owner ID required.",userId };
}

export interface DelegatedGuild {
  id: string;
  name: string;
  icon: string | null;
  owner: boolean;
  member_count: number | null;
  source: "user" | "role" | "cloudtix_owner";
}

/** Guild cards added through the new per-server access list. */
export async function fetchDelegatedGuilds(userId: string): Promise<DelegatedGuild[]> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.DASHBOARD_API_KEY || "";
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await backendFetch(`${API_BASE_URL}/guild-access/user/${userId}/guilds`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { guilds?: DelegatedGuild[] };
    return data.guilds || [];
  } catch {
    return [];
  }
}

/* ────────────────────────────────────────────────────────────────────────
   Dashboard team roles

   A person can be granted dashboard access without being a bot owner and
   without having Manage Server on the Discord side. Their roles are stored
   by the bot; we ask it what the user is allowed to do.
   ──────────────────────────────────────────────────────────────────────── */

export interface TeamAccess {
  user_id: string;
  is_owner: boolean;
  is_configured_owner?: boolean;
  owner_privileges?: Record<string, boolean>;
  /** Only owners may add or remove other owners and admins. */
  can_manage_owners: boolean;
  roles: Array<{ key: string; label: string; color: string; rank: number }>;
  permissions: string[];
  highest_rank: number;
  /** null means every guild */
  accessible_guilds: string[] | null;
}

const API_BASE_URL =
  backendApiBaseUrl();

const teamCache = new Map<string, { access: TeamAccess; expires: number }>();
const TEAM_CACHE_TTL_MS = 30_000;

/** Fetches the dashboard roles of a user from the bot. */
export async function fetchTeamAccess(
  userId: string,
  force = false,
): Promise<TeamAccess | null> {
  const now = Date.now();
  const cached = teamCache.get(userId);
  if (!force && cached && cached.expires > now) return cached.access;

  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.DASHBOARD_API_KEY || "";
    if (key) headers.Authorization = `Bearer ${key}`;

    const res = await backendFetch(`${API_BASE_URL}/team/me/${userId}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) return cached?.access ?? null;

    const access = (await res.json()) as TeamAccess;
    teamCache.set(userId, { access, expires: now + TEAM_CACHE_TTL_MS });
    return access;
  } catch {
    return cached?.access ?? null;
  }
}

/* ────────────────────────────────────────────────────────────────────────
   Dashboard bans

   A ban overrides everything: owner status is the only exception, and the
   bot refuses to ban an owner in the first place. Checked on sign-in, in the
   middleware and in the proxy, so neither a fresh login nor an existing
   session gets through.
   ──────────────────────────────────────────────────────────────────────── */

export interface BanState {
  banned: boolean;
  reason: string;
}

export async function fetchBanState(userId: string, checkedSession?: Session | null): Promise<BanState> {
  if (checkedSession?.user?.id === userId && !checkedSession.revoked && !checkedSession.securityUnavailable &&
      typeof checkedSession.securityVerifiedUntilMs === "number" && checkedSession.securityVerifiedUntilMs > Date.now()) {
    return { banned: false, reason: "" };
  }
  try { return await fetchDashboardBan(userId); }
  catch { throw new Error("Account security checks unavailable"); }
}

/** Records a sign-in with the bot and reports whether the user is banned. */
export async function recordLogin(
  userId: string,
  username: string,
  avatar: string,
  path = ""
): Promise<boolean> {
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.DASHBOARD_API_KEY || "";
    if (key) headers.Authorization = `Bearer ${key}`;

    const res = await backendFetch(`${API_BASE_URL}/access/logins`, {
      method: "POST",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        user_id: userId,
        username,
        avatar,
        new_session: true,
        path,
      }),
    });
    if (!res.ok) throw new Error("Account security checks unavailable");

    const data = (await res.json()) as { banned?: boolean };
    if (typeof data.banned !== "boolean") throw new Error("Invalid account security response");
    if (data.banned) {
      rememberDashboardDenial(userId);
    }
    return Boolean(data.banned);
  } catch {
    throw new Error("Account security checks unavailable");
  }
}

/** Server-side OAuth completion metadata only; no credentials or raw UA are stored. */
export async function recordAccountSignIn(userId: string, issuedAtMs: number, userAgent: string, entryPath: string): Promise<void> {
  const key = process.env.DASHBOARD_API_KEY || "";
  if (!key || !/^\d{15,20}$/.test(userId)) return;
  try {
    await backendFetch(`${API_BASE_URL}/bot/account/${userId}/session`, {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(2000),
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "User-Agent": userAgent.slice(0, 1000),
        "X-Account-Session-Issued-At": String(issuedAtMs), "X-Account-Entry-Path": entryPath },
      body: "{}",
    });
  } catch { /* Bookkeeping must not interrupt sign-in. */ }
}

/**
 * Temporary access granted by the actual Discord server owner for an open
 * support case. This check intentionally bypasses no consent state: pending,
 * declined and closed cases all return false in the trusted backend.
 */
export async function hasAcceptedSupportAccess(guildId: string, userId: string): Promise<boolean> {
  if (!/^\d{17,20}$/.test(String(guildId)) || !/^\d{15,20}$/.test(String(userId))) return false;
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = process.env.DASHBOARD_API_KEY || "";
    if (key) headers.Authorization = `Bearer ${key}`;
    const res = await backendFetch(`${API_BASE_URL}/support/access/${guildId}/${userId}`, {
      headers,
      cache: "no-store",
    });
    if (!res.ok) return false;
    return Boolean(((await res.json()) as { allowed?: boolean }).allowed);
  } catch {
    return false;
  }
}

/** True when the user holds `permission` (optionally scoped to a guild). */
export async function hasTeamPermission(
  userId: string,
  permission: string,
  guildId?: string
): Promise<boolean> {
  // Explicit per-server grants are full access inside that one server. An
  // accepted support case is equally explicit and ends as soon as the case is
  // closed.
  if (guildId && await hasDelegatedGuildAccess(guildId, userId)) return true;
  if (guildId && await hasAcceptedSupportAccess(guildId, userId)) return true;

  const access = await fetchTeamAccess(userId);
  if (!access) return false;
  if (access.is_owner) return true;
  // Tester dürfen global nur ihren eigenen Bereich öffnen. Auf Servern
  // bleiben Discord-Rechte und explizite Freigaben unabhängig davon gültig.
  if (!guildId && access.roles.some(role => role.key === "tester") &&
      !["dashboard.access", "tester.access"].includes(permission)) return false;
  if (!access.permissions.includes(permission)) return false;
  if (guildId && access.accessible_guilds !== null) {
    return access.accessible_guilds.includes(String(guildId));
  }
  return true;
}

/**
 * Verifies that the currently logged-in user may manage `guildId`.
 * Global admins (ADMIN_IDS) bypass the per-guild check.
 */
export async function verifyGuildAccess(guildId: string, checkedSession?: Session | null): Promise<GuildAccessResult> {
  const session = checkedSession === undefined ? await getServerSession(authOptions) : checkedSession;
  if (session?.securityUnavailable) return { allowed: false, status: 503, reason: "Security service unavailable." };

  if (!session?.user?.id) {
    return { allowed: false, status: 401, reason: "Not signed in." };
  }

  const userId = session.user.id;

  // Fixed deployment owners can open a guild from the private fleet view.
  // This is checked only on the server; no ID list or special-access hint is
  // shipped to the browser. Guild-owner-only settings still perform their own
  // stricter ownership checks in their dedicated routes.
  if (isConfiguredOwner(userId)) {
    return { allowed: true, status: 200, reason: "OK", userId };
  }

  // A dashboard ban beats every other rule, including Manage Server.
  const ban = await fetchBanState(userId, session);
  if (ban.banned) {
    return {
      allowed: false,
      status: 403,
      reason: ban.reason
        ? `You are banned from this dashboard: ${ban.reason}`
        : "You are banned from this dashboard.",
      userId,
    };
  }

  if (!/^\d{17,20}$/.test(guildId)) {
    return { allowed: false, status: 400, reason: "Invalid guild id.", userId };
  }

  // Native Discord administrators/owners already have access. Check that
  // first instead of waiting for unrelated delegation, support and team APIs.
  // The ban above still wins; this never grants global dashboard privileges.
  const accessToken = await getDiscordAccessToken(session);
  const guilds = accessToken ? await fetchUserGuilds(accessToken) : [];
  const guild = guilds.find((g) => String(g.id) === String(guildId));
  if (guild && hasManagePermission(guild)) {
    return { allowed: true, status: 200, reason: "OK", userId };
  }

  // A server owner can delegate access through a selected Discord role or to
  // one member directly. The bot verifies current guild membership and roles;
  // stale grants therefore do not open a server after somebody leaves.
  if (await hasDelegatedGuildAccess(guildId, userId)) {
    return { allowed: true, status: 200, reason: "Delegated dashboard access.", userId };
  }

  if (await hasAcceptedSupportAccess(guildId, userId)) {
    return { allowed: true, status: 200, reason: "Accepted support case.", userId };
  }

  if (!accessToken) {
    return { allowed: false, status: 401, reason: "Discord session expired. Please sign in again.", userId };
  }

  // A role explicitly scoped to this guild remains a valid grant. An
  // unrestricted global team role, including Owner/Co-Owner, does not silently
  // open customer servers; those users must use the consent-based support flow.
  const team = await fetchTeamAccess(userId);
  if (team && team.accessible_guilds !== null && team.accessible_guilds.includes(String(guildId))) {
    return { allowed: true, status: 200, reason: "Guild-scoped dashboard team role.", userId };
  }

  if (!guild) {
    return { allowed: false, status: 403, reason: "You are not a member of this server.", userId };
  }

  if (!hasManagePermission(guild)) {
    return {
      allowed: false,
      status: 403,
      reason: "You need the 'Manage Server' permission to configure this server.",
      userId,
    };
  }

  return { allowed: true, status: 200, reason: "OK", userId };
}

/** Verifies that the user may use the *global* admin endpoints. */
export async function verifyAdminAccess(): Promise<GuildAccessResult> {
  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) return { allowed: false, status: 503, reason: "Security service unavailable." };

  if (!session?.user?.id) {
    return { allowed: false, status: 401, reason: "Not signed in." };
  }

  const ban = await fetchBanState(session.user.id, session);
  if (ban.banned) {
    return {
      allowed: false,
      status: 403,
      reason: ban.reason
        ? `You are banned from this dashboard: ${ban.reason}`
        : "You are banned from this dashboard.",
      userId: session.user.id,
    };
  }

  if (!isGlobalAdmin(session.user.id)) {
    return { allowed: false, status: 403, reason: "Admin access required.", userId: session.user.id };
  }
  return { allowed: true, status: 200, reason: "OK", userId: session.user.id };
}
