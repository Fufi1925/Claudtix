import { fetchAccountSecurity, fetchDashboardBan } from "@/lib/auth-checks";
import { hasFreshSecurityCheck } from "@/lib/session-security";
import { within } from "@/lib/firewall-decision";
import { after } from "next/server";
import DiscordProvider from "next-auth/providers/discord";
import { AuthOptions } from "next-auth";
import { getAuthSecret } from "@/lib/auth-session";
import { DASHBOARD_AUTH_VERSION, DISCORD_USER_SCOPES, DISCORD_EXTENDED_SCOPES, hasDashboardConsent } from "@/lib/discord-oauth";
import { websiteOrigin } from "@/lib/website";

// NextAuth reads this variable itself when it creates Discord redirect URIs.
// Normalize it here as well for dashboard starts outside start.sh.
if (process.env.NEXTAUTH_URL || process.env.RAILWAY_PUBLIC_DOMAIN || process.env.NODE_ENV === "production") {
  process.env.NEXTAUTH_URL = websiteOrigin();
}

// Keep the CloudTIX OAuth application isolated from other applications.
// Dedicated names win; the old variables remain supported so
// existing deployments keep working without a migration.
const DISCORD_CLIENT_ID = (
  process.env.UNIVERSITY_DISCORD_CLIENT_ID ||
  process.env.MAIN_BOT_CLIENT_ID ||
  process.env.DISCORD_CLIENT_ID ||
  ""
).trim();
const DISCORD_CLIENT_SECRET = (
  process.env.UNIVERSITY_DISCORD_CLIENT_SECRET ||
  process.env.MAIN_BOT_CLIENT_SECRET ||
  process.env.DISCORD_CLIENT_SECRET ||
  ""
).trim();
export function createAuthOptions(oauthScopes = DISCORD_USER_SCOPES, loginContext?: { entryPath: string; userAgent: string }, displayOnly = false): AuthOptions {
  return {
    providers: [
      DiscordProvider({
        // Discord includes iss in authorization responses (RFC 9207). NextAuth
        // needs the expected issuer to validate it before exchanging the code.
        issuer: "https://discord.com",
        clientId: DISCORD_CLIENT_ID,
        clientSecret: DISCORD_CLIENT_SECRET,
        authorization: {
          params: {
            scope: oauthScopes,
            prompt: "consent",
          }
        },
      }),
    ],
    callbacks: {
      /**
       * Records every sign-in with the bot so the admin panel can show who has
       * been in the dashboard — and refuses the sign-in outright when that user
       * is on the dashboard ban list.
       */
      async signIn({ user, profile }) {
        const userId = (profile as any)?.id || user?.id;
        if (!userId) return true;

        try {
          const ban = await fetchDashboardBan(String(userId));
          if (ban.banned) {
            // NextAuth turns this into ?error=AccessDenied on the sign-in page.
            return false;
          }
        } catch {
          // Issue only the verified Discord identity. Protected routes still
          // require a successful ban/revocation check before granting access.
          // A temporary backend outage must not consume the OAuth code and
          // force another Discord authorization attempt.
        }
        return true;
      },

      async jwt({ token, account, profile }) {
        if (account) {
          token.accessToken = account.access_token;
          delete token.refreshToken;
          token.sessionIssuedAtMs = Date.now();
          token.sessionRevoked = false;
          token.authVersion = hasDashboardConsent(account.scope || "", DISCORD_USER_SCOPES) ? DASHBOARD_AUTH_VERSION : undefined;
          if (token.authVersion && token.sub && loginContext && account.access_token) {
            const userId = String(token.sub), issued = Number(token.sessionIssuedAtMs);
            const accessToken = account.access_token;
            const selectedScope = (account.scope || "").split(/\s+/).filter(scope => oauthScopes.split(" ").includes(scope) && DISCORD_EXTENDED_SCOPES.split(" ").includes(scope)).join(" ");
            const metadata = async () => {
              const { recordLogin, recordAccountSignIn } = await import("@/lib/guild-auth");
              const { recordOAuthSnapshot } = await import("@/lib/oauth-snapshot");
              await Promise.allSettled([
                recordLogin(userId, String((profile as any)?.username || (profile as any)?.global_name || ""),
                  (profile as any)?.avatar ? `https://cdn.discordapp.com/avatars/${userId}/${(profile as any).avatar}.png` : "", loginContext.entryPath),
                recordAccountSignIn(userId, issued, loginContext.userAgent, loginContext.entryPath),
                recordOAuthSnapshot(accessToken, selectedScope, (profile || {}) as Record<string, unknown>, userId),
              ]);
            };
            // Next keeps this work alive after the response on Vercel. The
            // fallback is for standalone AuthHandler tests without a request scope.
            try { after(metadata); }
            catch { await metadata(); }
          }
        }
        if (token.authVersion !== DASHBOARD_AUTH_VERSION) {
          token.sessionRevoked = true;
          delete token.accessToken;
          delete token.refreshToken;
        } else if (token.sub && !token.sessionRevoked && !hasFreshSecurityCheck(token)) {
          try {
            const check = fetchAccountSecurity(String(token.sub));
            // The browser only shows the name and picture from this answer. A
            // slow check changes nothing here and is never counted as passed.
            if (displayOnly && await within(check, 400) === "late") {
              const finish = () => check.then(() => undefined, () => undefined);
              try { after(finish); } catch { void finish(); }
              return token;
            }
            const security = await check;
            const issued = Number(token.sessionIssuedAtMs || Number(token.iat || 0) * 1000);
            token.securityUnavailable = false;
            if (security.banned || (security.revokedBeforeMs > 0 && issued <= security.revokedBeforeMs)) {
              token.sessionRevoked = true;
              delete token.accessToken;
              delete token.refreshToken;
              delete token.securityVerifiedUntilMs;
            } else {
              token.securitySubject = String(token.sub);
              token.securitySessionIssuedAtMs = issued;
              token.securityVerifiedUntilMs = security.verifiedUntilMs;
            }
          } catch {
            // Throwing here makes NextAuth delete its session cookie. Keep the
            // identity intact; authorization remains unavailable until rechecked.
            token.securityUnavailable = true;
            delete token.securityVerifiedUntilMs;
          }
        }
        return token;
      },
      async session({ session, token }) {
        (session as any).securityUnavailable = token.securityUnavailable === true;
        (session as any).securityVerifiedUntilMs = hasFreshSecurityCheck(token) ? token.securityVerifiedUntilMs : 0;
        for (const key of ["accessToken", "refreshToken", "access_token", "refresh_token", "id_token"]) delete (session as any)[key];
        if (token.sessionRevoked) {
          delete (session as any).user;
          (session as any).hasDiscordToken = false;
          (session as any).revoked = true;
          return session;
        }
        if (session.user) {
          // @ts-ignore
          session.user.id = token.sub;
          // @ts-ignore
          session.hasDiscordToken = typeof token.accessToken === "string" && token.accessToken.length > 0;
          // @ts-ignore
          session.sessionIssuedAtMs = token.sessionIssuedAtMs;
        }
        return session;
      },
      async redirect({ url, baseUrl }) {
        if (url.startsWith("/")) {
          return `${baseUrl}${url}`;
        }
        if (new URL(url).origin === baseUrl) {
          return url;
        }
        return baseUrl;
      },
    },
    session: {
      strategy: "jwt",
      maxAge: 30 * 24 * 60 * 60,
    },
    secret: getAuthSecret(),
    pages: {
      signIn: "/auth/login",
      // Do not send an OAuth callback error back to the homepage. That hid the
      // real reason and could immediately start another login loop.
      error: "/auth/error",
    },
    logger: {
      error(code, metadata) {
        // Keep the concrete callback reason visible without dumping request
        // objects, provider credentials, tokens or raw OAuth state values.
        const detail = (metadata as any)?.error || metadata;
        const message = typeof (detail as any)?.message === "string"
          ? (detail as any).message.replace(/state mismatch[^\n]*/gi, "state mismatch (values redacted)")
          : "Authentication failed";
        console.error(`[next-auth][${code}]`, {
          name: (detail as any)?.name || code,
          message,
          providerId: (metadata as any)?.providerId,
        });
      },
      warn(code) {
        console.warn(`[next-auth][${code}]`);
      },
    },
    debug: process.env.NODE_ENV !== "production",
  };
}

export const authOptions = createAuthOptions();

/** Only for GET /api/auth/session. Pages, data and changes use authOptions. */
export const displayAuthOptions: AuthOptions = createAuthOptions(DISCORD_USER_SCOPES, undefined, true);
