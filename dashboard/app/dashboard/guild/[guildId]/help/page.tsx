import { SUPPORT_INVITE } from "@/lib/legal";
import { GuildSupportPanel } from "@/components/dashboard/guild-support-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function GuildHelpPage(
  props: {
    params: Promise<{ guildId: string }>;
  }
) {
  const params = await props.params;
  return (
    <GuildSupportPanel guildId={params.guildId} supportUrl={SUPPORT_INVITE} />
  );
}
