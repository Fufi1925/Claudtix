import { signedActorHeader, serviceWriteAllowed } from "./internal-claims";
const credentialFailures = new Map<string, number>();
const authUnavailable = () => Response.json({ detail: "Die Verbindung zwischen Website und Bot ist gerade nicht korrekt authentifiziert. Bitte später erneut versuchen." },
  { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "2", "X-Cloudtix-Backend-Auth": "unavailable" } });
/** Server-selected backend only. Never build it from a request Host/header. */
export function backendApiBaseUrl(): string {
  const raw = process.env.API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8080}/api/v1`;
  let parsed: URL;
  try { parsed = new URL(raw); } catch { throw new Error("Invalid API_BASE_URL"); }
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error("Invalid API_BASE_URL");
  if (process.env.VERCEL === "1") {
    const url = parsed;
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        url.pathname.replace(/\/$/, "") !== "/api/v1" ||
        ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) || url.hostname.endsWith(".internal")) {
      throw new Error("API_BASE_URL must point to the public HTTPS backend /api/v1");
    }
  }
  return raw.replace(/\/$/, "");
}

/** Bounded, uncached requests; mutations are never replayed on failure. */
export async function backendFetch(input: string | URL, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input);
  if (url.origin !== new URL(backendApiBaseUrl()).origin) throw new Error("Unexpected backend origin");
  // These existing FastAPI collection GETs declare "/" (guilds.py,
  // commands.py, servers.py). Normalize BEFORE sending, so no credentialed
  // redirect or mutation replay is necessary in the split architecture.
  if (["GET", "HEAD"].includes((init.method || "GET").toUpperCase()) &&
      ["/api/v1/guilds", "/api/v1/commands", "/api/v1/servers"].includes(url.pathname)) {
    url.pathname += "/";
  }
  const redirect = init.redirect === "manual" && /^\/louckup(?:\/|$)/.test(url.pathname) ? "manual" : "error";
  const headers = new Headers(init.headers);
  const method = (init.method || "GET").toUpperCase();
  const credentialKey = `${url.origin}\n${headers.get("authorization") || ""}`;
  if ((credentialFailures.get(credentialKey) || 0) > Date.now()) return authUnavailable();
  if (!headers.has("X-Cloudtix-Actor") && serviceWriteAllowed(url.pathname, method)) {
    headers.set("X-Cloudtix-Actor", await signedActorHeader(url, method, "service", false,
      Object.fromEntries(headers.entries()), typeof init.body === "string" ? init.body : undefined, "oauth"));
  }
  const response = await fetch(url.toString(), { ...init, headers, cache: "no-store", redirect,
    signal: init.signal || AbortSignal.timeout(25_000) });
  if (response.status === 401 && response.headers?.get("x-cloudtix-auth-error") === "api-key") {
    // A mismatched service key is not a user's expired Discord session. Pause
    // repeated server-side reads briefly; never turn this into allowed access.
    credentialFailures.set(credentialKey, Date.now() + 2000);
    while (credentialFailures.size > 16) credentialFailures.delete(credentialFailures.keys().next().value!);
    await response.body?.cancel();
    return authUnavailable();
  }
  // Node fetch decodes gzip/br/deflate but retains their wire headers. Never
  // forward a compressed Content-Length for its now-decoded stream; RP's
  // private validator must see the representation it actually hashes.
  if (/^(gzip|br|deflate)$/i.test(response.headers?.get("content-encoding") || "")) {
    const headers = new Headers(response.headers);
    headers.delete("content-encoding"); headers.delete("content-length");
    if (response.ok && response.body && (init.method || "GET").toUpperCase() === "GET" &&
        /\/rp-assistant\/\d+\/?$/.test(url.pathname) &&
        headers.get("content-type")?.includes("application/json") && !headers.has("content-disposition")) {
      // Preserve existing bounded private RP ETags after transport decoding.
      // Unknown decompressed sizes never turn into unbounded buffering.
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = []; let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          const bytes = new Uint8Array(size); let offset = 0;
          for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
          headers.set("content-length", String(size));
          return new Response(bytes, { status: response.status, statusText: response.statusText, headers });
        }
        chunks.push(value); size += value.byteLength;
        if (size > 512 * 1024) {
          const stream = new ReadableStream<Uint8Array>({
            start(controller) { for (const chunk of chunks) controller.enqueue(chunk); },
            async pull(controller) {
              try { const next = await reader.read(); if (next.done) controller.close(); else controller.enqueue(next.value); }
              catch (error) { controller.error(error); }
            },
            cancel(reason) { return reader.cancel(reason); },
          });
          return new Response(stream, { status: response.status, statusText: response.statusText, headers });
        }
      }
    }
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  return response;
}
