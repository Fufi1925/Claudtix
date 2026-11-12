import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { NextRequest, NextResponse } from "next/server";
import { createVerifyState, websiteOrigin } from "@/lib/verification-oauth";
import { configuredOAuthScopes } from "@/lib/dashboard-oauth-policy";
import { VERIFY_STATE_COOKIE, verificationCookie } from "@/lib/verification-security";

export const dynamic = "force-dynamic";

const API_BASE =
  backendApiBaseUrl();

export async function GET(request: NextRequest) {
  const language = request.nextUrl.searchParams.get("lang") || request.cookies.get("website-language")?.value;
  const selectedLanguage = language === "de" ? "de" : "en";
  const guildId = request.nextUrl.searchParams.get("guild") || "";
  if (!/^\d{17,20}$/.test(guildId)) {
    return NextResponse.json(
      { detail: selectedLanguage === "de" ? "Ungültige Server-ID." : "Invalid server ID." },
      { status: 400 },
    );
  }
  const origin = websiteOrigin();
  // Set the state cookie only after reaching the configured OAuth origin.
  // An alias cookie cannot be read when Discord returns to the canonical host.
  if (request.nextUrl.origin !== origin) {
    const canonical = new URL("/api/verify/start", origin);
    canonical.searchParams.set("guild", guildId);
    canonical.searchParams.set("lang", selectedLanguage);
    const response = NextResponse.redirect(canonical);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  const clientId = (process.env.UNIVERSITY_DISCORD_CLIENT_ID || process.env.MAIN_BOT_CLIENT_ID || process.env.DISCORD_CLIENT_ID);
  if (!clientId) {
    return NextResponse.json(
      { detail: selectedLanguage === "de" ? "Discord OAuth ist nicht konfiguriert." : "Discord OAuth is not configured." },
      { status: 503 },
    );
  }

  const authorize = new URL("https://discord.com/oauth2/authorize");
  authorize.searchParams.set("client_id", clientId);
  authorize.searchParams.set(
    "redirect_uri",
    `${websiteOrigin()}/api/verify/callback`,
  );
  authorize.searchParams.set("response_type", "code");
  // guilds.join is optional and only appears after the owner confirmed User
  // Pull on the target server. Existing verifications are never upgraded.
  let scopes: string;
  try { scopes = await configuredOAuthScopes(); }
  catch {
    return NextResponse.json({ detail: selectedLanguage === "de" ? "Die OAuth-Einstellungen sind momentan nicht erreichbar. Bitte versuche es gleich erneut." : "OAuth settings are currently unavailable. Please try again shortly." }, { status: 503 });
  }
  try {
    const settingsResponse = await backendFetch(`${API_BASE}/verify/${guildId}`, {
      headers: {
        Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}`,
      },
      cache: "no-store",
    });
    if (settingsResponse.ok) {
      const settings = await settingsResponse.json();
      // Pull and its powerful guilds.join scope are available only while
      // the source server has active Premium. The bot returns the effective
      // enabled state, but checking both fields keeps this boundary explicit.
      if (settings.pull_premium && settings.user_pull_enabled) {
        scopes += " guilds.join";
      }
    }
  } catch {
    // Keep ordinary verification available if the optional lookup fails.
  }
  authorize.searchParams.set("scope", scopes);
  const state = createVerifyState(guildId, selectedLanguage, scopes);
  authorize.searchParams.set("state", state);
  authorize.searchParams.set("prompt", "consent");
  const response = NextResponse.redirect(authorize);
  response.cookies.set(VERIFY_STATE_COOKIE, state, verificationCookie);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
