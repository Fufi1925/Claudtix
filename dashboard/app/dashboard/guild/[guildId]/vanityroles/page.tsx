import { VanityWorkspace } from "@/components/dashboard/vanity/vanity-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <VanityWorkspace key={guildId} guildId={guildId} />;
}
