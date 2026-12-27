import { getServerSession } from "next-auth/next";
import { AIConnect } from "@/components/ai-connect";
import { AccountApplicationsPanel } from "@/components/account-applications-panel";
import { AccountDangerZone } from "@/components/account-danger-zone";
import { AccountLoginGate } from "@/components/account-login-gate";
import { AccountHeader, AccountOverview, type AccountStats } from "@/components/account-overview";
import { AccountPreferencesPanel } from "@/components/account-preferences-panel";
import { AccountPremiumPanel, type PremiumView } from "@/components/account-premium-panel";
import { AccountPrivacyPanel } from "@/components/account-privacy-panel";
import { AccountSecurityPanel } from "@/components/account-security-panel";
import { AccountSupportPanel } from "@/components/account-support-panel";
import { AccountWorkspace } from "@/components/account-workspace";
import { CloudySettings } from "@/components/cloudy/cloudy-settings";
import { api } from "@/lib/api";
import { fetchTeamAccess } from "@/lib/guild-auth";
import { authOptions } from "@/lib/auth";
import { getDiscordAccessToken } from "@/lib/server-discord-token";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MANAGE_GUILD = BigInt(0x20);
const ADMINISTRATOR = BigInt(0x8);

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

export default async function AccountPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return <AccountLoginGate />;

  const userId = session.user.id;
  let discordUser: any = null;
  let aiGuilds: {id:string;name:string}[] = [];
  // null means unknown; an outage must not look like "0 servers".
  let manageableGuilds: any[] | null = null;
  let connectedGuilds: number | null = null;
  let stats: Awaited<ReturnType<typeof api.getMyAccountStats>> | null = null;
  let premium: any = null;

  const accessToken = await getDiscordAccessToken(session);
  const discordHeaders = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;

  await Promise.all([
    (async () => {
      if (!discordHeaders) return;
      try {
        const response = await fetch("https://discord.com/api/users/@me", { headers: discordHeaders, cache: "no-store" });
        if (response.ok) discordUser = await response.json();
      } catch { /* profile falls back to the verified session */ }
    })(),
    (async () => {
      if (!discordHeaders) return;
      try {
        const [discordResponse, botGuilds] = await Promise.all([
          fetch("https://discord.com/api/users/@me/guilds?with_counts=true", { headers: discordHeaders, cache: "no-store" }),
          api.listGuilds().catch(() => null),
        ]);
        if (!discordResponse.ok) return;
        const guilds = await discordResponse.json();
        const manageable: any[] = guilds.filter((guild: any) => {
          try {
            const permissions = BigInt(guild.permissions);
            return guild.owner === true || (permissions & ADMINISTRATOR) === ADMINISTRATOR || (permissions & MANAGE_GUILD) === MANAGE_GUILD;
          } catch { return guild.owner === true; }
        });
        manageableGuilds = manageable;
        if (!botGuilds) return;
        const installed = new Set((botGuilds as any[]).map(guild => String(guild.id)));
        const supportId = "1530378233579704370";
        const candidates = manageable.filter(g => installed.has(String(g.id)));
        const supportOwner = candidates.some(g => String(g.id) === supportId)
          && (await fetchTeamAccess(userId, true))?.is_owner === true;
        aiGuilds = candidates
          .filter(g => String(g.id) !== supportId || supportOwner)
          .map(g => ({id:String(g.id),name:String(g.name)}));
        connectedGuilds = manageable.filter(guild => installed.has(String(guild.id))).length;
      } catch { /* real values remain unavailable rather than being invented */ }
    })(),
    api.getMyAccountStats(userId).then(value => { stats = value; }).catch(() => {}),
    api.getMyPremium(userId).then(value => { premium = value?.premium ?? null; }).catch(() => {}),
  ]);


  const name = discordUser?.global_name || session.user.name || discordUser?.username || "Discord";
  const username = discordUser?.username || session.user.name || name;
  const plan = premiumView(premium, manageableGuilds as any[] | null);
  const level = (stats as AccountStats | null)?.highest_level;

  return (
    <main className="ct-account" data-page-layout="account" data-no-translate>
      <AccountWorkspace
        header={<AccountHeader name={name} username={username} image={session.user.image} />}
        values={{
          profil: level ? [`Level ${level}`, `Level ${level}`] : undefined,
          premium: !plan ? undefined : !plan.active ? ["Free", "Free"] : plan.lifetime ? ["Dauerhaft", "Lifetime"]
            : [`${plan.daysLeft} Tage`, `${plan.daysLeft} days`],
        }}
        panels={{
          profil: <AccountOverview userId={userId} stats={stats} manageable={(manageableGuilds as any[] | null)?.length ?? null} connected={connectedGuilds} createdAt={discordCreatedAt(userId)} />,
          premium: <AccountPremiumPanel premium={plan} />,
          einstellungen: <AccountPreferencesPanel userId={userId} />,
          cloudy: <CloudySettings />,
          "ki-verbinden": <AIConnect guilds={aiGuilds} />,
          support: <AccountSupportPanel userId={userId} />,
          bewerbungen: <AccountApplicationsPanel userId={userId} />,
          sicherheit: <AccountSecurityPanel userId={userId} />,
          datenschutz: <AccountPrivacyPanel userId={userId} />,
          gefahrenbereich: <AccountDangerZone userId={userId} username={username} />,
        }}
      />
    </main>
  );
}
