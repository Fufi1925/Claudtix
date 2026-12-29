import { loginCallbackUrl } from "./auth-navigation";
import { DISCORD_EXTENDED_SCOPES, DISCORD_USER_SCOPES } from "./discord-oauth";

type DiscordSignInResult =
  | { kind: "authorize"; url: string }
  | { kind: "unavailable" }
  | { kind: "failed" };

let prepared: Promise<Response> | null = null;
const requestToken = () => fetch("/api/auth/csrf", { cache: "no-store" });

/** Load the token when the login page opens instead of after the click. */
export function prepareDashboardDiscordSignIn(): void {
  if (prepared) return;
  prepared = requestToken();
  prepared.catch(() => { prepared = null; });
}

export async function startDashboardDiscordSignIn(
  destination: string,
  origin: string,
  extendedConsent: boolean,
): Promise<DiscordSignInResult> {
  const early = prepared;
  prepared = null;
  const ready = early && await early.catch(() => null);
  const csrf = ready?.ok ? ready : await requestToken();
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
    // These security failures happen before NextAuth processes the POST.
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
