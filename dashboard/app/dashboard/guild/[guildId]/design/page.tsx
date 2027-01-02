import { DesignWorkspace } from "@/components/dashboard/design/design-workspace";

export const dynamic = "force-dynamic";

export default async function GuildDesignPage({ params }: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await params;
  return <DesignWorkspace key={guildId} guildId={guildId} />;
}
