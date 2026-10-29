import { ServerPremiumPanel } from "@/components/dashboard/server-premium-panel";

export default async function ServerPremiumPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <ServerPremiumPanel guildId={params.guildId} />;
}
