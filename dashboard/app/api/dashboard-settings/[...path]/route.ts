import { signedActorHeader } from "@/lib/internal-claims";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { isOwnerId } from "@/lib/guild-auth";
import { isLouckupOrigin as isDashboardOrigin } from "@/lib/owner-louckup";

export const dynamic = "force-dynamic";
const answer = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, private" } });

async function handler(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) return answer({ detail: "service_unavailable", code: "security_unavailable" }, 503);
  if (!session?.user?.id) return answer({ detail: "not_signed_in" }, 401);
  if (!isOwnerId(session.user.id)) return answer({ detail: "owner_required" }, 403);
  const path = (await context.params).path;
  const allowed = path.length === 1 && (path[0] === "settings" ? ["GET", "PATCH"].includes(request.method) :
    ["revoke-all", "revoke-user"].includes(path[0]) && request.method === "POST");
  if (!allowed) return answer({ detail: "not_found" }, 404);
  if (request.headers.get("sec-fetch-site") === "cross-site" || (request.method !== "GET" && !isDashboardOrigin(request.headers.get("origin"), request.nextUrl.origin))) {
    return answer({ detail: "invalid_origin" }, 403);
  }
  const key = process.env.DASHBOARD_API_KEY;
  if (!key) return answer({ detail: "not_configured" }, 503);
  let body: string | undefined;
  if (request.method !== "GET") {
    if (path[0] === "revoke-all") body = "{}";
    else {
      const raw = await request.text();
      if (raw.length > 1024) return answer({ detail: "invalid_request" }, 400);
      try {
        const data = JSON.parse(raw);
        body = JSON.stringify(path[0] === "settings" ? { scopes: data.scopes } : { user_id: data.user_id });
      } catch { return answer({ detail: "invalid_request" }, 400); }
    }
  }
  try {
    const base = backendApiBaseUrl();
    const target = new URL(`${base}/dashboard-settings/${path[0]}`);
    const headers: Record<string, string> = { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Dashboard-Settings-Actor": session.user.id };
    headers["X-Cloudtix-Actor"] = await signedActorHeader(target, request.method, session.user.id, true, headers, body);
    const response = await backendFetch(target, {
      method: request.method, headers,
      body, cache: "no-store", signal: AbortSignal.timeout(10_000),
    });
    const data = await response.json();
    return answer(response.ok ? data : { detail: typeof data.detail === "string" ? data.detail : "request_failed" }, response.status);
  } catch { return answer({ detail: "service_unavailable" }, 502); }
}

export { handler as GET, handler as PATCH, handler as POST };
