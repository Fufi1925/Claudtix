import { NextRequest, NextResponse } from "next/server";
import { GET as backendHealth } from "../health/route";

/** Prefer the independent monitor. A clearly labelled direct check has no history. */
const STATUS_BOT_URL = (process.env.STATUS_BOT_URL || "")
  .trim()
  .replace(/\/$/, "");
// TLS handshakes to an independent host need room on a cold function start.
// The browser also leaves time for the bounded direct backend probe.
const TIMEOUT_MS = 3000;
let lastMonitorWarning = 0;
let retryMonitorAt = 0;
export const dynamic = "force-dynamic";
export const revalidate = 0;
const response = (value: unknown) =>
  NextResponse.json(value, { headers: { "Cache-Control": "no-store" } });

async function direct(request: NextRequest, history: boolean, hours: number) {
  if (history)
    return response({
      ok: true,
      source: "direct",
      data: {
        hours,
        slots: [],
        components: {},
        uptime: { known: false },
        errors: { known: false },
        source: "direct",
      },
    });
  try {
    const probe = await backendHealth(
      new Request(new URL("/api/health?backend=1", request.url)),
    );
    const value = await probe.json();
    const ready =
      value.backend_ready === true && value.backend_authenticated === true;
    const checked_at = Math.floor(Date.now() / 1000);
    const latency_ms =
      typeof value.backend_roundtrip_ms === "number"
        ? value.backend_roundtrip_ms
        : null;
    const reachable = value.backend_reachable === true;
    const components = {
      website: { state: "operational", checked_at, latency_ms: null },
      server: {
        state: reachable ? "operational" : "down",
        checked_at,
        latency_ms,
      },
      api: {
        state:
          value.backend_authenticated === true
            ? "operational"
            : reachable
              ? "degraded"
              : "down",
        checked_at,
        latency_ms,
      },
      bot: {
        state:
          value.backend_ready === true
            ? "operational"
            : reachable
              ? "degraded"
              : "unknown",
        checked_at,
        latency_ms: null,
      },
    };
    return response({
      ok: true,
      source: "direct",
      data: {
        source: "direct",
        state: ready ? "online" : "unknown",
        since: 0,
        maintenance: false,
        maintenance_note: "",
        brand: "CloudTIX",
        components,
        uptime: { known: false },
        main: {
          reachable,
          bot_ready: value.backend_ready === true,
          dashboard: "online",
          latency_ms:
            typeof value.backend_roundtrip_ms === "number"
              ? value.backend_roundtrip_ms
              : null,
          status_code: probe.status,
          error: ready ? null : "Status nicht bestätigt",
          checked_at: Math.floor(Date.now() / 1000),
        },
      },
    });
  } catch {
    return response({ ok: false, reason: "unavailable" });
  }
}
export async function GET(request: NextRequest) {
  const history = request.nextUrl.searchParams.get("was") === "history";
  const requested = Number(request.nextUrl.searchParams.get("stunden") || 24);
  const hours = [24, 168, 720, 2160].includes(requested) ? requested : 24;
  if (!STATUS_BOT_URL || Date.now() < retryMonitorAt)
    return direct(request, history, hours);
  const url = history
    ? `${STATUS_BOT_URL}/history.json?hours=${hours}`
    : `${STATUS_BOT_URL}/status.json`;
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const monitor = process.env.STATUS_BOT_TLS_CA_CERT
      ? await (
          await import("@/lib/status-monitor-tls")
        ).statusMonitorFetch(url, signal)
      : await fetch(url, { cache: "no-store", signal, redirect: "error" });
    if (monitor.ok) {
      const data = await monitor.json();
      if (
        data &&
        typeof data === "object" &&
        (history
          ? Array.isArray(data.slots)
          : typeof data.state === "string" &&
            typeof data.main?.bot_ready === "boolean")
      )
        return response({
          ok: true,
          source: "monitor",
          data: {
            ...data,
            source: "monitor",
            ...(!history && !data.components
              ? {
                  components: {
                    server: {
                      state: data.main.reachable ? "operational" : "down",
                      checked_at: data.main.checked_at,
                      latency_ms: data.main.latency_ms,
                    },
                    bot: {
                      state: !data.main.reachable
                        ? "unknown"
                        : data.main.bot_ready
                          ? "operational"
                          : "degraded",
                      checked_at: data.main.checked_at,
                    },
                    website: {
                      state: "operational",
                      checked_at: Math.floor(Date.now() / 1000),
                    },
                  },
                }
              : {}),
          },
        });
    }
  } catch (error) {
    // Server logs must distinguish a missing CA from a timeout. Do not log
    // URLs, certificates or arbitrary upstream error messages.
    const failure = error as { name?: string; cause?: { code?: string } } | null;
    const code = failure?.cause?.code || failure?.name || "unknown";
    // A protocol mismatch affects both history and current status. Keep
    // probing the backend directly, then retry HTTPS on the next request.
    if (code === "ERR_SSL_WRONG_VERSION_NUMBER")
      retryMonitorAt = Date.now() + 60_000;
    if (Date.now() - lastMonitorWarning > 60_000) {
      lastMonitorWarning = Date.now();
      console.warn("[status-monitor] unavailable", /^[A-Za-z0-9_]{1,64}$/.test(code) ? code : "transport");
    }
  }
  return direct(request, history, hours);
}
