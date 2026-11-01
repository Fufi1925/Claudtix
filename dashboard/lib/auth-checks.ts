import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";

/** Per runtime only: share pending security reads, retain the existing 15s window.
 * Failed/invalid responses are never cached as an allowed account. */
const completed = new Map<string, { value: unknown; expires: number }>();
const pending = new Map<string, Promise<unknown>>();
const TTL_MS = 15_000;
const MAX_ENTRIES = 1024;

function cacheKeyFor(path: string): string {
  return `${backendApiBaseUrl()}\n${process.env.DASHBOARD_API_KEY || ""}\n${path}`;
}

async function read<T>(path: string, parse: (value: unknown) => T, acceptStale?: (value: T) => boolean): Promise<T> {
  const base = backendApiBaseUrl();
  const key = process.env.DASHBOARD_API_KEY || "";
  // Keep credentials and backend changes isolated; this key is never logged.
  const cacheKey = cacheKeyFor(path);
  const now = Date.now();
  const cached = completed.get(cacheKey);
  if (cached && cached.expires > now) return cached.value as T;
  const running = pending.get(cacheKey);
  if (running) return running as Promise<T>;
  if (pending.size >= MAX_ENTRIES) throw new Error("Too many pending security checks");

  const task = (async () => {
    const headers: Record<string, string> = {};
    if (key) headers.Authorization = `Bearer ${key}`;
    const response = await backendFetch(`${base}${path}`, {
      headers, cache: "no-store", signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) throw new Error("Security check unavailable");
    const value = parse(await response.json());
    const latest = completed.get(cacheKey);
    if (latest && latest !== cached && latest.expires > Date.now()) return latest.value as T;
    // Count from the start, so a slow reply never extends revocation latency.
    if (now + TTL_MS > Date.now()) {
      while (completed.size >= MAX_ENTRIES) completed.delete(completed.keys().next().value!);
      completed.set(cacheKey, { value, expires: now + TTL_MS });
    }
    return value;
  })().catch(error => {
    // A known denial remains a denial during an outage. Never renew its TTL.
    if (cached && acceptStale?.(cached.value as T)) return cached.value as T;
    throw error;
  });
  pending.set(cacheKey, task);
  try { return await task; }
  finally { if (pending.get(cacheKey) === task) pending.delete(cacheKey); }
}

export function fetchSessionRevokedBefore(userId: string): Promise<number> {
  return read(`/bot/account/${encodeURIComponent(userId)}/session-valid?issued_at_ms=0`, value => {
    const before = (value as { revoked_before_ms?: unknown })?.revoked_before_ms;
    if (typeof before !== "number" || !Number.isSafeInteger(before) || before < 0) {
      throw new Error("Invalid session check response");
    }
    return before;
  });
}

export interface DashboardBan { banned: boolean; reason: string }
export function fetchDashboardBan(userId: string): Promise<DashboardBan> {
  return read(`/access/check/${encodeURIComponent(userId)}`, value => {
    const data = value as { banned?: unknown; reason?: unknown } | null;
    if (!data || typeof data.banned !== "boolean") throw new Error("Invalid ban response");
    return { banned: data.banned, reason: typeof data.reason === "string" ? data.reason : "" };
  }, previous => previous.banned);
}

/** The deadline belongs to the original backend reads, never to a later JWT.
 * Carrying that deadline across runtimes avoids extending the revocation window.
 */
export async function fetchAccountSecurity(userId: string) {
  const [revokedBeforeMs, ban] = await Promise.all([
    fetchSessionRevokedBefore(userId), fetchDashboardBan(userId),
  ]);
  const expires = (path: string) => completed.get(cacheKeyFor(path))?.expires || 0;
  return { revokedBeforeMs, ...ban, verifiedUntilMs: Math.min(
    expires(`/bot/account/${encodeURIComponent(userId)}/session-valid?issued_at_ms=0`),
    expires(`/access/check/${encodeURIComponent(userId)}`),
  ) };
}

/** A refused sign-in immediately overrides an older allowed read in this runtime. */
export function rememberDashboardDenial(userId: string): void {
  const cacheKey = cacheKeyFor(`/access/check/${encodeURIComponent(userId)}`);
  while (completed.size >= MAX_ENTRIES) completed.delete(completed.keys().next().value!);
  completed.set(cacheKey, { value: { banned: true, reason: "" }, expires: Date.now() + TTL_MS });
}
