export type VoiceStatsPeriod = "day" | "week" | "month" | "year" | "custom";

type Ranking = { id: string; ms: number; sessions: number };
export type VoiceStatsChannel = Ranking & { name: string | null };
export type VoiceStatsMember = { id: string; name: string; username: string; missing: boolean };

export type VoiceStats = {
  total_ms: number;
  session_count: number;
  longest_ms: number;
  unique_members: number;
  live_count: number;
  peak: number;
  peak_at: number | null;
  start_ms: number;
  end_ms: number;
  step_ms: number;
  trend: { at: number; ms: number }[];
  channels: VoiceStatsChannel[];
  members: (Ranking & VoiceStatsMember)[];
  member_count: number;
  member: VoiceStatsMember | null;
  tracking_channels: { id: string; name: string }[];
  recent: { channel_id: string; channel_name: string | null; start_ms: number; end_ms: number; ms: number }[];
};
