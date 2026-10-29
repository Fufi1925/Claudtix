import { TeamToolPanel } from "@/components/dashboard/team-tool-panel";
export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <TeamToolPanel key={params.guildId} guildId={params.guildId} kind="activity-check" />;
}
