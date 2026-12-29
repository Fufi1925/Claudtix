import { CONSENT_COOKIE, consentToken, consentedScopes } from "@/lib/oauth-consent";
import { websiteOrigin } from "@/lib/website";
import NextAuth from "next-auth";
import { after, NextRequest, NextResponse } from "next/server";
import { authOptions, createAuthOptions, displayAuthOptions } from "@/lib/auth";
import { authErrorPath, discordConsentDeclined } from "@/lib/auth-errors";
import { configuredOAuthScopes } from "@/lib/dashboard-oauth-policy";
import { loginDestination } from "@/lib/auth-navigation";

async function requestedDestination(request: NextRequest): Promise<string | null> {
  if (request.method === "POST") {
    try {
      const form = await request.clone().formData();
      const destination = form.get("callbackUrl");
      if (typeof destination === "string") return destination;
    } catch { /* Query/cookie fallback for requests without a form body. */ }
  }
  return request.nextUrl.searchParams.get("callbackUrl") ||
    request.cookies.get("__Secure-next-auth.callback-url")?.value ||
    request.cookies.get("next-auth.callback-url")?.value || null;
}

async function handler(request: NextRequest, context: { params: Promise<{ nextauth: string[] }> }) {
  const params = await context.params;
  if (request.method === "GET" && discordConsentDeclined(params.nextauth, request.nextUrl.searchParams)) {
    const origin = websiteOrigin(new URL(request.url).origin);
    const destination = await requestedDestination(request);
    const response = NextResponse.redirect(new URL(authErrorPath("signin", "ConsentDeclined", destination, origin)!, origin));
    // End this attempt without issuing a session or leaving a stale OAuth flow.
    for (const name of [CONSENT_COOKIE, "next-auth.state", "__Secure-next-auth.state", "next-auth.pkce.code_verifier", "__Secure-next-auth.pkce.code_verifier"]) {
      response.cookies.set(name, "", { path: name === CONSENT_COOKIE ? "/api/auth" : "/", maxAge: 0, httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:") });
    }
    return response;
  }
  if (["signin", "callback"].includes(params.nextauth[0])) {
    const destination = await requestedDestination(request);
    try {
      const signingIn = params.nextauth[0] === "signin";
      const optedIn = signingIn && (request.nextUrl.searchParams.get("scope") || "").split(/\s+/).includes("connections");
      // Policy is applied before Discord consent. The callback validates what
      // Discord actually granted; a second policy read must not lose that code.
      const scopes = signingIn
        ? await configuredOAuthScopes(optedIn).catch(() => null)
        : consentedScopes(request.cookies.get(CONSENT_COOKIE)?.value);
      if (scopes === null) return NextResponse.json({ code: "security_unavailable" }, {
        status: 503,
        headers: { "Retry-After": "2", "Cache-Control": "no-store" },
      });
      // Client-supplied authorization parameters must not override owner policy.
      request.nextUrl.searchParams.delete("scope");
      const origin = websiteOrigin(new URL(request.url).origin);
      const target = loginDestination(destination, "/dashboard/guilds", origin);
      const pathname = new URL(target, origin).pathname;
      const entryPath = ["/", "/dashboard"].includes(pathname) ? "/dashboard/guilds" : pathname;
      const response = await NextAuth(createAuthOptions(scopes, { entryPath, userAgent: request.headers.get("user-agent") || "" }))(request, { params });
      response.headers.append("Set-Cookie", `${CONSENT_COOKIE}=${signingIn ? consentToken(optedIn, scopes) : ""}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=${signingIn ? 600 : 0}${origin.startsWith("https:") ? "; Secure" : ""}`);
      return response;
    } catch {
      const origin = websiteOrigin(new URL(request.url).origin);
      return NextResponse.redirect(new URL(authErrorPath("signin", "OAuthSignin", destination, origin)!, origin));
    }
  }
  const display = request.method === "GET" && params.nextauth[0] === "session";
  return NextAuth(display ? displayAuthOptions : authOptions)(request, { params });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ nextauth: string[] }> },
) {
  const errorPath = authErrorPath(
    (await context.params).nextauth[0],
    request.nextUrl.searchParams.get("error"),
    await requestedDestination(request),
    websiteOrigin(new URL(request.url).origin),
  );
  if (errorPath) {
    return NextResponse.redirect(
      new URL(errorPath, websiteOrigin(new URL(request.url).origin)),
    );
  }
  // The login page asks for this token first. Read the sign-in settings in the
  // background so they are ready when the visitor presses the Discord button.
  if ((await context.params).nextauth[0] === "csrf") {
    try { after(() => configuredOAuthScopes().then(() => undefined, () => undefined)); }
    catch { /* No request scope in standalone tests. */ }
  }
  return handler(request, context);
}

export { handler as POST };
