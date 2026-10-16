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
  panel_report?: string;
};
