import { websiteLocale } from "@/lib/i18n/locale";

export interface AdminServer {
  id: string;
  name: string;
  icon_url: string | null;
  banner_url?: string | null;
  description: string;
  owner_id: string;
  owner_name: string | null;
  owner_avatar: string | null;
  member_count: number;
  bot_count: number;
  human_count: number;
  bot_ratio: number;
  channel_count: number;
  text_channels?: number;
  voice_channels?: number;
  role_count: number;
  emoji_count?: number;
  boost_level: number;
  boost_count: number;
  created_at: number;
  joined_at: number;
  vanity_url: string;
  premium: boolean;
  blacklisted: boolean;
  unavailable?: boolean;
  verification_level?: string;
  shard_id?: number;
  large?: boolean;
  features?: string[];
  permissions: {
    known: boolean;
    administrator: boolean;
    missing: string[];
    highest_role_name?: string;
    top_role_position?: number;
  };
  staff?: Array<{
    user_id: string;
    name: string;
    display_name: string;
    avatar: string;
    is_owner: boolean;
    administrator: boolean;
    top_role: string;
  }>;
  staff_count?: number;
  cached_invite?: string | null;
}
export interface AdminServerRole {
  id: string;
  name: string;
  color: string;
  position: number;
  members: number;
  managed: boolean;
  administrator: boolean;
  assignable: boolean;
  hint: string;
}
export const SERVER_SORTS = [
  { value: "members", label: "Meiste Mitglieder" },
  { value: "name", label: "Name A–Z" },
  { value: "joined", label: "Zuletzt beigetreten" },
  { value: "created", label: "Neueste Server" },
  { value: "bots", label: "Höchster Bot-Anteil" },
  { value: "boosts", label: "Meiste Boosts" },
] as const;
export type ServerFilters = {
  sort: string;
  status: "all" | "issues" | "blacklisted" | "unknown" | "unavailable";
  premium: "all" | "premium" | "standard";
  size: "all" | "small" | "medium" | "large";
};
export const DEFAULT_SERVER_FILTERS: ServerFilters = {
  sort: "members",
  status: "all",
  premium: "all",
  size: "all",
};
export function serverHasIssues(server: AdminServer) {
  return (
    server.blacklisted ||
    server.unavailable ||
    !server.permissions.known ||
    server.permissions.missing.length > 0 ||
    (server.member_count > 20 && server.bot_ratio > 0.5)
  );
}
export function filterServers(
  servers: AdminServer[],
  query: string,
  filters: ServerFilters,
) {
  const normalize = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase();
  const needle = normalize(query.trim());
  return servers
    .filter((server) => {
      if (
        needle &&
        !normalize(
          `${server.name} ${server.id} ${server.owner_name || ""} ${server.owner_id}`,
        ).includes(needle)
      )
        return false;
      if (filters.status === "issues" && !serverHasIssues(server)) return false;
      if (filters.status === "blacklisted" && !server.blacklisted) return false;
      if (filters.status === "unknown" && server.permissions.known)
        return false;
      if (filters.status === "unavailable" && !server.unavailable) return false;
      if (
        (filters.premium === "premium" && !server.premium) ||
        (filters.premium === "standard" && server.premium)
      )
        return false;
      if (
        (filters.size === "small" && server.member_count >= 100) ||
        (filters.size === "medium" &&
          (server.member_count < 100 || server.member_count >= 1000)) ||
        (filters.size === "large" && server.member_count < 1000)
      )
        return false;
      return true;
    })
    .sort((a, b) => {
      const byName =
        a.name.localeCompare(b.name, websiteLocale(), {
          sensitivity: "base",
        }) || a.id.localeCompare(b.id);
      switch (filters.sort) {
        case "name":
          return byName;
        case "joined":
          return b.joined_at - a.joined_at || byName;
        case "created":
          return b.created_at - a.created_at || byName;
        case "bots":
          return b.bot_ratio - a.bot_ratio || byName;
        case "boosts":
          return b.boost_count - a.boost_count || byName;
        default:
          return b.member_count - a.member_count || byName;
      }
    });
}
export function serverNumber(value: number | undefined) {
  return value == null ? "—" : value.toLocaleString(websiteLocale());
}
export function serverDate(value: number) {
  if (!value || !Number.isFinite(value)) return "Unbekannt";
  let timeZone = "Europe/Berlin";
  try {
    timeZone = localStorage.getItem("account-timezone") || timeZone;
  } catch {}
  try {
    return new Date(value * 1000).toLocaleString(websiteLocale(), {
      dateStyle: "long",
      timeStyle: "short",
      timeZone,
    });
  } catch {
    return new Date(value * 1000).toLocaleString(websiteLocale(), {
      timeZone: "Europe/Berlin",
    });
  }
}
