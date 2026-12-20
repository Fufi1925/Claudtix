import { SupportQueuePanel } from "@/components/dashboard/support-queue-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <SupportQueuePanel key={params.guildId} guildId={params.guildId} />;
}
