import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { BoostWithdrawal } from "@/components/dashboard/boost-withdrawal";
import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { authOptions } from "@/lib/auth";
import { loginUrl } from "@/lib/auth-navigation";
import { websiteLanguage } from "@/lib/i18n/server-language";
import { WITHDRAWAL_PATH } from "@/lib/premium-withdrawal";

export const dynamic = "force-dynamic";
export async function generateMetadata() {
  return { title: (await websiteLanguage()) === "de" ? "Vertrag widerrufen" : "Withdraw from contract" };
}

export default async function WithdrawalPage({ searchParams }: { searchParams: Promise<{ order?: string | string[] }> }) {
  const { order } = await searchParams;
  const id = typeof order === "string" && /^[a-f0-9]{32}$/.test(order) ? order : "";
  const session = await getServerSession(authOptions);
  // Contracts can only be concluded with an account, so the function lives there too.
  if (!session?.user?.id) redirect(loginUrl(WITHDRAWAL_PATH + (id ? `?order=${id}` : "")));
  const de = (await websiteLanguage()) === "de";
  return (
    <div className="mx-auto max-w-2xl">
      <DashboardTabFrame eyebrow={null} title={de ? "Vertrag widerrufen" : "Withdraw from contract"}
        description={<span data-no-translate>{de ? "Widerrufe deinen Vertrag über Boost-Premium. Einen Grund musst du nicht nennen." : "Withdraw from your Boost Premium contract. You do not have to give a reason."}</span>}>
        <BoostWithdrawal account={session.user.id} accountName={session.user.name || ""} preselected={id} />
      </DashboardTabFrame>
    </div>
  );
}
