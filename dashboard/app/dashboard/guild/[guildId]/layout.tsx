import { GuildTabFrame } from "@/components/dashboard/guild-tab-frame";
import React from "react";
import { api } from "@/lib/api";
import { mayChangeGuildSetup, verifyGuildAccess } from "@/lib/guild-auth";
import { redirect } from "next/navigation";
import { GuildStatusNotice } from "@/components/dashboard/guild-status-notice";
import { GuildModuleStatus } from "@/components/dashboard/guild-module-status";
import { isMonochromeGuild } from "@/lib/monochrome-workspace";
import { MonochromeGuildHeader } from "@/components/dashboard/monochrome-guild-header";
import { GuildSetupBoundary } from "@/components/dashboard/setup/setup-boundary";

export const revalidate = 0;

export default async function GuildLayout(props: { children: React.ReactNode; params: Promise<{ guildId: string }> }) {
  const params = await props.params;

  const {
    children
  } = props;

  const guildId = params.guildId;
  const access = await verifyGuildAccess(guildId);
  if (!access.allowed) redirect("/dashboard");
  const [guild, setup, canEdit, moduleStates] = await Promise.all([
    api.getGuildDetails(guildId).catch((error) => { console.error("Failed to fetch guild details:", error); return null; }),
    // Without an answer the pages still open; nobody is asked for a language on a guess.
    api.getGuildSetup(guildId, String(access.userId ?? "")).catch((error) => { console.error("Failed to fetch guild setup:", error); return null; }),
    mayChangeGuildSetup(guildId).catch(() => false),
    api.getGuildModuleStates(guildId).catch(() => null),
  ]);
  if (!guild) redirect("/dashboard");

  return <GuildSetupBoundary key={`${access.userId}:${guildId}`} guildId={guildId} initial={setup} canEdit={canEdit} guildName={guild.name}><div className="cloudtix-workspace-guild-content ct-guild-arrival space-y-6">
    {isMonochromeGuild(guildId) ? <MonochromeGuildHeader guild={guild} isOwner={String(guild.owner_id) === String(access.userId ?? "")} /> : <GuildStatusNotice />}
    <GuildModuleStatus guildId={guildId} initialStates={moduleStates?.modules}><GuildTabFrame guildId={guildId}>{children}</GuildTabFrame></GuildModuleStatus>
  </div></GuildSetupBoundary>;
}
