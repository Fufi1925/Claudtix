import { notFound } from "next/navigation";
import { verifyOwnerIdAccess } from "@/lib/guild-auth";
import { OwnershipTransferPanel } from "@/components/dashboard/ownership-transfer-panel";

export const dynamic = "force-dynamic";
export default async function TransferPage({params}: {params:Promise<{guildId:string}>}) {
  if (!(await verifyOwnerIdAccess()).allowed) notFound();
  const {guildId} = await params;
  return <OwnershipTransferPanel guildId={guildId} />;
}
