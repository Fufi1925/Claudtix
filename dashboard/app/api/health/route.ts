import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
/** Default is process liveness; an explicit probe exposes readiness booleans only. */
export const dynamic = "force-dynamic";

let completed: { key: string; expires: number; value: { ready: boolean; authenticated: boolean; milliseconds: number } } | undefined;
let pending: { key: string; task: Promise<{ ready: boolean; authenticated: boolean; milliseconds: number }> } | undefined;

export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("backend") === "1") {
    const base = backendApiBaseUrl();
    const secret = process.env.DASHBOARD_API_KEY || "";
    const key = `${base}\n${secret}\n${process.env.BACKEND_TLS_CA_CERT || ""}`;
    if (!completed || completed.key !== key || completed.expires < Date.now()) {
      if (!pending || pending.key !== key) {
        const task = (async () => {
          const started = performance.now();
          try {
            const [health, preview] = await Promise.all([
              backendFetch(`${new URL(base).origin}/health`, { signal: AbortSignal.timeout(3000) }),
              backendFetch(`${base}/bot/premium-preview`, { headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(3000) }),
            ]);
            const body = health.ok ? await health.json() : {};
            await preview.body?.cancel();
            return { ready: health.ok && body.bot_ready === true, authenticated: preview.ok, milliseconds: Math.round(performance.now() - started) };
          } catch {
            return { ready: false, authenticated: false, milliseconds: Math.round(performance.now() - started) };
          }
        })();
        pending = { key, task };
      }
      const running = pending;
      const value = await running.task;
      completed = { key, value, expires: Date.now() + 5000 };
      if (pending === running) pending = undefined;
    }
    const value = completed.value;
    return Response.json({ status: value.ready && value.authenticated ? "ok" : "unavailable", backend_ready: value.ready,
      backend_authenticated: value.authenticated, backend_roundtrip_ms: value.milliseconds },
      { status: value.ready && value.authenticated ? 200 : 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
}
