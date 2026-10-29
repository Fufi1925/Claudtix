import { RPAssistantPanel } from "@/components/dashboard/rp-assistant-panel";
export default async function RPAssistantPage(props:{params: Promise<{guildId:string}>}) {
  const params = await props.params;
  return <RPAssistantPanel key={params.guildId} guildId={params.guildId}/>;
}
