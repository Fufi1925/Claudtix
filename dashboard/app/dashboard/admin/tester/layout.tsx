import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth";
import { fetchTeamAccess } from "@/lib/guild-auth";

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
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-10">
      {children}
    </div>
  );
}
