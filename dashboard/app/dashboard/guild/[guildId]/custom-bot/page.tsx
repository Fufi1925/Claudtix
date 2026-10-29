import { CustomBotPanel } from "@/components/dashboard/custom-bot-panel";

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <CustomBotPanel key={params.guildId} guildId={params.guildId} />;
}
