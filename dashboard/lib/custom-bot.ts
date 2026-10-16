export type CustomBotStatus = {
  allowed: boolean;
  guild_id?: string;
  user_id?: string;
  application_id?: string | null;
  bot_name?: string | null;
  status?: string;
  detail?: string;
  has_token?: boolean;
  custom_active?: boolean;
  hosting_configured?: boolean;
  hosting_error?: "api_key_missing" | "encryption_key_missing" | "encryption_key_too_short" | null;
  hosting_key_source?: string | null;
  installation_stage?: number;
  error_code?: string;
  retry_at?: number;
  panel_report?: string;
};
