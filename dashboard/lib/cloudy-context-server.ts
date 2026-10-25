import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
/** Private, server-only choices for Cloudy's server navigation.
 *
 * `can_open` describes an existing workspace grant; it is never an authority
 * to write a setting. The destination's layout and BFF still authorize every
 * visit/request. A fleet-view permission alone does not grant workspace access.
 */
import "server-only";
import {
  fetchDelegatedGuilds,
  fetchTeamAccess,
  fetchUserGuilds,
  hasManagePermission,
  isConfiguredOwner,
  isGlobalAdmin,
} from "@/lib/guild-auth";

export type CloudyContextGuild = {
  id: string;
  name: string;
  can_open: boolean;
};

export type CloudyServerContext = {
  guilds: CloudyContextGuild[];
  current_user_id: string;
  available: boolean;
};

type BotGuild = { id: string; name: string };
type ContextEntry = {
  expires: number;
  accessToken: string | undefined;
  value: CloudyServerContext;
};

const contexts = new Map<string, ContextEntry>();
const inFlight = new Map<
  string,
  { accessToken: string | undefined; value: Promise<CloudyServerContext> }
>();
const CONTEXT_TTL_MS = 15_000;
const SOURCE_TIMEOUT_MS = 7_000;
const SNOWFLAKE = /^\d{17,20}$/;
const USER_ID = /^\d{15,20}$/;

/** Bound existing shared/cache-backed helpers without starting extra calls. */
export async function boundedCloudySource<T>(
  source: Promise<T>,
  timeout = SOURCE_TIMEOUT_MS,
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      source.catch(() => undefined),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), timeout);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Read one bounded internal source. The deployment API key stays server-only. */
async function privateBotJson(path: string): Promise<unknown> {
  const key = process.env.DASHBOARD_API_KEY || "";
  if (!key) return undefined;
  const base =
    backendApiBaseUrl();
  try {
    const response = await backendFetch(`${base.replace(/\/$/, "")}${path}`, {
      headers: { Authorization: `Bearer ${key}` },
      cache: "no-store",
      signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS),
    });
    if (!response.ok) return undefined;
    return await response.json();
  } catch {
    return undefined;
  }
}

function guildChoices(data: unknown): BotGuild[] | undefined {
  if (!Array.isArray(data)) return undefined;
  return data.flatMap((value: unknown) => {
    if (!value || typeof value !== "object") return [];
    const guild = value as Record<string, unknown>;
    const id = String(guild.id || "");
    if (!SNOWFLAKE.test(id) || typeof guild.name !== "string") return [];
    return [{ id, name: guild.name.slice(0, 100) }];
  });
}

/** The trusted fleet never goes to the browser before permission filtering. */
async function botGuilds(): Promise<BotGuild[] | undefined> {
  return guildChoices(await privateBotJson("/guilds/"));
}

async function acceptedSupportGuilds(
  userId: string,
): Promise<BotGuild[] | undefined> {
  const data = await privateBotJson(`/support/access/user/${userId}/guilds`);
  if (!data || typeof data !== "object") return undefined;
  return guildChoices((data as Record<string, unknown>).guilds);
}

/** This private metadata route must distinguish a transport error from unbanned. */
export async function cloudyContextBanState(
  userId: string,
): Promise<boolean | undefined> {
  if (!USER_ID.test(userId)) return undefined;
  const data = await privateBotJson(`/access/check/${userId}`);
  if (!data || typeof data !== "object") return undefined;
  const state = data as Record<string, unknown>;
  if (state.user_id !== userId) return undefined;
  const banned = state.banned;
  return typeof banned === "boolean" ? banned : undefined;
}

async function loadContext(
  userId: string,
  accessToken: string | undefined,
): Promise<CloudyServerContext> {
  const [discord, delegated, team, fleet, support] = await Promise.all([
    accessToken
      ? boundedCloudySource(fetchUserGuilds(accessToken))
      : Promise.resolve(undefined),
    boundedCloudySource(fetchDelegatedGuilds(userId)),
    boundedCloudySource(fetchTeamAccess(userId)),
    botGuilds(),
    acceptedSupportGuilds(userId),
  ]);

  const visible = new Map<string, CloudyContextGuild>();
  const connected = new Set((fleet || []).map((guild) => guild.id));
  const add = (id: string, name: string, canOpen: boolean) => {
    if (!SNOWFLAKE.test(id) || !name.trim()) return;
    const previous = visible.get(id);
    visible.set(id, {
      id,
      name: name.slice(0, 100),
      can_open: Boolean(previous?.can_open || canOpen),
    });
  };

  for (const guild of discord || []) {
    if (hasManagePermission(guild)) {
      add(String(guild.id), guild.name, connected.has(String(guild.id)));
    }
  }

  // This existing helper verifies current membership and role/user grants in
  // one fleet snapshot. Do not replace it with a request per server.
  for (const guild of delegated || []) {
    add(String(guild.id), guild.name, true);
  }

  // One own-user SQL-backed source, without retrieving any support case text
  // or making a request per server. Closed/declined/pending cases are excluded.
  // When a current fleet snapshot exists, skip servers the bot has left.
  const currentNames = new Map(
    (fleet || []).map((guild) => [guild.id, guild.name]),
  );
  for (const guild of support || []) {
    if (fleet && !connected.has(guild.id)) continue;
    add(guild.id, currentNames.get(guild.id) || guild.name, true);
  }

  const configuredOwner = isConfiguredOwner(userId);
  const globalAdmin = isGlobalAdmin(userId);
  const scoped = new Set(team?.accessible_guilds || []);
  const testerOnly = Boolean(
    team?.roles.length && team.roles.every((role) => role.key === "tester"),
  );
  const fleetAllowed =
    configuredOwner ||
    globalAdmin ||
    Boolean(
      !testerOnly &&
        (team?.is_owner || team?.permissions.includes("guild.view")),
    );

  for (const guild of fleet || []) {
    const scopedGrant = Boolean(accessToken && scoped.has(guild.id));
    // An unrestricted team role can view the fleet, but can_open stays false
    // unless there is a separate grant. Only deployment owners have the
    // existing server-side workspace bypass in verifyGuildAccess.
    const mayViewFleetGuild =
      fleetAllowed &&
      (configuredOwner ||
        globalAdmin ||
        team?.accessible_guilds === null ||
        scoped.has(guild.id));
    if (scopedGrant || mayViewFleetGuild || visible.has(guild.id)) {
      add(guild.id, guild.name, configuredOwner || scopedGrant);
    }
  }

  return {
    guilds: Array.from(visible.values()).sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    ),
    current_user_id: userId,
    available: Boolean(
      discord || delegated?.length || team || fleet || support,
    ),
  };
}

export async function cloudyServerContext(
  userId: string,
  accessToken: string | undefined,
): Promise<CloudyServerContext> {
  if (!USER_ID.test(userId)) {
    return { guilds: [], current_user_id: userId, available: false };
  }
  const now = Date.now();
  for (const [id, entry] of contexts) {
    if (entry.expires <= now) contexts.delete(id);
  }
  const cached = contexts.get(userId);
  if (cached && cached.accessToken === accessToken && cached.expires > now) {
    return cached.value;
  }
  const running = inFlight.get(userId);
  if (running && running.accessToken === accessToken) return running.value;

  const value = loadContext(userId, accessToken);
  const request = { accessToken, value };
  inFlight.set(userId, request);
  try {
    const result = await value;
    if (inFlight.get(userId) === request) {
      contexts.set(userId, {
        accessToken,
        value: result,
        expires: Date.now() + (result.available ? CONTEXT_TTL_MS : 2_000),
      });
    }
    return result;
  } finally {
    if (inFlight.get(userId) === request) inFlight.delete(userId);
  }
}
