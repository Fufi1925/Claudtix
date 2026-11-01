import { getDiscordAccessToken } from "@/lib/server-discord-token";
import { getServerSession } from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  cloudyContextBanState,
  cloudyServerContext,
} from "@/lib/cloudy-context-server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function answer(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store, private", Vary: "Cookie" },
  });
}

export async function GET(request: NextRequest) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return answer({ detail: "invalid_origin" }, 403);
  }
  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) return answer({ detail: "service_unavailable", code: "security_unavailable", available: false, guilds: [] }, 503);
  const userId = session?.user?.id;
  if (!userId || !/^\d{15,20}$/.test(userId) || session.revoked) {
    return answer(
      {
        guilds: [],
        current_user_id: null,
        available: false,
        detail: "not_signed_in",
      },
      401,
    );
  }
  const banned = await cloudyContextBanState(userId);
  if (banned === undefined || banned) {
    return answer(
      {
        guilds: [],
        current_user_id: userId,
        available: false,
        detail: banned ? "dashboard_access_denied" : "service_unavailable",
      },
      banned ? 403 : 503,
    );
  }
  try {
    return answer(await cloudyServerContext(userId, await getDiscordAccessToken(session, request)));
  } catch {
    return answer(
      {
        guilds: [],
        current_user_id: userId,
        available: false,
        detail: "service_unavailable",
      },
      503,
    );
  }
}
