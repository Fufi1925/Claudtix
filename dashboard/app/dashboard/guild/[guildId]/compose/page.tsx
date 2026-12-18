import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { PenLine } from "lucide-react";
import { ComposePanel } from "@/components/dashboard/compose-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function ComposePage(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <PenLine className="h-6 w-6 text-primary" />
          Eigene Nachricht
        </h2>
        <p className="text-slate-400 mt-1">
          Eine Nachricht selbst gestalten und als Bot in einen Kanal schicken.
        </p>
      </div></DashboardHeadingContent>

      <ComposePanel guildId={params.guildId} extraChannelLogGuild={params.guildId === process.env.CLOUDTIX_CHANNEL_LOG_GUILD_ID} />
    </div>
  );
}
