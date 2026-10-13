export type DashboardBan = {
  reason: string;
  banned_at: number;
  expires_at: number;
  banned_by: string;
};
export type DashboardUser = {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar: string | null;
  sources: string[];
  is_owner: boolean;
  owner_kind: string | null;
  roles: { key: string; label: string; color: string }[];
  highest_rank: number;
  permission_count: number;
  guild_admin_of: {
    guild_id: string;
    guild_name: string;
    is_guild_owner: boolean;
    administrator: boolean;
    manage_guild?: boolean;
  }[];
  first_seen: number;
  last_seen: number;
  login_count: number;
  last_path?: string;
  banned: boolean;
  ban: DashboardBan | null;
};
export type DashboardLoginEvent = {
  id: number;
  device: string;
  device_class?: string;
  created_at: number;
  unusual: number;
  session_issued_at_ms?: number;
  entry_path?: string;
};
export type DashboardUserDetail = {
  user_id: string;
  username: string | null;
  display_name: string | null;
  avatar: string | null;
  is_owner: boolean;
  can_manage_owners: boolean;
  highest_rank: number;
  roles: {
    key: string;
    label: string;
    color: string;
    rank: number;
    guild_ids: string[];
    granted_by: string;
    granted_at: number;
    note: string;
  }[];
  permissions: string[];
  permission_count: number;
  login: {
    first_seen: number;
    last_seen: number;
    login_count: number;
    last_path: string;
  } | null;
  banned: boolean;
  ban: DashboardBan | null;
  guild_admin_of: DashboardUser["guild_admin_of"];
  reachable_guilds: { guild_id: string; guild_name: string; via: string }[];
  reachable_reason: string;
  sessions: DashboardLoginEvent[];
  session_history_limit: number;
  session_history_days: number;
  revoked_before_ms: number;
  global_revoked_before_ms: number;
  retrieved_at: number;
};
export function validDashboardUserId(value: string) {
  return (
    /^[1-9][0-9]{14,19}$/.test(value) &&
    BigInt(value) < BigInt("18446744073709551616")
  );
}
export function userDisplayName(user: {
  display_name: string | null;
  username: string | null;
  user_id: string;
}) {
  return user.display_name || user.username || user.user_id;
}
export function discordImage(value: string | null): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "cdn.discordapp.com" &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
