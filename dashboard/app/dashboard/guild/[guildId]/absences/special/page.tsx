import {AbsenceSpecialPanel} from "@/components/dashboard/absence-special-panel";

export default async function SpecialAbsencesPage({params}:{params:Promise<{guildId:string}>}) {
  const {guildId}=await params;
  return <AbsenceSpecialPanel key={guildId} guildId={guildId}/>;
}
