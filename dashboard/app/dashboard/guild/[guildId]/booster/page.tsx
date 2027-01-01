import { BoosterWorkspace } from "@/components/dashboard/booster-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <BoosterWorkspace key={guildId} guildId={guildId} />;
}
