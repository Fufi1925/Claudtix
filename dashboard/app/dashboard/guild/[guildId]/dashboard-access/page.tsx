import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { KeyRound } from "lucide-react";
import { GuildAccessPanel } from "@/components/dashboard/guild-access-panel";

export const dynamic = "force-dynamic";

export default async function DashboardAccessPage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-24">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2 tracking-tight">
          <KeyRound className="h-6 w-6 text-primary" />
          Dashboard Access
        </h2>
        <p className="text-slate-400 mt-1 text-sm">
          Bestimme, welche Rollen und Mitglieder dieses Server-Dashboard öffnen dürfen.
        </p>
      </div></DashboardHeadingContent>
      <GuildAccessPanel guildId={params.guildId} />
    </div>
  );
}
