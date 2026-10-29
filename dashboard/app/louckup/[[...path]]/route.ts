import { boundedStream } from "@/lib/bounded-stream";
import { NextRequest } from "next/server";
import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";

export const dynamic = "force-dynamic";

/** Louckup retains its existing Python OAuth and session; stream it over TLS. */
async function proxy(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const parts = (await params).path || [];
  if (parts.some((part) => part === "." || part === ".." || /[\\/]/.test(part))) return new Response("Invalid path", { status: 400 });
  const origin = new URL(backendApiBaseUrl()).origin;
  const suffix = parts.map(encodeURIComponent).join("/");
  const url = new URL(`/louckup/${suffix}`, origin);
  if (suffix && request.nextUrl.pathname.endsWith("/")) url.pathname += "/";
  url.search = request.nextUrl.search;
  const headers = new Headers();
  for (const key of ["content-type", "accept", "cookie", "origin", "referer"]) {
    const value = request.headers.get(key); if (value) headers.set(key, value);
  }
  try {
    const response = await backendFetch(url, {
      method: request.method, headers, redirect: "manual", signal: request.signal,
      body: ["GET", "HEAD"].includes(request.method) || !request.body ? undefined : boundedStream(request.body, 1024 * 1024, 30_000),
      duplex: "half",
    } as RequestInit & { duplex: string });
    const outgoing = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" });
    for (const key of ["content-type", "content-disposition", "vary"]) {
      const value = response.headers.get(key); if (value) outgoing.set(key, value);
    }
    for (const cookie of response.headers.getSetCookie()) outgoing.append("set-cookie", cookie);
    const location = response.headers.get("location");
    if (location) {
      const redirect = new URL(location, url);
      outgoing.set("location", redirect.origin === origin ? `${redirect.pathname}${redirect.search}${redirect.hash}` : redirect.toString());
    }
    return new Response(request.method === "HEAD" ? null : response.body, { status: response.status, headers: outgoing });
  } catch (error) {
    console.error("[Louckup proxy] Backend unavailable:", error instanceof Error ? error.name : "Error");
    return Response.json({ detail: "Louckup backend is unavailable" }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
export { proxy as GET, proxy as HEAD, proxy as POST, proxy as PUT, proxy as PATCH, proxy as DELETE };
