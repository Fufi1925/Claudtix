import { NextRequest, NextResponse } from "next/server";
import { VERIFY_CHALLENGE_COOKIE, verificationClientIp, verificationService } from "@/lib/verification-security";
import { createVerifyResult, websiteOrigin } from "@/lib/verification-oauth";

export const dynamic = "force-dynamic";

function json(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function GET(request: NextRequest) {
  const guildId = request.nextUrl.searchParams.get("guild") || "";
  const token = request.cookies.get(VERIFY_CHALLENGE_COOKIE)?.value;
  if (!token || !/^\d{17,20}$/.test(guildId)) return json({ reason: "security_expired" }, 410);
  try {
    const outcome = await verificationService("view", { token, guild_id: guildId });
    return json(outcome, outcome.status === "pending" ? 200 : 410);
  } catch { return json({ reason: "security_unavailable" }, 503); }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== websiteOrigin()) return json({ reason: "security_expired" }, 403);
  const token = request.cookies.get(VERIFY_CHALLENGE_COOKIE)?.value;
  if (!token) return json({ reason: "security_expired" }, 410);
  if (Number(request.headers.get("content-length") || 0) > 8192) return json({ reason: "security_expired" }, 413);
  let body;
  try {
    const text = await request.text();
    if (text.length > 8192) return json({ reason: "security_expired" }, 413);
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ reason: "security_expired" }, 400);
  } catch { return json({ reason: "security_expired" }, 400); }
  const guildId = String(body.guild_id || "");
  if (!/^\d{17,20}$/.test(guildId)) return json({ reason: "security_expired" }, 400);
  try {
    const outcome = await verificationService("solve", {
      token, guild_id: guildId, client_ip: verificationClientIp(request), website_origin: websiteOrigin(),
      math_answer: String(body.math_answer || "").slice(0, 16),
      captcha_answer: String(body.captcha_answer || "").slice(0, 16),
      browser_token: String(body.browser_token || "").slice(0, 2048),
    });
    if (outcome.status === "pending") return json(outcome);
    const language = body.language === "de" ? "de" : "en";
    const result = createVerifyResult({ ...outcome, guild_id: guildId, language });
    const response = json({ redirect: `${websiteOrigin()}/verify/${guildId}?result=${encodeURIComponent(result)}&lang=${language}` });
    response.cookies.delete(VERIFY_CHALLENGE_COOKIE);
    return response;
  } catch { return json({ reason: "security_unavailable" }, 503); }
}
