import { StatsWorkspace } from "@/components/dashboard/server-stats/stats-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <StatsWorkspace key={guildId} guildId={guildId} />;
}
