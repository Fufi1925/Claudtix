import { AutomodWorkspace } from "@/components/dashboard/automod/automod-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <AutomodWorkspace key={guildId} guildId={guildId} />;
}
