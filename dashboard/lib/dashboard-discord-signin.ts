import { loginCallbackUrl } from "./auth-navigation";
import { DISCORD_EXTENDED_SCOPES, DISCORD_USER_SCOPES } from "./discord-oauth";

type DiscordSignInResult =
  | { kind: "authorize"; url: string }
  | { kind: "unavailable" }
  | { kind: "failed" };

export async function startDashboardDiscordSignIn(
  destination: string,
  origin: string,
  extendedConsent: boolean,
): Promise<DiscordSignInResult> {
  const csrf = await fetch("/api/auth/csrf", { cache: "no-store" });
  if (csrf.status === 503) return { kind: "unavailable" };
  if (!csrf.ok) return { kind: "failed" };
  const { csrfToken } = await csrf.json();
  if (typeof csrfToken !== "string" || !csrfToken) return { kind: "failed" };

  const params = new URLSearchParams({
    scope: extendedConsent ? DISCORD_EXTENDED_SCOPES : DISCORD_USER_SCOPES,
  });
  const endpoint = `/api/auth/signin/discord?${params}`;
  const options = {
    method: "POST",
    redirect: "manual" as const,
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      csrfToken,
      callbackUrl: loginCallbackUrl(destination, origin),
      json: "true",
    }),
  };
  let response = await fetch(endpoint, options);
  if (response.status === 503 && response.headers.get("Retry-After") === "2") {
    const failure = await response.clone().json().catch(() => null);
    // This middleware response confirms that NextAuth did not process the POST.
    if (failure?.code === "security_unavailable") {
      await new Promise(resolve => setTimeout(resolve, 2_000));
      response = await fetch(endpoint, options);
    }
  }

  if (response.status === 503) return { kind: "unavailable" };
  if (!response.ok) return { kind: "failed" };
  const { url } = await response.json();
  if (typeof url !== "string" || !URL.canParse(url)) return { kind: "failed" };
  const authorization = new URL(url);
  if (authorization.origin !== "https://discord.com" ||
      authorization.username || authorization.password ||
      !["/oauth2/authorize", "/api/oauth2/authorize"].includes(authorization.pathname)) {
    return { kind: "failed" };
  }
  return { kind: "authorize", url: authorization.href };
}
