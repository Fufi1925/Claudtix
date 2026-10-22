import { RPAssistantPanel } from "@/components/dashboard/rp-assistant-panel";
export default function RPAssistantPage({params}:{params:{guildId:string}}){
  return <RPAssistantPanel key={params.guildId} guildId={params.guildId}/>;
}
