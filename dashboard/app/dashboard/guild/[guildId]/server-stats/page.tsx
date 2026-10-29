import { ServerStatsPanel } from "@/components/dashboard/server-stats-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <ServerStatsPanel guildId={params.guildId} />;
}
