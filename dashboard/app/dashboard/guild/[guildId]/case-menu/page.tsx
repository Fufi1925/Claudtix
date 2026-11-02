import { CaseMenuPanel } from "@/components/dashboard/case-menu-panel";
export default async function CaseMenuPage({params}:{params:Promise<{guildId:string}>}) {
  const {guildId}=await params;
  return <CaseMenuPanel key={guildId} guildId={guildId}/>;
}
