import { DiscordControlPanel } from "@/components/dashboard/discord-control-panel";

export default async function DiscordControlPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  return <DiscordControlPanel key={guildId} guildId={guildId} />;
}
