import { getDiscordAccessToken } from "@/lib/server-discord-token";
import { EmptyServers, ServerHomeHeader } from "@/components/dashboard/server-home";
import { DashboardCoinSummary } from "@/components/coins/dashboard-summary";
import { GuildLoadRecovery, GuildRecoveryReset } from "@/components/dashboard/guild-load-recovery";
import { loginUrl } from "@/lib/auth-navigation";
import React from "react";
import { listBotGuilds } from "@/lib/server-guild-list";
import { GuildSummary } from "@/types/api";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { GuildGrid, type GuildEntry } from "@/components/dashboard/guild-grid";
import { fetchDelegatedGuilds, fetchUserGuildsStrict, type DelegatedGuild } from "@/lib/guild-auth";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const BOT_INVITE_URL =
  process.env.NEXT_PUBLIC_BOT_INVITE_URL ||
  "https://discord.com/oauth2/authorize?client_id=1530349205372145715&permissions=8&scope=bot%20applications.commands";

export default async function GuildsPage() {
  const session = await getServerSession(authOptions);

  if (session?.securityUnavailable) {
    redirect("/auth/check?next=%2Fdashboard%2Fguilds");
  }
  const accessToken = await getDiscordAccessToken(session);
  if (!session || !accessToken) {
    redirect(loginUrl("/dashboard/guilds"));
  }

  let botGuilds: GuildSummary[] = [];
  let userGuilds: any[] = [];
  let delegatedGuilds: DelegatedGuild[] = [];
  let userDiscordError: string | null = null;
  let botError: string | null = null;

  const [botResult, delegatedResult, discordResult] = await Promise.allSettled([
    listBotGuilds(),
    session.user?.id ? fetchDelegatedGuilds(session.user.id) : Promise.resolve([]),
    fetchUserGuildsStrict(accessToken),
  ]);
  if (botResult.status === "fulfilled") botGuilds = botResult.value;
  else botError = botResult.reason?.message || "Bot-Server konnten nicht geladen werden.";
  if (delegatedResult.status === "fulfilled") delegatedGuilds = delegatedResult.value;
  else botError = delegatedResult.reason?.message || "Serverfreigaben konnten nicht geladen werden.";
  if (discordResult.status === "fulfilled") userGuilds = discordResult.value;
  else userDiscordError = discordResult.reason?.message || "Fehler beim Verbinden mit Discord.";

  const MANAGE_GUILD = BigInt(0x20);
  const ADMINISTRATOR = BigInt(0x8);
  const adminUserGuilds = userGuilds.filter((g: any) => {
    try {
      const perms = BigInt(g.permissions);
      return (
        (perms & ADMINISTRATOR) === ADMINISTRATOR ||
        (perms & MANAGE_GUILD) === MANAGE_GUILD ||
        g.owner === true
      );
    } catch {
      return g.owner === true;
    }
  });

  // The bot knows the exact member count; Discord's OAuth list only ever
  // returns an approximation, and only for guilds it decides to include it for.
  const botGuildMap = new Map(botGuilds.map((g) => [String(g.id), g]));

  const entries: GuildEntry[] = adminUserGuilds.map((g: any) => {
    const info = botGuildMap.get(String(g.id));
    const fromBot = info?.member_count;
    const fromDiscord = g.approximate_member_count;

    return {
      id: String(g.id),
      name: g.name,
      icon: g.icon ?? info?.icon_url ?? null,
      banner: g.banner ?? info?.banner ?? null,
      owner: g.owner === true,
      hasBot: Boolean(info),
      premium: Boolean(info?.premium),
      premiumFrozen: Boolean(info?.premium_frozen),
      memberCount:
        typeof fromBot === "number" && fromBot > 0
          ? fromBot
          : typeof fromDiscord === "number"
          ? fromDiscord
          : null,
    };
  });

  // Role/user grants are additive. Do not duplicate a server somebody already
  // manages through Discord; append only the delegated cards.
  const known = new Set(entries.map((guild) => guild.id));
  for (const guild of delegatedGuilds) {
    if (known.has(guild.id)) continue;
    entries.push({
      id: guild.id,
      name: guild.name,
      icon: guild.icon ?? botGuildMap.get(guild.id)?.icon_url ?? null,
      banner: botGuildMap.get(guild.id)?.banner ?? null,
      owner: guild.owner,
      hasBot: true,
      delegated: true,
      memberCount: guild.member_count,
      premium: Boolean(botGuildMap.get(guild.id)?.premium),
      premiumFrozen: Boolean(botGuildMap.get(guild.id)?.premium_frozen),
    });
    known.add(guild.id);
  }

  const connected = entries.filter((g) => g.hasBot);
  const missing = entries.filter((g) => !g.hasBot);
  const error = botError || userDiscordError;

  return (
    <div className="sh-home">
      <ServerHomeHeader
        inviteUrl={BOT_INVITE_URL}
        name={session.user?.name || ""}
        connected={error ? 0 : connected.length}
      />
      {!error && <GuildRecoveryReset userId={session.user?.id || "current"} />}
      {userDiscordError && <GuildLoadRecovery userId={session.user?.id || "current"} message={userDiscordError} />}
      {botError && !userDiscordError && <GuildLoadRecovery userId={session.user?.id || "current"} message={botError} />}

      {!error && entries.length > 0 && (
        <GuildGrid
          connected={connected}
          missing={missing}
          inviteUrl={BOT_INVITE_URL}
          userId={session.user?.id}
        />
      )}
      {(error || entries.length === 0) && <DashboardCoinSummary />}

      {!error && entries.length === 0 && <EmptyServers hasGuilds={userGuilds.length > 0} />}
    </div>
  );
}
