import type { Metadata } from "next";
import { PublicUtilityPage } from "@/components/public-utility-page";

export const metadata: Metadata = { title: "TikTok | CloudTIX", robots: { index: false, follow: false } };

export default async function CreatorConnected({ searchParams }: { searchParams: Promise<{ result?: string; name?: string }> }) {
  const query = await searchParams;
  const result = query.result === "done" || query.result === "expired" || query.result === "failed" ? query.result : "declined";
  return <PublicUtilityPage kind="creator" result={result} name={query.name?.slice(0, 100)} />;
}
