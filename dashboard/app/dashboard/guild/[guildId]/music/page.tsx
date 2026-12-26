import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Music } from "lucide-react";
import { MusicPanel } from "@/components/dashboard/music-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Music className="h-6 w-6 text-primary" />
          Musik
        </h2>
        <p className="text-slate-400 mt-1">
          Steuere die Wiedergabe und gestalte dein Discord-Panel.
        </p>
      </div></DashboardHeadingContent>

      <MusicPanel guildId={params.guildId} />
    </div>
  );
}
