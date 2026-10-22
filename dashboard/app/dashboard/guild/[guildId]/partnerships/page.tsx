import { PartnershipsPanel } from "@/components/dashboard/partnerships-panel";

export default function PartnershipsPage({ params }: { params: { guildId: string } }) {
  return <PartnershipsPanel key={params.guildId} guildId={params.guildId} />;
}
