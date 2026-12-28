import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isConfiguredOwner, isOwnerId } from "@/lib/guild-auth";
import { loginUrl } from "@/lib/auth-navigation";
import { AdminContent } from "@/components/dashboard/admin-content";
import { OwnerLouckupPanel } from "@/components/dashboard/owner-louckup-panel";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect(loginUrl("/dashboard/admin/louckup/login"));
  if (!isOwnerId(session.user.id)) redirect("/dashboard");
  return (
    <AdminContent configuredOwner={isConfiguredOwner(session.user.id)} ownerId page="louckup">
      <OwnerLouckupPanel mode="workspace" />
    </AdminContent>
  );
}
