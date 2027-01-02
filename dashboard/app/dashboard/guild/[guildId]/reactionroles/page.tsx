import { RolePanelsWorkspace } from "@/components/dashboard/role-panels/role-panels-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <RolePanelsWorkspace key={guildId} guildId={guildId} />;
}
