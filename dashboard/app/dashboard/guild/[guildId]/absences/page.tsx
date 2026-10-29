import { AbsencesPanel } from "@/components/dashboard/absences-panel";

export default async function AbsencesPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <AbsencesPanel key={params.guildId} guildId={params.guildId} />;
}
