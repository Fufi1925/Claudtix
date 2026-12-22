import { GuildTabFrame } from "@/components/dashboard/guild-tab-frame";
import React from "react";
import Link from "next/link";
import { ChevronRight, Server } from "lucide-react";
import { api } from "@/lib/api";
import { verifyGuildAccess } from "@/lib/guild-auth";
import { redirect } from "next/navigation";
import { GuildHeader } from "@/components/dashboard/guild-header";
import { GuildModuleStatus } from "@/components/dashboard/guild-module-status";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { MonochromeGuildHeader } from "@/components/dashboard/monochrome-guild-header";
import { GuildSetupBoundary } from "@/components/dashboard/guild-setup";

export const revalidate = 0;

export default async function GuildLayout(props: { children: React.ReactNode; params: Promise<{ guildId: string }> }) {
  const params = await props.params;

  const {
    children
  } = props;

  const guildId = params.guildId;
  const access = await verifyGuildAccess(guildId);
  if (!access.allowed) redirect("/dashboard");
  const [guild, setup, moduleStates] = await Promise.all([
    api.getGuildDetails(guildId).catch((error) => { console.error("Failed to fetch guild details:", error); return null; }),
    api.getGuildSetup(guildId, String(access.userId ?? "")),
    api.getGuildModuleStates(guildId).catch(() => null),
  ]);
  if (!guild) redirect("/dashboard");

  return <GuildSetupBoundary key={`${access.userId}:${guildId}`} initial={setup} userId={String(access.userId ?? "")} guildName={guild.name}><div className="cloudtix-workspace-guild-content ct-guild-arrival space-y-6">
    {!isMonochromeGuild(guildId) && <nav aria-label="Seitennavigation" className="flex min-w-0 items-center gap-2 text-[11px] text-slate-500"><Link href="/dashboard/guilds" className="inline-flex shrink-0 items-center gap-2 hover:text-white"><Server size={13} />Deine Server</Link><ChevronRight size={12} /><span data-no-translate className="truncate text-slate-300">{guild.name}</span></nav>}
    {isMonochromeGuild(guildId) ? <MonochromeGuildHeader guild={guild} isOwner={String(guild.owner_id) === String(access.userId ?? "")} /> : <GuildHeader guild={guild} isOwner={String(guild.owner_id) === String(access.userId ?? "")} />}
    <GuildModuleStatus guildId={guildId} initialStates={moduleStates?.modules}><GuildTabFrame guildId={guildId}>{children}</GuildTabFrame></GuildModuleStatus>
  </div></GuildSetupBoundary>;
}
