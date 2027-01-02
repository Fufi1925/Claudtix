import { SettingsWorkspace } from "@/components/dashboard/settings/settings-workspace";

export const dynamic = "force-dynamic";

export default async function GuildSettingsPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  return <SettingsWorkspace key={guildId} guildId={guildId} />;
}
