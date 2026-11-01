import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";

/** Middleware applies the same firewall and account gates as the dashboard.
 * This read carries no private data and never starts another OAuth attempt.
 */
export async function GET() {
  const session = await getServerSession(authOptions);
  const headers = { "Cache-Control": "no-store", "Retry-After": "2" };
  if (session?.securityUnavailable) return Response.json({ code: "security_unavailable" }, { status: 503, headers });
  if (!session?.user?.id || session.revoked || !session.hasDiscordToken) return new Response(null, { status: 401, headers });
  return new Response(null, { status: 204, headers });
}
