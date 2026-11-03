export interface NicknameSettings { enabled:boolean; channel_id:string|null; show_list:boolean }
export interface NicknameLink { user_id:string; discord_name:string; roblox_id:string; name:string; display_name:string; updated_at:number }
export interface NicknamesOverview {
  free:boolean; module_enabled:boolean; settings:NicknameSettings;
  panel:{channel_id:string;panel_id:string|null;list_id:string|null;error:string}|null;
  channels:{id:string;name:string}[];
  records:{items:NicknameLink[];total:number;page:number;pages:number};
}
