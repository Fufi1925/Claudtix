import { ModerationHeader } from "@/components/dashboard/moderation-design";
import React from "react";
import { Lock } from "lucide-react";
import { JailPanel } from "@/components/dashboard/extras-panels";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return (
    <div className="max-w-6xl mx-auto space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
      <ModerationHeader icon={Lock} title="Jail" description="Isolation statt Bann." />

      <JailPanel guildId={params.guildId} />
    </div>
  );
}
