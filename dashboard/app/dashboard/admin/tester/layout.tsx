import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { fetchTeamAccess, isConfiguredOwner, isOwnerId } from "@/lib/guild-auth";
import { AdminContent } from "@/components/dashboard/admin-content";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Tester – CloudTIX",
  robots: { index: false, follow: false },
};

export default async function TesterLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/auth/login");
  const access = await fetchTeamAccess(session.user.id, true);
  if (
    !access ||
    (!access.is_owner && !access.permissions.includes("tester.access"))
  )
    redirect("/dashboard");
  return (
    <AdminContent configuredOwner={isConfiguredOwner(session.user.id)} ownerId={isOwnerId(session.user.id)} page="tester">
      {children}
    </AdminContent>
  );
}
