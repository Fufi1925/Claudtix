/** Vercel overwrites this dedicated header. Generic proxy/client headers are ignored. */
export function trustedIngress(headers: Headers): { ip: string; country: string } {
  if (process.env.VERCEL !== "1") return { ip: "unknown", country: "" };
  const value = (headers.get("x-vercel-forwarded-for") || "").trim();
  // One address only; Python validates IPv4/IPv6 again after verifying the signature.
  const ip = value.length <= 45 && /^[0-9a-f:.]+$/i.test(value) ? value : "unknown";
  const country = headers.get("x-vercel-ip-country") || "";
  return { ip, country: /^[A-Z]{2}$/.test(country) ? country : "" };
}
