import { notFound } from "next/navigation";
import { verifyOwnerIdAccess } from "@/lib/guild-auth";
import { OwnershipTransferPanel } from "@/components/dashboard/ownership-transfer-panel";

export const dynamic = "force-dynamic";
export default async function TransferPage() {
  if (!(await verifyOwnerIdAccess()).allowed) notFound();
  return <OwnershipTransferPanel />;
}
