import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Mic } from "lucide-react";
import { J2CPanel } from "@/components/dashboard/voice-panels";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Mic className="h-6 w-6 text-primary" />
          Join to Create
        </h2>
        <p className="text-slate-400 mt-1">
          Eigene Sprachkanäle auf Knopfdruck.
        </p>
      </div></DashboardHeadingContent>

      <J2CPanel guildId={params.guildId} />
    </div>
  );
}
