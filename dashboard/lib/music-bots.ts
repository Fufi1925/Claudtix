export type MusicBotEntry = {
  application_id: string;
  bot_name: string;
  enabled: boolean;
  prefix: string;
  invite_url: string;
  status: "online" | "starting" | "disabled" | "error" | "restart_required";
  error_code?: string;
  retry_at?: number;
  guild_count?: number;
  players?: number;
  lavalink_ready?: boolean;
};
export type MusicBotList = {
  entries: MusicBotEntry[];
  limit: number;
  prefix: string;
  manager_ready: boolean;
  hosting: { hosting_configured: boolean; hosting_error?: string };
};
