import { createHash } from "node:crypto";

/** No response cache on the server. Call ONLY after auth and a fresh upstream. */
export async function validatePrivateJson(request: Request, upstream: Response, actor: string, target: string) {
  const length = Number(upstream.headers.get("content-length"));
  if (!upstream.ok || !actor || !Number.isFinite(length) || length < 1024 || length > 512 * 1024 ||
      !upstream.headers.get("content-type")?.includes("application/json") ||
      upstream.headers.has("content-disposition") || upstream.headers.has("content-encoding")) return null;
  const bytes = await upstream.arrayBuffer();
  const etag = '"' + createHash("sha256").update(actor).update("\0").update(target).update("\0")
    .update(new Uint8Array(bytes)).digest("hex") + '"';
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "private, no-cache, max-age=0, must-revalidate",
    "Vary": "Cookie, Authorization, Accept-Encoding",
    "ETag": etag,
  };
  if (request.headers.get("if-none-match")?.split(",").map(value => value.trim()).includes(etag)) {
    return new Response(null, { status: 304, headers });
  }
  return new Response(bytes, { status: upstream.status, headers });
}
