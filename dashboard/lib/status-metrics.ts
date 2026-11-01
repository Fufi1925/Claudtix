import { backendApiBaseUrl, backendFetch } from "./backend-url";

// Only aggregate, public panel values. Never forward an upstream object as-is.
const fields = ["servers", "users", "shards", "actions", "discord_latency_ms",
  "cpu_threads", "memory_mb", "uptime_seconds", "accounts", "panel_actions", "captured_at"] as const;
let cached: { key: string; expires: number; value: Record<string, number | null> } | undefined;
let pending: { key: string; task: Promise<Record<string, number | null>> } | undefined;

export function publicMetrics(value: Record<string, unknown>) {
  return Object.fromEntries(fields.map(key => [key,
    typeof value[key] === "number" && Number.isFinite(value[key]) && value[key] >= 0 ? value[key] : null,
  ])) as Record<string, number | null>;
}

export async function statusMetrics() {
  const base = backendApiBaseUrl();
  const secret = process.env.DASHBOARD_API_KEY || "";
  const key = `${base}\n${secret}\n${process.env.BACKEND_TLS_CA_CERT || ""}`;
  if (cached?.key === key && cached.expires > Date.now()) return cached.value;
  if (!pending || pending.key !== key) {
    const task = (async () => {
      const read = async (path: string) => {
        const response = await backendFetch(`${base}/bot/${path}`, {
          headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(3000),
        });
        if (!response.ok) { await response.body?.cancel(); throw Error("Metrics unavailable"); }
        const value = await response.json();
        if (!value || typeof value !== "object" || Array.isArray(value)) throw Error("Invalid metrics");
        return value;
      };
      try { return publicMetrics(await read("status-report")); }
      catch {
        // Older main-bot releases already expose real counts and Discord latency.
        // A rolling update may lack process metrics; never replace these with zero.
        const [growth, status] = await Promise.allSettled([read("growth"), read("status")]);
        if (growth.status === "rejected" && status.status === "rejected") throw Error("Metrics unavailable");
        const snapshot = growth.status === "fulfilled" ? growth.value : {};
        const bot = status.status === "fulfilled" ? status.value : {};
        return publicMetrics({ ...snapshot.metrics,
          servers: snapshot.metrics?.servers ?? bot.guild_count,
          users: snapshot.metrics?.users ?? bot.user_count,
          shards: snapshot.metrics?.shards ?? bot.shards,
          discord_latency_ms: bot.latency, captured_at: snapshot.captured_at,
        });
      }
    })();
    pending = { key, task };
  }
  const running = pending;
  try {
    const value = await running.task;
    cached = { key, value, expires: Date.now() + 30_000 };
    return value;
  } finally { if (pending === running) pending = undefined; }
}
