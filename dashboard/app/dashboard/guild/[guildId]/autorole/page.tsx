import { AutoroleWorkspace } from "@/components/dashboard/autorole/autorole-workspace";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const { guildId } = await props.params;
  return <AutoroleWorkspace key={guildId} guildId={guildId} />;
}
