import { DashboardTabFrame } from "@/components/dashboard/dashboard-page-header";
import { loginUrl } from "@/lib/auth-navigation";
import React from "react";
import { getServerSession } from "next-auth/next";
import { redirect } from "next/navigation";
import { Gem } from "lucide-react";

import { authOptions } from "@/lib/auth";
import { PremiumPanel } from "@/components/dashboard/premium-panel";
import { Reveal } from "@/components/ui/reveal";

// The premium status is per account and changes the moment a key is
// redeemed, so a cached page would show a stale answer.
export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PremiumPage() {
  const session = await getServerSession(authOptions);

  // No admin check on purpose: a customer who bought a key is not staff
  // and still has to be able to redeem it.
  if (!session?.user?.id) {
    redirect(loginUrl("/dashboard/premium"));
  }

  return (
    <Reveal className="max-w-6xl mx-auto space-y-8">
      <DashboardTabFrame title="Premium" description="Verwalte dein Premium-Konto, deine Serverplätze und Kaufanfragen."><PremiumPanel /></DashboardTabFrame>
    </Reveal>
  );
}
