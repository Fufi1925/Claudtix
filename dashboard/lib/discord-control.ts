export type DiscordControlSettings = {
  enabled: boolean;
  channel_id: string | null;
  team_role_ids: string[];
  sticky_title: string;
  sticky_text: string;
  review_title: string;
  review_text: string;
  reaction_emoji_id: string | null;
};

type Option = { id: string; name: string };
export type DiscordControlOverview = {
  settings: DiscordControlSettings;
  warning: string;
  channels: Option[];
  roles: Option[];
  emojis: Option[];
};
