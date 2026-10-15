import { TeamToolPanel } from "@/components/dashboard/team-tool-panel";
export default function Page({ params }: { params: { guildId: string } }) {
  return <TeamToolPanel key={params.guildId} guildId={params.guildId} kind="activity-check" />;
}
