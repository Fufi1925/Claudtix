import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Loading, AccountReadError } from "@/components/account-ui";
import { getServerSession } from "next-auth/next";
import { AIConnect } from "@/components/ai-connect";
import { AccountApplicationsPanel } from "@/components/account-applications-panel";
import { AccountDangerZone } from "@/components/account-danger-zone";
import { AccountLoginGate } from "@/components/account-login-gate";
import { AccountHeader, AccountOverview, AccountServers } from "@/components/account-overview";
import { AccountPreferencesPanel } from "@/components/account-preferences-panel";
import { AccountPremiumPanel, PremiumLabel, type PremiumView } from "@/components/account-premium-panel";
import { AccountPrivacyPanel } from "@/components/account-privacy-panel";
import { AccountSecurityPanel } from "@/components/account-security-panel";
import { AccountSupportPanel } from "@/components/account-support-panel";
import { AccountWorkspace } from "@/components/account-workspace";
import { CloudySettings } from "@/components/cloudy/cloudy-settings";
import { api } from "@/lib/api";
import { fetchTeamAccess, fetchUserGuildsStrict, hasManagePermission } from "@/lib/guild-auth";
import { authOptions } from "@/lib/auth";
import { getDiscordAccessToken } from "@/lib/server-discord-token";

export const dynamic = "force-dynamic";
export const revalidate = 0;


/** Discord IDs carry their creation time. Returned in Unix seconds. */
function discordCreatedAt(id: string): number | null {
  try {
    return Math.floor(Number(BigInt(id) / BigInt(4194304) + BigInt("1420070400000")) / 1000);
  } catch {
    return null;
  }
}

function premiumView(premium: any, guilds: any[] | null): PremiumView | null {
  if (!premium) return null;
  const now = Date.now();
  const slots = Array.isArray(premium.slots) ? premium.slots : [];
  return {
    active: Boolean(premium.premium), lifetime: Boolean(premium.lifetime), tester: Boolean(premium.via_tester),
    daysLeft: premium.expires_at ? Math.max(0, Math.ceil((premium.expires_at * 1000 - now) / 86_400_000)) : 0,
    duration: Number(premium.duration_days) || 0, grantedAt: premium.granted_at || null, expiresAt: premium.expires_at || null,
    source: String(premium.source || ""),
    slots: [1, 2, 3].map(number => {
      const slot = slots.find((entry: any) => Number(entry.slot_no) === number);
      const cooldown = premium.slot_cooldowns?.find((entry: any) => Number(entry.slot_no) === number && entry.available_at * 1000 > now);
      const guild = slot && guilds?.find(entry => String(entry.id) === String(slot.guild_id));
      return {
        slot: number, used: Boolean(slot), name: slot?.guild_name || guild?.name || null,
        icon: slot?.guild_icon || (guild?.icon ? `https://cdn.discordapp.com/icons/${guild.id}/${guild.icon}.png?size=128` : null),
        availableAt: cooldown?.available_at ?? null,
      };
    }),
  };
}

async function discordProfile(accessToken: string) {
  const response = await fetch("https://discord.com/api/users/@me", {
    headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store", signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return null;
  return await response.json() as { global_name?: string; username?: string };
}

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (session?.securityUnavailable) redirect("/auth/check?next=%2Fkonto");
  if (!session?.user?.id || session.revoked) return <AccountLoginGate />;

  const userId = session.user.id;
  const fallback = session.user.name || "Discord";
  const image = session.user.image;
  const accessToken = await getDiscordAccessToken(session);
  if (!accessToken) return <AccountLoginGate />;

  // Only render results cross the client boundary. The OAuth token stays here.
  const profile = discordProfile(accessToken).catch(() => null);
  const stats = api.getMyAccountStats(userId).catch(() => null);
  const managed = fetchUserGuildsStrict(accessToken).then(list => list.filter(hasManagePermission)).catch(() => null);
  const installed = api.listGuilds().then(list => new Map(list.map(g => [String(g.id), g]))).catch(() => null);
  const connected = Promise.all([managed, installed]).then(([guilds, bots]) =>
    guilds && bots ? guilds.flatMap(g => {
      const info = bots.get(String(g.id));
      return info ? [{
        id: g.id, name: g.name,
        icon: g.icon ?? info.icon_url ?? null,
        banner: g.banner ?? info.banner ?? null,
      }] : [];
    }) : null);
  const premium = api.getMyPremium(userId).then(value => value?.premium ?? null).catch(() => null);
  const plan = Promise.all([premium, managed]).then(([value, guilds]) => premiumView(value, guilds));

  const servers = <Suspense fallback={<Loading rows={2} />}>
    {Promise.all([managed, connected]).then(([guilds, list]) =>
      <AccountServers manageable={guilds?.length ?? null} connected={list?.length ?? null} />)}
  </Suspense>;

  return (
    <main className="ct-account" data-page-layout="account" data-no-translate>
      <AccountWorkspace
        header={<Suspense fallback={<AccountHeader name={fallback} username={fallback} image={image} />}>
          {profile.then(user => <AccountHeader name={user?.global_name || fallback} username={user?.username || fallback} image={image} />)}
        </Suspense>}
        values={{
          profil: <Suspense fallback={null}>{stats.then(data => data?.highest_level ? <>Level {data.highest_level}</> : null)}</Suspense>,
          premium: <Suspense fallback={null}>{premium.then(value => {
            const item = premiumView(value, null);
            return item && <PremiumLabel plan={item} />;
          })}</Suspense>,
        }}
        panels={{
          profil: <Suspense fallback={<Loading />}>
            {stats.then(data => <AccountOverview userId={userId} stats={data} servers={servers} createdAt={discordCreatedAt(userId)} />)}
          </Suspense>,
          premium: <Suspense fallback={<Loading />}>
            {plan.then(value => <AccountPremiumPanel premium={value} />)}
          </Suspense>,
          einstellungen: <AccountPreferencesPanel userId={userId} />,
          cloudy: <CloudySettings />,
          "ki-verbinden": <Suspense fallback={<Loading />}>{connected.then(async list => {
            if (!list) return <AccountReadError />;
            const supportId = "1530378233579704370";
            const supportOwner = list.some(g => g.id === supportId)
              && (await fetchTeamAccess(userId, true).catch(() => null))?.is_owner === true;
            return <AIConnect userId={userId} guilds={list.filter(g => g.id !== supportId || supportOwner)} />;
          })}</Suspense>,
          support: <AccountSupportPanel userId={userId} />,
          bewerbungen: <AccountApplicationsPanel userId={userId} />,
          sicherheit: <AccountSecurityPanel userId={userId} />,
          datenschutz: <AccountPrivacyPanel userId={userId} />,
          gefahrenbereich: <Suspense fallback={<Loading />}>{profile.then(user =>
            <AccountDangerZone userId={userId} username={user?.username || fallback} />)}</Suspense>,
        }}
      />
    </main>
  );
}
