/** Normalize before both signing and sending; never rely on a credentialed redirect. */
export function canonicalBackendUrl(input: string | URL, method = "GET"): URL {
  const url = new URL(input);
  if (["GET", "HEAD"].includes(method.toUpperCase()) &&
      ["/api/v1/guilds", "/api/v1/commands", "/api/v1/servers"].includes(url.pathname)) {
    url.pathname += "/";
  }
  return url;
}
