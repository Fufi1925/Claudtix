import { AutomodPanel } from "@/components/dashboard/automod-panel";
import { AutomodStatus } from "@/components/dashboard/automod-status";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <AutomodPanel
      guildId={params.guildId}
      liveStatus={<AutomodStatus guildId={params.guildId} />}
    />
  );
}
