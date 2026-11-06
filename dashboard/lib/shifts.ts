export type ShiftEntry = {
  id: number; started_at: number; ended_at: number | null;
  active_seconds: number; pause_seconds: number; elapsed_seconds: number;
};
export type ShiftWeek = {
  start: string; end: string; started_at: number; ends_at: number; archived: boolean; closed_at: number | null;
  active_seconds: number; pause_seconds: number; completed_count: number; session_count: number;
  days: { date: string; active_seconds: number; pause_seconds: number }[];
};
export type ShiftStatistics = {
  user_id: string; name: string; guild: { id: string; name: string }; as_of: number; timezone: string;
  can_manage: boolean; can_start: boolean; module_enabled: boolean;
  total_active_seconds: number; total_pause_seconds: number; completed_count: number;
  current: (ShiftEntry & { status: "on" | "paused"; absence_id?: string | null; paused_at: number | null; current_pause_seconds: number }) | null;
  week: ShiftWeek; archives: { start: string; end: string; closed_at: number }[];
  history: ShiftEntry[]; page: number; history_count: number;
};
export type ShiftTeam = {
  start: string; end: string; archived: boolean; as_of: number; members_complete: boolean;
  members: { user_id: string; name: string; active_seconds: number; pause_seconds: number; completed_count: number; session_count: number }[];
};
