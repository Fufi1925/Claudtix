import { VoiceStatsPanel } from "@/components/dashboard/voice-stats-panel";

export default async function VoiceStatsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  return <VoiceStatsPanel guildId={guildId} />;
}
