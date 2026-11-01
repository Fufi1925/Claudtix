import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
/** Default is process liveness; an explicit probe exposes readiness booleans only. */
export const dynamic = "force-dynamic";
type Probe = {
  ready: boolean;
  authenticated: boolean;
  reachable: boolean;
  milliseconds: number;
};
let completed: { key: string; expires: number; value: Probe } | undefined;
let pending: { key: string; task: Promise<Probe> } | undefined;

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("backend") === "1") {
    const base = backendApiBaseUrl();
    const secret = process.env.DASHBOARD_API_KEY || "";
    const key = `${base}\n${secret}\n${process.env.BACKEND_TLS_CA_CERT || ""}`;
    if (!completed || completed.key !== key || completed.expires < Date.now()) {
      if (!pending || pending.key !== key) {
        const task = (async () => {
          const started = performance.now();
          const [health, preview] = await Promise.allSettled([
            backendFetch(`${new URL(base).origin}/health`, {
              signal: AbortSignal.timeout(3000),
            }),
            backendFetch(`${base}/bot/premium-preview`, {
              headers: { Authorization: `Bearer ${secret}` },
              signal: AbortSignal.timeout(3000),
            }),
          ]);
          let ready = false;
          if (health.status === "fulfilled") {
            try {
              const body = await health.value.json();
              ready = health.value.ok && body.bot_ready === true;
            } catch {
              /* Malformed health is not ready. */
            }
          }
          if (preview.status === "fulfilled")
            await preview.value.body?.cancel();
          return {
            ready,
            reachable: health.status === "fulfilled",
            authenticated: preview.status === "fulfilled" && preview.value.ok,
            milliseconds: Math.round(performance.now() - started),
          };
        })();
        pending = { key, task };
      }
      const running = pending;
      const value = await running.task;
      completed = { key, value, expires: Date.now() + 5000 };
      if (pending === running) pending = undefined;
    }
    const value = completed.value;
    return Response.json(
      {
        status: value.ready && value.authenticated ? "ok" : "unavailable",
        backend_ready: value.ready,
        backend_reachable: value.reachable,
        backend_authenticated: value.authenticated,
        backend_roundtrip_ms: value.milliseconds,
      },
      {
        status: value.ready && value.authenticated ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
  return Response.json(
    { status: "ok" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
