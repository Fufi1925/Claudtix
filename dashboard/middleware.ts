import { trustedIngress } from "@/lib/trusted-ingress";
import { signedActorHeader } from "@/lib/internal-claims";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { fetchSessionRevokedBefore, fetchDashboardBan, fetchAccountSecurity } from "@/lib/auth-checks";
import { websiteOrigin } from "@/lib/website";
import { lookupDecision, rememberedDecision, within, type FirewallDecision } from "@/lib/firewall-decision";
import { previewByPath, previewBySlug } from "@/lib/link-previews";
import { loginDestination, loginUrl } from "@/lib/auth-navigation";
/**
 * Route protection.
 *
 * Everything under /dashboard requires a valid NextAuth session. Without this
 * middleware each page had to remember to call getServerSession() itself —
 * and 22 of 23 guild pages did not, which left them publicly reachable.
 *
 * On top of that it enforces the dashboard ban list. A ban has to bite even
 * when the person already holds a valid session cookie, so it is checked here
 * on every navigation as well as in the BFF proxy.
 *
 * Per-guild permission checks happen in the BFF proxy (app/api/bot/[...path])
 * and in the guild layout; this file only enforces "is signed in and not
 * banned".
 */

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { withAuth } from "next-auth/middleware";
import { getToken } from "next-auth/jwt";
import { getAuthSecret } from "@/lib/auth-session";
import { authErrorPath } from "@/lib/auth-errors";
import { DASHBOARD_AUTH_VERSION } from "@/lib/discord-oauth";
import { hasFreshSecurityCheck, hasRecentSecurityCheck } from "@/lib/session-security";

import {
  BYPASS_COOKIE,
  BYPASS_PATH,
  readBypassToken,
  maintenanceOn,
  maintenanceVerificationPath,
} from "@/lib/maintenance";

/**
 * Maintenance mode, checked before anything else.
 *
 * Order matters: the auth check below redirects anonymous visitors to
 * the sign-in page, so running it first would send people to Discord to
 * log in during an outage instead of telling them the site is down.
 *
 * Returns a response when the request should be intercepted, or null to
 * carry on as normal.
 */
export function maintenanceGate(request: NextRequest): NextResponse | null {
  if (!maintenanceOn()) return null;

  const { pathname } = request.nextUrl;
  if (maintenanceVerificationPath(pathname, request.method)) return null;

  // The bypass page has to stay reachable, or there is no way back in.
  if (pathname === BYPASS_PATH) {
    return null;
  }
  // The notice itself must render rather than being rewritten to itself.
  if (pathname === "/wartung") return null;

  // Already unlocked in this browser.
  if (readBypassToken(request.cookies.get(BYPASS_COOKIE)?.value)) {
    return null;
  }

  // Next's own assets, or the notice cannot render at all.
  if (pathname.startsWith("/_next/static/") || pathname === "/_next/image" || ["/favicon.ico", "/favicon-16.png", "/favicon-32.png", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"].includes(pathname)) {
    return null;
  }

  // API callers get JSON; a rewritten HTML page would be parsed as a
  // failed request and produce a confusing error in the client.
  if (pathname.startsWith("/api/")) {
    return NextResponse.json(
      {
        detail:
          "Website und Dashboard sind gerade in Wartung. Der Discord-Bot " +
          "wird unabhängig davon betrieben.",
        maintenance: true,
      },
      { status: 503, headers: { "Cache-Control": "private, no-store", "Retry-After": "3600", "X-CloudTIX-Maintenance": "1" } },
    );
  }

  // Rewrite, not redirect: the address bar keeps the path the visitor
  // asked for, so a refresh lands them where they wanted once the
  // maintenance is over.
  //
  // 200 and not 503 on purpose. start.sh waits for `curl /` to succeed
  // before starting the bot, and a 503 there aborts the container --
  // which would take down the very bot this page says is still running.
  return NextResponse.rewrite(new URL("/wartung", request.url), { headers: { "Cache-Control": "private, no-store", "Vary": "Cookie", "X-Robots-Tag": "noindex, nofollow", "X-CloudTIX-Maintenance": "1" } });
}

const API_BASE_URL = backendApiBaseUrl();

function securityPending(request: NextRequest, anonymousPage = false) {
  const headers = { "Retry-After": "2", "Cache-Control": "no-store" };
  if (request.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({
    detail: "Die Verbindung wird wiederhergestellt. Bitte gleich erneut versuchen.", code: "security_unavailable",
  }, { status: 503, headers });
  const origin = websiteOrigin(new URL(request.url).origin);
  if (anonymousPage) {
    const destination = request.nextUrl.pathname + request.nextUrl.search;
    return NextResponse.redirect(new URL(loginUrl(destination, origin), origin), { status: 307, headers });
  }
  const target = new URL("/auth/check", origin);
  target.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
  // A real navigation keeps usePathname consistent on server and client.
  // Rewriting a dashboard URL to a public page produces hydration mismatches.
  return NextResponse.redirect(target, { status: 307, headers });
}

async function isSessionValid(userId: string, issuedAtMs: number): Promise<boolean> {
  if (!issuedAtMs) return false;
  try {
    const before = await fetchSessionRevokedBefore(userId);
    return !before || issuedAtMs > before;
  } catch {
    throw new Error("Security service unavailable");
  }
}

async function isBanned(userId: string): Promise<{ banned: boolean; reason: string }> {
  try { return await fetchDashboardBan(userId); }
  catch { throw new Error("Security service unavailable"); }
}

/** The signed-in checks, unchanged. Only runs on the protected paths. */
const authGate = withAuth(
  async function middleware(request: NextRequest & { nextauth: { token: any } }) {
    const userId = request.nextauth?.token?.sub;
    if (!userId) return NextResponse.next();

    if (request.nextauth.token.authVersion !== DASHBOARD_AUTH_VERSION || request.nextauth.token.sessionRevoked) {
      if (request.nextUrl.pathname.startsWith("/api/")) {
        return NextResponse.json({ detail: "Session revoked." }, { status: 401 });
      }
      const url = new URL("/", websiteOrigin(new URL(request.url).origin));
      url.searchParams.set("error", "SessionRevoked");
      return NextResponse.redirect(url);
    }

    if (hasFreshSecurityCheck(request.nextauth.token)) return NextResponse.next();
    const issuedAtMs = Number(request.nextauth?.token?.sessionIssuedAtMs || 0);
    let checked: [boolean, { banned: boolean; reason: string }];
    const reads = Promise.all([isSessionValid(String(userId), issuedAtMs), isBanned(String(userId))]);
    const page = !request.nextUrl.pathname.startsWith("/api/");
    try {
      // Pages may open while a slow check is still running: their data and every
      // change keep the strict check. A finished check always decides.
      if (page && request.method === "GET" && (opensWithOwnCheck(request) || hasRecentSecurityCheck(request.nextauth.token))) {
        let failed = false;
        const quick = await within(reads.catch(() => { failed = true; return null; }));
        if (quick === "late") return NextResponse.next();
        if (failed || !quick) return securityPending(request);
        checked = quick;
      } else checked = await reads;
    } catch { return securityPending(request); }
    const [valid, { banned, reason }] = checked;
    if (!valid) {
      if (request.nextUrl.pathname.startsWith("/api/")) {
        return NextResponse.json({ detail: "Session revoked." }, { status: 401 });
      }
      const url = new URL("/", request.url);
      url.searchParams.set("error", "SessionRevoked");
      return NextResponse.redirect(url);
    }
    if (!banned) return NextResponse.next();

    // API calls get a clean 403, page loads get sent to the landing page with
    // an explanation instead of a blank screen.
    if (request.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.json(
        { detail: reason || "You are banned from this dashboard." },
        { status: 403 }
      );
    }

    const url = new URL("/", request.url);
    url.searchParams.set("error", "AccessDenied");
    if (reason) url.searchParams.set("reason", reason.slice(0, 200));
    return NextResponse.redirect(url);
  },
  {
    secret: getAuthSecret(),
    pages: {
      signIn: "/auth/login",
      error: "/auth/error",
    },
  }
);

/**
 * Ohne Anmeldung erreichbar, obwohl sie unter /api/bot liegen.
 *
 * Die Startseite ist oeffentlich und zeigt Zahlen zum Bot -- wie
 * viele Server, wie viele Module, wie viele Befehle. Bisher lief der
 * Aufruf gegen die Anmeldepflicht: fuer jeden Nichtangemeldeten kam
 * eine Weiterleitung zurueck, und auf der Seite stand ein Strich.
 * Gemerkt hat das niemand, weil ein Strich auch der Zustand ist,
 * wenn der Bot offline ist.
 *
 * Diese eine Route verraet nichts, was nicht ohnehin auf jeder
 * Bot-Liste steht.
 */
const OEFFENTLICH = [
  "/api/bot/bot/numbers",
  "/api/bot/bot/growth",
  // Vom Owner ausdrücklich ausgewählte Serverkarten; keine Rollen, Owner-IDs
  // oder Konfigurationen werden über diese öffentliche Route ausgegeben.
  "/api/bot/bot/featured-servers",
  // Die Weltkarte steht auf der öffentlichen Startseite. GET liefert nur
  // aggregierte Länderzahlen, POST zählt denselben IP-Fingerabdruck höchstens
  // einmal in zehn Minuten. Eine Discord-Anmeldung ist dafür nicht nötig.
  "/api/bot/bot/visitor-map",
  // Die Cookie-Bestaetigung. Der Hinweis erscheint auf der
  // oeffentlichen Startseite, lange bevor sich jemand anmeldet --
  // stuende diese Route hinter der Anmeldepflicht, bekaeme jeder
  // Nichtangemeldete eine Weiterleitung zurueck und das Fenster
  // liesse sich nicht wegklicken.
  //
  // Der Proxy laesst hier trotzdem nur POST ohne Anmeldung durch; die
  // Nachweisliste verlangt weiterhin ein Recht.
  "/api/bot/cookies/consent",
  // Der Aushang „wir suchen Leute": welche Rollen offen sind und wie
  // viele Fragen dazugehoeren. Er steht auf der oeffentlichen
  // Team-Seite, also muss er ohne Anmeldung lesbar sein.
  //
  // Vorher lief er gegen die Anmeldepflicht. Nachgemessen mit curl
  // ohne Sitzungs-Cookie:
  //
  //     /api/bot/webapply/roles -> HTTP 307
  //     location: /?callbackUrl=%2Fapi%2Fbot%2Fwebapply%2Froles
  //
  // Gemerkt hat das niemand, weil eine fehlgeschlagene Abfrage und
  // eine leere Liste gleich aussehen: die Seite haette dauerhaft
  // „gerade nichts frei" gezeigt.
  //
  // Der Proxy laesst hier nur GET durch; das Abgeben einer Bewerbung
  // braucht weiterhin eine Sitzung.
  "/api/bot/webapply/roles",
];

/** Paths that still need a session once maintenance is off. */
function needsAuth(pathname: string, method = "GET"): boolean {
  if (pathname === "/api/session-ready") return true;
  // The public command directory must also load for anonymous readers/crawlers.
  if (
    method === "GET" &&
    ["/api/bot/commands", "/api/bot/commands/"].includes(pathname)
  ) return false;
  if (OEFFENTLICH.some((p) => pathname === p)) return false;
  if (
    method === "GET" && pathname.startsWith("/api/bot/ideas") &&
    !pathname.startsWith("/api/bot/ideas/me") &&
    !pathname.startsWith("/api/bot/ideas/rewards")
  ) return false;
  return pathname.startsWith("/dashboard") || pathname.startsWith("/api/bot") ||
    pathname.startsWith("/api/owner-louckup") || pathname.startsWith("/api/dashboard-settings") ||
    pathname === "/account" || pathname.startsWith("/account/") ||
    pathname === "/konto" || pathname.startsWith("/konto/") ||
    pathname === "/ideas/me" || pathname === "/ideas/new" ||
    pathname === "/team/apply" || pathname.startsWith("/Tickets/Transkript/");
}

/** Documents that hold no private data until their own strict check passed. */
function opensWithOwnCheck(request: NextRequest): boolean {
  if (request.method !== "GET") return false;
  const path = request.nextUrl.pathname;
  if (["/dashboard", "/dashboard/guilds", "/konto"].includes(path)) return true;
  // The guild layout verifies account and server rights before any content.
  // Partial navigations skip layouts, so they need a recent confirmation.
  return path.startsWith("/dashboard/guild/") && !request.headers.has("rsc") && !request.headers.has("next-router-state-tree");
}

/** Signing in grants nothing: the callback and every page check the account. */
function startsSignIn(request: NextRequest): boolean {
  return request.method === "POST" && request.nextUrl.pathname === "/api/auth/signin/discord";
}

async function firewallGate(request: NextRequest, event?: { waitUntil?: (work: Promise<unknown>) => void }): Promise<NextResponse | null> {
  const path = request.nextUrl.pathname;
  if (path.startsWith("/_next/") || path === "/favicon.ico" || path === "/firewall-blocked") return null;
  const key = process.env.DASHBOARD_API_KEY || "";
  const guarded = needsAuth(path, request.method);
  const protectedPage = request.method === "GET" && !path.startsWith("/api/") && guarded;
  const critical = guarded || path.startsWith("/api/owner-louckup") || !["GET", "HEAD"].includes(request.method);
  let anonymousPage = false;
  const unavailable = () => critical ? securityPending(request, anonymousPage) : null;
  if (!key) return unavailable();
  const { ip, country } = trustedIngress(request.headers);
  try {
    // Vercel runs middleware separately from the app's instrumentation worker.
    // This Node runtime must establish its own origin-scoped private CA trust.
    if (process.env.BACKEND_TLS_CA_CERT) {
      const { configureBackendTls } = await import("@/lib/backend-tls");
      configureBackendTls();
    }
    const token = await getToken({ req: request, secret: getAuthSecret() });
    anonymousPage = protectedPage && !token?.sub;
    // Start the independent reads together. authGate still checks the encrypted
    // session, revocation cutoff and ban after an explicit firewall allow.
    // auth-checks shares pending reads and never caches failed checks.
    if (guarded && token?.sub && token.authVersion === DASHBOARD_AUTH_VERSION &&
        !token.sessionRevoked && !hasFreshSecurityCheck(token)) {
      const security = fetchAccountSecurity(token.sub).catch(() => undefined);
      event?.waitUntil?.(security);
    }
    const actorId = String(token?.sub || "");
    const userAgent = request.headers.get("user-agent") || "";
    const decisionKey = JSON.stringify([API_BASE_URL, key, ip, country, actorId, request.method, path, userAgent]);
    const answer = (decision: FirewallDecision) => {
      if (!decision) return unavailable();
      if (decision.allowed) return null;
      if (path.startsWith("/api/")) return NextResponse.json({ detail: decision.reason || "Firewall block", firewall: true }, { status: 403 });
      const blocked = new URL("/firewall-blocked", request.url);
      blocked.searchParams.set("reason", (decision.reason || "Anfrage blockiert").slice(0, 180));
      return NextResponse.rewrite(blocked);
    };
    const remembered = rememberedDecision(decisionKey);
    if (remembered) return answer(remembered);
    // Public pages, the redirect to the login and the start of a sign-in give
    // no access. A slow answer applies to the next request instead.
    const patient = critical && !anonymousPage && !startsSignIn(request) &&
      !(protectedPage && (opensWithOwnCheck(request) || hasRecentSecurityCheck(token)));

    const lookup = lookupDecision(decisionKey, async () => {
      const ownerIds=(process.env.OWNER_IDS || "").split(",").map(v=>v.trim());
      const url = new URL(`${API_BASE_URL}/firewall/check`);
      const headers: Record<string,string> = { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "X-Firewall-Client-IP": ip };
      const body = JSON.stringify({ ip, method: request.method, path, user_agent: userAgent, country, actor_id: actorId, actor_is_owner: ownerIds.includes(actorId) });
      headers["X-Cloudtix-Actor"] = await signedActorHeader(url, "POST", "service", false, headers, body, "oauth");
      const response = await backendFetch(url.toString(), {
        method: "POST", cache: "no-store", signal: AbortSignal.timeout(critical && request.method !== "GET" && !startsSignIn(request) ? 1500 : 5000),
        headers, body,
      });
      if (!response.ok) return { decision: null, reusable: false };
      const value = await response.json() as { allowed?: boolean; reason?: string; reusable?: boolean };
      if (typeof value.allowed !== "boolean") return { decision: null, reusable: false };
      return { decision: { allowed: value.allowed, reason: value.reason || "" }, reusable: value.reusable === true };
    });
    event?.waitUntil?.(lookup);
    if (patient) return answer(await lookup);
    const decision = await within(lookup);
    return decision === "late" || (!decision && startsSignIn(request)) ? null : answer(decision);
  } catch { return unavailable(); }
}

export default async function middleware(request: NextRequest, event: any) {
  // Essential read-only monitoring stays independent of interactive access.
  if (["GET", "HEAD"].includes(request.method) && (request.nextUrl.pathname === "/api/health" || (maintenanceOn() && ["/api/status", "/api/status/metrics"].includes(request.nextUrl.pathname)))) return NextResponse.next();
  // Discord status lookups authenticate a one-use proof in their own handler.
  if (maintenanceOn() && request.method === "POST" && request.nextUrl.pathname === "/api/status/lookup") return NextResponse.next();
  // This gate applies before Discord identity or owner exceptions are evaluated.
  const halted = maintenanceGate(request);
  if (halted) return halted;
  // The password action must remain usable even while the bot API is offline.
  if (request.nextUrl.pathname === BYPASS_PATH) return NextResponse.next({ headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
  if (maintenanceOn() && request.nextUrl.pathname === "/wartung") return NextResponse.next({ headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow", "X-CloudTIX-Maintenance": "1" } });
  const firewallResponse = await firewallGate(request, event);
  if (firewallResponse) return firewallResponse;

  const pathname = request.nextUrl.pathname.replace(/\/$/, "") || "/";
  const mirrorSlug = /^\/link-preview\/([a-z-]+)$/.exec(pathname)?.[1];
  const previewPage = previewByPath(pathname) || (mirrorSlug ? previewBySlug(mirrorSlug) : undefined);
  const pageHeaders = new Headers(request.headers);
  pageHeaders.delete("x-cloudtix-public-page");
  pageHeaders.delete("x-cloudtix-public-language");
  if (previewPage) pageHeaders.set("x-cloudtix-public-page", previewPage.slug);
  if (previewPage && !previewPage.protected) {
    const requestedLanguage = request.nextUrl.searchParams.get("lang");
    // The query wins over preferences; crawlers and visitors see the same translation.
    const language = requestedLanguage === "de" || requestedLanguage === "en"
      ? requestedLanguage
      : request.cookies.get("website-language")?.value === "de" ? "de" : "en";
    pageHeaders.set("x-cloudtix-public-language", language);
  }

  // Crawlers get generic public copy; authenticated pages are never rendered.
  // Spoofing the UA does not grant access to dashboard or account data.
  const crawler = /(?:Discordbot|facebookexternalhit|Twitterbot|Slackbot|LinkedInBot|TelegramBot)/i.test(
    request.headers.get("user-agent") || "",
  );
  if (previewPage && !mirrorSlug && request.method === "GET" && crawler) {
    return NextResponse.rewrite(
      new URL(`/link-preview/${previewPage.slug}`, request.url),
      { request: { headers: pageHeaders } },
    );
  }

  // Older OAuth redirects land on /?error=OAuthCallback. Show the actual
  // failure and a fresh sign-in action rather than the anonymous homepage.
  const error = request.nextUrl.searchParams.get("error");
  const callbackTarget = request.nextUrl.searchParams.get("callbackUrl") ||
    request.cookies.get("__Secure-next-auth.callback-url")?.value ||
    request.cookies.get("next-auth.callback-url")?.value;
  if (
    error && (
      request.nextUrl.pathname === "/auth/login" ||
      (request.nextUrl.pathname === "/" &&
        ["OAuthSignin", "OAuthCallback", "OAuthAccountNotLinked", "Callback"].includes(error))
    )
  ) {
    return NextResponse.redirect(
      new URL(authErrorPath("signin", error, request.nextUrl.searchParams.get("next") || callbackTarget, websiteOrigin(new URL(request.url).origin))!, websiteOrigin(new URL(request.url).origin)),
    );
  }

  // NextAuth's direct error redirects retain the callback in an HttpOnly
  // cookie. Carry its safe destination to the retry action on the error page.
  if (request.nextUrl.pathname === "/auth/error" && !request.nextUrl.searchParams.has("next") && callbackTarget) {
    const origin = websiteOrigin(new URL(request.url).origin);
    const retry = new URL(request.nextUrl.pathname + request.nextUrl.search, origin);
    retry.searchParams.set("next", loginDestination(callbackTarget, "/dashboard", origin));
    return NextResponse.redirect(retry);
  }

  // Older links can still contain the homepage callback query. Resume the
  // same automatic login flow instead of leaving the visitor on that page.
  const legacyTarget = request.nextUrl.searchParams.get("callbackUrl");
  if (request.nextUrl.pathname === "/" && legacyTarget && !error) {
    const origin = websiteOrigin(new URL(request.url).origin);
    return NextResponse.redirect(new URL(loginUrl(legacyTarget, origin), origin));
  }

  if (needsAuth(request.nextUrl.pathname, request.method)) {
    const token = await getToken({ req: request, secret: getAuthSecret() });
    if (!token?.sub) {
      if (request.nextUrl.pathname.startsWith("/api/")) {
        return NextResponse.json({ detail: "Sign-in required." }, { status: 401 });
      }
      const origin = websiteOrigin(new URL(request.url).origin);
      const destination = request.nextUrl.pathname + request.nextUrl.search;
      return NextResponse.redirect(new URL(loginUrl(destination, origin), origin));
    }
    const response = await (authGate as any)(request, event);
    if (response.headers.get("x-middleware-next") === "1") {
      return NextResponse.next({
        request: { headers: pageHeaders },
        headers: response.headers,
      });
    }
    return response;
  }
  // Pass the trusted public route to the root layout, which owns <head>.
  // This keeps Discord's inline payload out of the React body/stream.
  return NextResponse.next({ request: { headers: pageHeaders } });
}

export const config = {
  runtime: "nodejs",
  matcher: [
    // Everything, so maintenance mode covers every path -- that is the
    // point of it. The auth check inside applies to the protected pages
    // and API routes listed in needsAuth().
    //
    // Excluded: Next's own build output and the favicon. Rewriting
    // those would leave the notice itself without styling.
    "/((?!_next/static|_next/image|favicon.ico).*)",
  ],
};
