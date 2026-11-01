import { PublicUtilityPage } from "@/components/public-utility-page";
export default async function FirewallBlocked({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const query = await searchParams;
  return <PublicUtilityPage kind="security" reason={query.reason?.slice(0, 180)} />;
}
