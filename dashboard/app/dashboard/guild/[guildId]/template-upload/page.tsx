import { DashboardHeadingContent } from "@/components/dashboard/dashboard-page-header";
import React from "react";
import { Upload } from "lucide-react";
import { TemplateUploadPanel } from "@/components/dashboard/template-upload-panel";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="min-w-0 space-y-6">
      <DashboardHeadingContent><div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Upload className="h-6 w-6 text-slate-300" />
          Vorlage hochladen
          <span className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-md bg-white/[.04] text-slate-400 border border-white/10">
            Experimentell
          </span>
        </h2>
        <p className="text-slate-400 mt-1">
          Diesen Server einlesen und als Vorlage teilen &mdash; Kan&auml;le,
          Rollen, Rechte und Dashboard-Einstellungen.
        </p>
      </div></DashboardHeadingContent>

      <TemplateUploadPanel guildId={params.guildId} />
    </div>
  );
}
