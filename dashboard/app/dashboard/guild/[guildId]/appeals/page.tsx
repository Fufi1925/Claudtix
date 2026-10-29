import { OperationsWorkspace } from "@/components/dashboard/operations-workspace";
export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <OperationsWorkspace guildId={params.guildId} area="appeals" />;
}
