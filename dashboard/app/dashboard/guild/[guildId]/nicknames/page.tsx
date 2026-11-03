import { NicknamesPanel } from "@/components/dashboard/nicknames-panel";
export default async function NicknamesPage({params}:{params:Promise<{guildId:string}>}) {
  const {guildId}=await params;
  return <NicknamesPanel key={guildId} guildId={guildId}/>;
}
