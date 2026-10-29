import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Headphones } from "lucide-react";
import { OperationsWorkspace } from "@/components/dashboard/operations-workspace";
import { SupportQueuePanel } from "@/components/dashboard/support-queue-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Headphones className="h-6 w-6" />
          Support-Warteraum
        </h2>
        <p className="text-slate-400 mt-1">
          Dein Empfang für die Community: Öffnungszeiten, Wartemusik und ein direkter Weg zu deinem Support-Team.
        </p>
      </div></DashboardHeadingContent>

      <SupportQueuePanel guildId={params.guildId} />
      <OperationsWorkspace guildId={params.guildId} area="support" />
    </div>
  );
}
