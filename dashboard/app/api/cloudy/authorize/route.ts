import { getServerSession } from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";
import { cloudyContextBanState } from "@/lib/cloudy-context-server";
import { CLOUDY_READONLY_GUILD, cloudyDestinationScope, cloudyWritePlan, type CloudyWrite } from "@/lib/cloudy-policy";
import { signCloudyTicket } from "@/lib/cloudy-ticket";
import { fetchTeamAccess, isGlobalAdmin, verifyGuildAccess } from "@/lib/guild-auth";
import { websiteOrigin } from "@/lib/website";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BODY = 32 * 1024;
type Code = "invalid" | "origin" | "signed_out" | "unavailable" | "banned" | "guild" | "admin" | "readonly";

function answer(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, private", Vary: "Cookie" } });
}
const refuse = (code: Code, status: number) => answer({ allowed: false, code }, status);

/**
 * The check before Cloudy opens an area or changes something. Identity and
 * permissions come from the signed session only, never from the request.
 */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && origin !== new URL(websiteOrigin(request.nextUrl.origin)).origin))
    return refuse("origin", 403);
  const raw = await request.text();
  if (raw.length > MAX_BODY) return refuse("invalid", 413);
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error();
  } catch {
    return refuse("invalid", 400);
  }

  const path = typeof input.path === "string" ? input.path : null;
  const scope = path === null ? null : cloudyDestinationScope(path);
  const plan = input.writes === undefined ? null : cloudyWritePlan(input.writes, input.review === true);
  if ((path !== null && !scope) || (input.writes !== undefined && !plan) || (path === null && !plan))
    return refuse("invalid", 400);
  if (scope === "public" && !plan) return answer({ allowed: true, confirm: false });

  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) return refuse("unavailable", 503);
  const userId = session?.user?.id;
  if (!userId || session.revoked) return refuse("signed_out", 401);
  const banned = await cloudyContextBanState(userId);
  if (banned === undefined) return refuse("unavailable", 503);
  if (banned) return refuse("banned", 403);

  if (scope === "admin" && !isGlobalAdmin(userId)) {
    const team = await fetchTeamAccess(userId);
    if (!team?.is_owner && !team?.roles?.length) return refuse("admin", 403);
  }
  const wanted = scope === "guild" ? path!.match(/^\/dashboard\/guild\/(\d+)/)![1] : null;
  if (plan && wanted && wanted !== plan.guildId) return refuse("invalid", 400);
  const guildId = plan?.guildId ?? wanted;
  if (guildId) {
    const access = await verifyGuildAccess(guildId, session);
    if (!access.allowed) return refuse(access.status === 401 ? "signed_out" : access.status >= 500 ? "unavailable" : "guild", access.status);
  }
  if (!plan) return answer({ allowed: true, confirm: false });
  if (plan.guildId === CLOUDY_READONLY_GUILD) return refuse("readonly", 403);

  // Without an explicit yes, a sensitive plan gets an answer but no release.
  const confirmed = input.confirmed === true;
  if (plan.confirm && !confirmed) return answer({ allowed: true, confirm: true });
  if (input.release !== true) return answer({ allowed: true, confirm: plan.confirm });
  return answer({ allowed: true, confirm: plan.confirm, ticket: signCloudyTicket(userId, plan.guildId, input.writes as CloudyWrite[], confirmed) });
}
