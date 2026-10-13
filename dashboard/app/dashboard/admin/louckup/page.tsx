import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isOwnerId } from "@/lib/guild-auth";
import { loginUrl } from "@/lib/auth-navigation";
import { OwnerLouckupPanel } from "@/components/dashboard/owner-louckup-panel";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect(loginUrl("/dashboard/admin/louckup/login"));
  if (!isOwnerId(session.user.id)) redirect("/dashboard");
  return <OwnerLouckupPanel mode="workspace" />;
}
