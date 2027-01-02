import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { websiteOrigin } from "@/lib/website";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Push messages are small. Anything larger is not one. */
const MAX_BODY = 256 * 1024;
const HEADERS = ["x-hub-signature", "twitch-eventsub-message-id", "twitch-eventsub-message-timestamp", "twitch-eventsub-message-type", "twitch-eventsub-message-signature"];
const plain = (status: number, text = "") => new NextResponse(status === 204 ? null : text, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

async function toBot(path: string, data: unknown) {
  return backendFetch(`${backendApiBaseUrl()}/social/${path}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(9_000), body: JSON.stringify(data),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}` },
  });
}

/** The bot checks the platform's own signature. Nothing here is trusted or stored. */
async function pass(platform: string, method: "GET" | "POST", request: NextRequest, body: Uint8Array) {
  try {
    const response = await toBot(`push/${platform}`, {
      method, query: Object.fromEntries(request.nextUrl.searchParams), body: Buffer.from(body).toString("base64"),
      headers: Object.fromEntries(HEADERS.flatMap((name) => { const value = request.headers.get(name); return value ? [[name, value]] : []; })),
    });
    if (!response.ok) return plain(503);
    const answer = await response.json() as { status?: number; text?: string };
    return plain([200, 204, 400, 403, 404].includes(Number(answer.status)) ? Number(answer.status) : 503, String(answer.text || ""));
  } catch { return plain(503); }
}

/** A TikTok creator returns after agreeing or declining. */
async function returned(request: NextRequest) {
  const query = request.nextUrl.searchParams, state = query.get("state") || "", code = query.get("code") || "";
  let result = "declined", creator = "";
  if (state && code) {
    try {
      const response = await toBot("connected", { state, code });
      const data = await response.json();
      result = response.ok ? "done" : response.status === 400 ? "expired" : "failed";
      if (response.ok) creator = String(data.creator || "").slice(0, 100);
    } catch { result = "failed"; }
  }
  const target = new URL("/creator-connected", websiteOrigin(request.nextUrl.origin));
  target.searchParams.set("result", result);
  if (creator) target.searchParams.set("name", creator);
  return NextResponse.redirect(target, { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function GET(request: NextRequest, props: { params: Promise<{ platform: string }> }) {
  const { platform } = await props.params;
  if (platform === "tiktok") return returned(request);
  return platform === "youtube" && request.nextUrl.searchParams.has("hub.mode") ? pass(platform, "GET", request, new Uint8Array()) : plain(404);
}

export async function POST(request: NextRequest, props: { params: Promise<{ platform: string }> }) {
  const { platform } = await props.params;
  if (platform !== "youtube" && platform !== "twitch") return plain(404);
  if (!request.headers.get(platform === "youtube" ? "x-hub-signature" : "twitch-eventsub-message-signature")) return plain(403);
  if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return plain(413);
  const body = new Uint8Array(await request.arrayBuffer());
  return body.length > MAX_BODY ? plain(413) : pass(platform, "POST", request, body);
}
