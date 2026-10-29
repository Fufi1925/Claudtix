import { getServerSession } from "next-auth/next";
import { notFound, redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { loginUrl } from "@/lib/auth-navigation";
import {
  isGlobalAdmin,
  isConfiguredOwner,
  isOwnerId,
  fetchTeamAccess,
} from "@/lib/guild-auth";
import { validDashboardUserId } from "@/lib/dashboard-users";
import { AdminContent } from "@/components/dashboard/admin-content";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Dashboard-Nutzer",
  robots: { index: false, follow: false },
};

export default async function Page(props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  if (!validDashboardUserId(params.userId)) notFound();
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || session.revoked)
    redirect(loginUrl(`/dashboard/admin/users/${params.userId}`));
  if (!isGlobalAdmin(session.user.id)) {
    const access = await fetchTeamAccess(session.user.id);
    if (
      !access?.is_owner &&
      (!access?.permissions.includes("team.assign") ||
        access.roles.some((role) => role.key === "tester"))
    )
      redirect("/dashboard");
  }
  return (
    <AdminContent
      configuredOwner={isConfiguredOwner(session.user.id)}
      ownerId={isOwnerId(session.user.id)}
      dashboardUserId={params.userId}
    />
  );
}
