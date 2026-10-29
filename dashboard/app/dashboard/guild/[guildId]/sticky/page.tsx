import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Pin } from "lucide-react";
import { StickyPanel } from "@/components/dashboard/sticky-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Pin className="h-6 w-6 text-primary" />
          Sticky-Nachricht
        </h2>
        <p className="text-slate-400 mt-1">Eine Nachricht, die immer unten bleibt.</p>
      </div></DashboardHeadingContent>

      <StickyPanel key={params.guildId} guildId={params.guildId} />
    </div>
  );
}
