import { AbsencesPanel } from "@/components/dashboard/absences-panel";

export default function AbsencesPage({ params }: { params: { guildId: string } }) {
  return <AbsencesPanel key={params.guildId} guildId={params.guildId} />;
}
