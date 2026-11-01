import "server-only";
import { getToken } from "next-auth/jwt";
import { headers, cookies } from "next/headers";
import { getAuthSecret } from "./auth-session";
import { DASHBOARD_AUTH_VERSION } from "./discord-oauth";

/** Read the encrypted HttpOnly JWT only on the server, bound to its session user. */
export async function getDiscordAccessToken(session: any, request?: Request): Promise<string | undefined> {
  if (!session?.user?.id || session.revoked || session.securityUnavailable || session.hasDiscordToken !== true) return undefined;
  const cookieHeader = request?.headers.get("cookie") || "";
  const parsedCookies = Object.fromEntries(cookieHeader.split(";").map(value => {
    const entry = value.trim(); const equals = entry.indexOf("=");
    return equals > 0 ? [entry.slice(0, equals), entry.slice(equals + 1)] : [];
  }).filter(pair => pair.length === 2));
  const incoming = request ? { headers: request.headers, cookies: (request as any).cookies || parsedCookies }
    : { headers: await headers(), cookies: await cookies() };
  const token = await getToken({ req: incoming as any, secret: getAuthSecret() });
  if (!token || token.sub !== session.user.id || token.sessionRevoked || token.authVersion !== DASHBOARD_AUTH_VERSION) return undefined;
  return typeof token.accessToken === "string" && token.accessToken ? token.accessToken : undefined;
}
