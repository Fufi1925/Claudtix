const accountPermissionDe = "Dein angemeldetes Konto benötigt Zugriff auf das Dashboard dieses Servers. Lass dir den Server-Dashboard-Zugang freigeben; zusätzliche Discord-Verwaltungsrechte sind dann nicht nötig.";
const accountPermissionEn = "Your signed-in account needs access to this server's dashboard. Ask for server dashboard access; additional Discord management permissions are then unnecessary.";
const permissionErrors = new Set([
  accountPermissionDe, accountPermissionEn,
  "Manage Server permission is required.",
  "Server permission is required. verwalten",
  "Du benötigst die Berechtigung „Server verwalten“.",
]);

/** Keep old/new bot releases understandable without translating individual words. */
export function absenceErrorMessage(error: unknown, language: string): string {
  const message = error instanceof Error ? error.message : String(error);
  const raw = error instanceof Error && "rawDetail" in error && typeof error.rawDetail === "string" ? error.rawDetail : message;
  if (permissionErrors.has(raw)) return language === "de" ? accountPermissionDe : accountPermissionEn;
  return message;
}

export type AbsenceSettings = {
  enabled: boolean; channel_id: string | null; ask_reason: boolean; ask_duration: boolean;
  absent_role_id?: string | null; sync_shifts?: boolean; log_in_chat: boolean; show_banner: boolean; panel_title: string; panel_text: string;
};
export type AbsenceEntry = {
  id: string; guild_id: string; user_id: string; user_name: string; reason: string;
  started_at: number; ends_at: number | null; ended_at: number | null;
  is_special?: boolean;
  state: "active" | "returned" | "expired"; display_state?: "active" | "returned" | "expired";
};
export type AbsenceOverview = {
  special_supported?: boolean; special_settings?: SpecialAbsenceSettings;
  settings: AbsenceSettings; chat_log_customizable:boolean; chat_log_effective:boolean; banner_customizable: boolean; banner_effective: boolean;
  roles?: {id: string; name: string}[]; role_status?: {pending:number;errors:string[]};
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

export type SpecialAbsenceSettings = {enabled:boolean;threshold_days:number;channel_id:string|null;reviewer_role_ids:string[];allow_self_approval:boolean;require_rejection_reason:boolean;request_title:string;request_text:string};
export type SpecialAbsenceRequest = {id:string;guild_id:string;user_id:string;user_name:string;reason:string;seconds:number|null;threshold_days:number;status:"pending"|"approved"|"rejected";created_at:number;decided_at:number|null;decided_by:string|null;decision_note:string;entry_id:string|null;channel_id:string;channel_message_id:string|null;dm_state:string;channel_state:string;ping_state:string;dm_detail:string;channel_detail:string};
export type SpecialAbsenceOverview = {settings:SpecialAbsenceSettings;requests:SpecialAbsenceRequest[];pending_count:number;channels:{id:string;name:string}[];roles:{id:string;name:string}[];normal_channel_id:string|null;guild_name:string};
