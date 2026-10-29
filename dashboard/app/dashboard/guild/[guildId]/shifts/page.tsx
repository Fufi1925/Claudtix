import { TeamToolPanel } from "@/components/dashboard/team-tool-panel";
import { ShiftStatistics } from "@/components/dashboard/shift-statistics";
export default async function Page(props: { params: Promise<{ guildId: string }> }) {
  const params = await props.params;
  return <div className="space-y-8"><ShiftStatistics key={params.guildId} guildId={params.guildId} /><details><summary className="cursor-pointer rounded-xl border border-[var(--card-border)] p-4">Panel &amp; settings</summary><div className="mt-5"><TeamToolPanel key={params.guildId} guildId={params.guildId} kind="shifts" /></div></details></div>;
}
