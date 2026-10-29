import { getServerSession } from "next-auth/next";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { isConfiguredOwner, isOwnerId } from "@/lib/guild-auth";
import { AdminContent } from "@/components/dashboard/admin-content";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Serverinformationen",
  robots: { index: false, follow: false },
};
export default async function AdminServerPage(
  props: {
    params: Promise<{ guildId: string }>;
  }
) {
  const params = await props.params;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.revoked) redirect("/auth/login");
  // Match the existing fleet tab, which is reserved for configured owners.
  if (!isConfiguredOwner(session.user.id)) redirect("/dashboard");
  if (!/^\d{15,20}$/.test(params.guildId)) notFound();
  return (
    <AdminContent
      configuredOwner
      ownerId={isOwnerId(session.user.id)}
      serverId={params.guildId}
    />
  );
}
