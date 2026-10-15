import { isIP } from "net";
import type { NextRequest } from "next/server";
import { websiteOrigin } from "@/lib/website";

export const VERIFY_STATE_COOKIE = "cloudtix_verify_oauth";
export const VERIFY_CHALLENGE_COOKIE = "cloudtix_verify_challenge";
export const verificationCookie = {
  httpOnly: true, secure: websiteOrigin().startsWith("https://"),
  sameSite: "lax" as const, path: "/", maxAge: 600,
};

// Only use a header explicitly configured for a trusted proxy that overwrites
// it. Never guess an address from user-controlled forwarded header chains.
export function verificationClientIp(request: NextRequest): string {
  const header = process.env.VERIFY_TRUSTED_IP_HEADER?.trim();
  const value = header ? request.headers.get(header)?.trim() || "" : "";
  return isIP(value) ? value : "";
}

export async function verificationService(action: "view" | "solve", body: object) {
  const base = process.env.API_BASE_URL || `http://127.0.0.1:${process.env.PORT || 8080}/api/v1`;
  const response = await fetch(`${base}/verify/oauth/security/${action}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(45000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Verification service unavailable");
  return response.json();
}
