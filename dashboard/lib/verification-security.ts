import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
import { isIP } from "net";
import { trustedIngress } from "@/lib/trusted-ingress";
import type { NextRequest } from "next/server";
import { websiteOrigin } from "@/lib/website";

export const VERIFY_STATE_COOKIE = "cloudtix_verify_oauth";
export const VERIFY_CHALLENGE_COOKIE = "cloudtix_verify_challenge";
export const verificationCookie = {
  httpOnly: true, secure: websiteOrigin().startsWith("https://"),
  sameSite: "lax" as const, path: "/", maxAge: 600,
};

// Use Vercel's overwritten ingress header on Vercel, even if a retired
// Cloudflare header remains configured. Self-hosted proxies stay explicit.
export function verificationClientIp(request: NextRequest): string {
  if (process.env.VERCEL === "1") {
    const { ip } = trustedIngress(request.headers);
    return isIP(ip) ? ip : "";
  }
  const header = process.env.VERIFY_TRUSTED_IP_HEADER?.trim();
  const value = header ? request.headers.get(header)?.trim() || "" : "";
  return isIP(value) ? value : "";
}

export async function verificationService(action: "view" | "solve", body: object) {
  const base = backendApiBaseUrl();
  const response = await backendFetch(`${base}/verify/oauth/security/${action}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(45000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.DASHBOARD_API_KEY || ""}` },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("Verification service unavailable");
  return response.json();
}
