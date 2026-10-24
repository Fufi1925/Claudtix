export type AbsenceSettings = {
  enabled: boolean; channel_id: string | null; ask_reason: boolean; ask_duration: boolean;
  log_in_chat: boolean; show_banner: boolean; panel_title: string; panel_text: string;
};
export type AbsenceEntry = {
  id: string; guild_id: string; user_id: string; user_name: string; reason: string;
  started_at: number; ends_at: number | null; ended_at: number | null;
  state: "active" | "returned" | "expired"; display_state?: "active" | "returned" | "expired";
};
export type AbsenceOverview = {
  settings: AbsenceSettings; chat_log_customizable:boolean; chat_log_effective:boolean; banner_customizable: boolean; banner_effective: boolean;
  channels: {id: string; name: string}[]; guild_name: string; language: "en" | "de";
  entries: AbsenceEntry[]; entries_total: number; active: AbsenceEntry[];
  stats: {total: number; users: number; active: number; started_7d: number; returned: number; expired: number};
  users: {user_id: string; count: number; last_at: number}[];
  audit: {id: number; entry_id: string | null; user_id: string | null; actor_id: string; action: string; created_at: number}[];
  audit_total: number;
  delivery: {id: string; entry_id: string; user_id: string; event: string; status: string; detail: string; created_at: number}[];
  chat_delivery?: {entry_id:string;user_id:string;channel_id:string;message_id:string|null;status:string;detail:string;created_at:number}[];
  panel: {channel_id: string | null; message_id: string | null; status: string} | null;
  members: Record<string, {name: string}>; server_time: number;
};
