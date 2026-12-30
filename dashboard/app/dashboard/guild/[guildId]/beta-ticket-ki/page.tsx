import { notFound } from "next/navigation";
import { SupportAiPanel } from "@/components/dashboard/support-ai-panel";
import { isOfficialSupportGuild } from "@/lib/official-server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Nur auf dem offiziellen Support-Server. Teamrechte prüfen Proxy und Bot erneut. */
export default async function BetaTicketAiPage(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  if (!isOfficialSupportGuild(guildId)) notFound();
  return <SupportAiPanel key={guildId} guildId={guildId} />;
}
