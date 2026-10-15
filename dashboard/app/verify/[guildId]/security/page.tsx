import { cookies } from "next/headers";
import type { Metadata } from "next";
import { VerifySecurity } from "@/components/verify-security";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Verification security | CloudTIX", robots: { index: false, follow: false }, referrer: "no-referrer",
};

export default async function VerifySecurityPage({ params, searchParams }: {
  params: Promise<{ guildId: string }>; searchParams: Promise<{ lang?: string }>;
}) {
  const [{ guildId }, query] = await Promise.all([params, searchParams]);
  const language = query.lang === "de" || query.lang === "en" ? query.lang
    : cookies().get("website-language")?.value === "de" ? "de" : "en";
  return <VerifySecurity guildId={guildId} language={language} />;
}
