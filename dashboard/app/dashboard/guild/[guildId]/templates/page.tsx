import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Sparkles } from "lucide-react";
import { TemplateCommunityPanel } from "@/components/dashboard/template-community-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="min-w-0 space-y-6">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-slate-300" />
          Community-Vorlagen
          <span className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-md bg-white/[.04] text-slate-400 border border-white/10">
            Experimentell
          </span>
        </h2>
        <p className="text-slate-400 mt-1">
          Fertige Server-Aufbauten von anderen &mdash; ansehen, ausw&auml;hlen,
          &uuml;bernehmen.
        </p>
      </div></DashboardHeadingContent>

      <TemplateCommunityPanel guildId={params.guildId} />
    </div>
  );
}
