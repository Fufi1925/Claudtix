import { OperationsWorkspace } from "@/components/dashboard/operations-workspace";
export default function Page({ params }: { params: { guildId: string } }) {
  return <OperationsWorkspace guildId={params.guildId} area="appeals" />;
}
