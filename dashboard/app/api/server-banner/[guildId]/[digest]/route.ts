import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";

export const dynamic = "force-dynamic";

const TYPES = new Set(["image/png", "image/jpeg", "image/gif", "image/webp"]);

/**
 * The own banner of a server, loaded by Discord for the messages of the bot.
 * Everybody who sees such a message sees this picture, so there is no login.
 * The address contains the fingerprint: it never shows another picture, which
 * is why it may be kept for a year and why nobody can guess one.
 */
export async function GET(_request: Request, props: { params: Promise<{ guildId: string; digest: string }> }) {
  const { guildId, digest } = await props.params;
  if (!/^[1-9][0-9]{16,19}$/.test(guildId) || !/^[0-9a-f]{64}$/.test(digest)) return new Response(null, { status: 404 });
  try {
    const answer = await backendFetch(`${backendApiBaseUrl().replace(/\/$/, "")}/premium/server/${guildId}/banner/${digest}`, {
      headers: { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}` }, cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    const type = (answer.headers.get("content-type") || "").split(";")[0];
    if (!answer.ok || !TYPES.has(type)) return new Response(null, { status: answer.status === 404 ? 404 : 503, headers: { "Cache-Control": "no-store" } });
    return new Response(await answer.arrayBuffer(), { headers: {
      "Content-Type": type, "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox", "Content-Disposition": "inline",
    } });
  } catch {
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
