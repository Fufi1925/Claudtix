export interface BetaServer { guild_id: string; name: string; premium: boolean; granted_at: number; granted_by: string }
export interface BetaServers { servers: BetaServer[]; applications: "coming_soon"; features: string[] }
export interface CaseSettings { enabled: boolean; channel_id: string | null; channel_mode: "combined" | "separate"; kick_channel_id: string | null; ban_channel_id: string | null; kicks: boolean; bans: boolean; dm_kick_text: string; dm_ban_text: string }
export interface GameCase {
  id: string; action: "kick" | "ban"; actor_id: string; actor_name: string; target_name: string;
  occurred_at: number; reason: string | null; duration_mode: "permanent" | "days" | null; duration_days: number | null;
  completed_at: number | null; panel_id: string | null; dm_state: string; delivery_error: string;
  source_channel: string; source_message: string;
}
export interface CaseOverview {
  approved: boolean; premium: boolean; eligible: boolean; rp_enabled: boolean; module_enabled: boolean;
  settings?: CaseSettings; channels?: { id: string; name: string }[]; records?: { items: GameCase[]; total: number };
}
