import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Volume2 } from "lucide-react";
import { VoiceRolePanel } from "@/components/dashboard/voice-panels";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Volume2 className="h-6 w-6 text-primary" />
          Sprach-Rolle
        </h2>
        <p className="text-slate-400 mt-1">
          Rollen vergeben, solange jemand im Sprachkanal ist.
        </p>
      </div></DashboardHeadingContent>

      <VoiceRolePanel guildId={params.guildId} />
    </div>
  );
}
