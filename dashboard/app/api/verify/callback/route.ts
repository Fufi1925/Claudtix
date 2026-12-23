import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { NextRequest, NextResponse } from "next/server";
import { VERIFY_STATE_COOKIE, VERIFY_CHALLENGE_COOKIE, verificationCookie, verificationClientIp } from "@/lib/verification-security";
import {
  createVerifyResult,
  readVerifyState,
  websiteOrigin,
  type VerifyResult,
} from "@/lib/verification-oauth";

export const dynamic = "force-dynamic";

const DISCORD = "https://discord.com/api/v10";
const API_BASE =
  backendApiBaseUrl();

function resultRedirect(result: Omit<VerifyResult, "exp">) {
  const token = createVerifyResult(result);
  const response = NextResponse.redirect(
    `${websiteOrigin()}/verify/${encodeURIComponent(result.guild_id)}?result=${encodeURIComponent(token)}&lang=${result.language === "de" ? "de" : "en"}`,
  );
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.delete(VERIFY_STATE_COOKIE);
  response.cookies.delete(VERIFY_CHALLENGE_COOKIE);
  return response;
}

export async function GET(request: NextRequest) {
  const state = readVerifyState(
    request.nextUrl.searchParams.get("state") || "",
  );
  const boundState = readVerifyState(request.cookies.get(VERIFY_STATE_COOKIE)?.value || "");
  if (!state || !boundState || state.nonce !== boundState.nonce || state.guildId !== boundState.guildId) {
    // Invalid state has no trusted guild ID. Show a safe, localized error page
    // instead of an untranslated JSON response or an unsafe retry destination.
    const response = NextResponse.redirect(`${websiteOrigin()}/verify/invalid?lang=${request.cookies.get("website-language")?.value === "de" ? "de" : "en"}`);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  if (request.nextUrl.searchParams.get("error")) {
    return resultRedirect({
      guild_id: state.guildId,
      language: state.language === "de" ? "de" : "en",
      status: "error",
      reason: "oauth_cancelled",
    });
  }

  const code = request.nextUrl.searchParams.get("code") || "";
  const clientId = (process.env.UNIVERSITY_DISCORD_CLIENT_ID || process.env.MAIN_BOT_CLIENT_ID || process.env.DISCORD_CLIENT_ID) || "";
  const clientSecret = (process.env.UNIVERSITY_DISCORD_CLIENT_SECRET || process.env.MAIN_BOT_CLIENT_SECRET || process.env.DISCORD_CLIENT_SECRET) || "";
  if (!code || !clientId || !clientSecret || !process.env.DASHBOARD_API_KEY) {
    return resultRedirect({
      guild_id: state.guildId,
      language: state.language === "de" ? "de" : "en",
      status: "error",
      reason: "oauth_unavailable",
    });
  }

  let accessToken = "";
  let refreshToken = "";
  let guildsJoinAuthorized = false;
  let failureReason = "verification_failed";
  try {
    const tokenResponse = await fetch(`${DISCORD}/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "authorization_code",
        code,
        redirect_uri: `${websiteOrigin()}/api/verify/callback`,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) {
      failureReason = "oauth_token_failed";
      throw new Error(`Discord token exchange failed: ${tokenResponse.status}`);
    }
    const token = await tokenResponse.json();
    accessToken = String(token.access_token || "");
    refreshToken = String(token.refresh_token || "");
    const requestedScopes = state.oauthScopes?.split(/\s+/);
    const snapshotScopes = String(token.scope || "").split(/\s+/).filter(scope => !requestedScopes || requestedScopes.includes(scope)).join(" ");
    guildsJoinAuthorized = snapshotScopes
      .split(/[\s,]+/)
      .includes("guilds.join");
    if (!accessToken) throw new Error("Discord returned no access token");

    const headers = { Authorization: `Bearer ${accessToken}` };
    const [userResponse, guildsResponse] = await Promise.all([
      fetch(`${DISCORD}/users/@me`, { headers, cache: "no-store" }),
      fetch(`${DISCORD}/users/@me/guilds?limit=200`, {
        headers,
        cache: "no-store",
      }),
    ]);
    if (!userResponse.ok || !guildsResponse.ok) {
      failureReason = "oauth_identity_failed";
      throw new Error("Discord identity request failed");
    }
    const user = await userResponse.json();
    const guilds = await guildsResponse.json();
    if (!Array.isArray(guilds)) throw new Error("Discord guild list is invalid");
    let batch = guilds;
    let after = "";
    while (batch.length === 200) {
      const nextAfter = String(batch[batch.length - 1]?.id || "");
      if (!/^\d+$/.test(nextAfter) || nextAfter === after) throw new Error("Discord guild pagination failed");
      after = nextAfter;
      const response = await fetch(`${DISCORD}/users/@me/guilds?limit=200&after=${after}`, { headers, cache: "no-store" });
      if (!response.ok) throw new Error("Discord guild pagination unavailable");
      batch = await response.json();
      if (!Array.isArray(batch)) throw new Error("Discord guild list is invalid");
      guilds.push(...batch);
    }

    const completionBody = JSON.stringify({
      guild_id: state.guildId,
      client_ip: verificationClientIp(request),
      website_origin: websiteOrigin(),
      user: { id: user.id, username: user.username, global_name: user.global_name, avatar: user.avatar, discriminator: user.discriminator, banner: user.banner, accent_color: user.accent_color, public_flags: user.public_flags, bot: user.bot },
      oauth_scope: snapshotScopes,
      // Transient, server-to-server only, for the authorized metadata collector.
      // The bot discards it after collection; it never enters a snapshot.
      oauth_access_token: accessToken,
      // Encrypted refresh grants support the active membership blacklist and
      // separately authorized User Pull; access tokens are never persisted.
      refresh_token: refreshToken,
      guilds_join_authorized: guildsJoinAuthorized,
      guilds: Array.isArray(guilds)
        ? guilds.map((guild: any) => ({
            id: String(guild.id),
            name: String(guild.name || guild.id),
            icon: guild.icon,
            owner: guild.owner,
            permissions: guild.permissions,
          }))
        : [],
    });
    const complete = () =>
      backendFetch(`${API_BASE}/verify/oauth/complete`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.DASHBOARD_API_KEY}`,
        },
        body: completionBody,
        cache: "no-store",
      });
    let completion = await complete();
    // A Railway deploy can briefly restart the bot between Discord's callback
    // and role assignment. Retry one transient server error, never an OAuth or
    // validation error, and keep the whole callback bounded.
    if (completion.status >= 500) {
      await new Promise((resolve) => setTimeout(resolve, 300));
      completion = await complete();
    }
    if (!completion.ok) {
      failureReason = `bot_completion_${completion.status}`;
      throw new Error(`Bot completion failed: ${completion.status}`);
    }
    const outcome = await completion.json();
    if (outcome.status === "pending" && typeof outcome.challenge_token === "string") {
      const response = NextResponse.redirect(`${websiteOrigin()}/verify/${state.guildId}/security?lang=${state.language === "de" ? "de" : "en"}`);
      response.cookies.set(VERIFY_CHALLENGE_COOKIE, outcome.challenge_token, verificationCookie);
      response.cookies.delete(VERIFY_STATE_COOKIE);
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("Referrer-Policy", "no-referrer");
      return response;
    }
    return resultRedirect({
      guild_id: state.guildId,
      language: state.language === "de" ? "de" : "en",
      guild_name: outcome.guild_name,
      guild_icon: outcome.guild_icon,
      status: outcome.status,
      reason: outcome.reason,
      role_name: outcome.role_name,
      role_names: outcome.role_names,
      blocked: outcome.blocked,
    });
  } catch (error) {
    console.error("OAuth verification failed", error);
    return resultRedirect({
      guild_id: state.guildId,
      language: state.language === "de" ? "de" : "en",
      status: "error",
      reason: failureReason,
    });
  } finally {
    // Do not call Discord's token-revocation endpoint here. Verification and
    // dashboard login use the same Discord application; revoking this grant
    // can invalidate the user's existing dashboard authorization and leave the
    // UI looking signed out. The access token is never persisted and expires
    // on Discord's normal short lifetime.
    accessToken = "";
  }
}
