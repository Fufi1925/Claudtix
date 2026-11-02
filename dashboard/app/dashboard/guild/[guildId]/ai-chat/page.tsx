import { ClaudexPanel } from "@/components/dashboard/claudex-panel";
export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <ClaudexPanel key={guildId} guildId={guildId} />;
}
