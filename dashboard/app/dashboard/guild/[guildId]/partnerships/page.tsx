import { PartnershipsPanel } from "@/components/dashboard/partnerships-panel";

export default async function PartnershipsPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <PartnershipsPanel key={params.guildId} guildId={params.guildId} />;
}
