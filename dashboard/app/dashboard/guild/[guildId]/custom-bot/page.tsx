import { CustomBotWorkspace } from "@/components/dashboard/custom-bot/custom-bot-workspace";

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <CustomBotWorkspace key={params.guildId} guildId={params.guildId} />;
}
