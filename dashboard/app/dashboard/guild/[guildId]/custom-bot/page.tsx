import { CustomBotPanel } from "@/components/dashboard/custom-bot-panel";

export default function Page({ params }: { params: { guildId: string } }) {
  return <CustomBotPanel key={params.guildId} guildId={params.guildId} />;
}
