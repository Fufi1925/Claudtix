export type RPSource = {
  channel_id:string;kind:"control"|"knowledge"|"logs";sender_ids:string[];sender_policy?:"ids"|"channel_webhooks";
  mapping:{action:string;author:string;target:string;event_map:Record<string,string>};
};
export type RPSettings = {
  enabled:boolean;team_role_ids:string[];query_channel_id:string|null;sources:RPSource[];
  use_shifts:boolean;use_absences:boolean;use_team_updates:boolean;
};
export type RPRecord = {
  user_id?:string;roblox_id?:string;name?:string;status?:string;channel_id?:string;message_id?:string;
  display_name?:string;submitted_display_name?:string;
  source_type?:"manual"|"control"|"nicknames";nickname_conflict?:boolean;
  at?:number;updated_at?:number;kind?:string;action?:string;actor_name?:string;target_name?:string;
  payload?:Record<string,unknown>;actor_id?:string;subject_id?:string;content?:string;
  claims?:{roblox_id:string;name:string;display_name?:string;submitted_display_name?:string;channel_id:string;message_id:string;at:number}[];
};
export type RPCursor = {channel_id:string;state:string;count:number;last_id:string|null;error:string;updated_at:number;
  name?:string;kind?:string;readable?:boolean;completed?:boolean;scan_id?:string;target_id?:string|null;
  started_at?:number;finished_at?:number;pages?:number;retry_at?:number;failures?:number};
export type RPScan = {state:string;total_sources:number;completed_sources:number;processed_messages:number;processed_batches:number;
  active_sources:number;paused_sources:number;failed_sources:number;started_at:number;finished_at:number;updated_at:number;can_start:boolean;blocked_reason:string;live_enabled:boolean};
export type RPOverview = {
  premium:boolean;language:"en"|"de";settings?:RPSettings;records?:{items:RPRecord[];total:number};
  cursors?:RPCursor[];scan?:RPScan;ai_configured?:boolean;channel_safe?:boolean;channel_problem?:string;source_warnings?:string[];
  channels?:{id:string;name:string}[];roles?:{id:string;name:string}[];
  automatic_sources?:{key:string;state:string;count:number;conflicts:number;checked_at:number;active:boolean;trusted:boolean;ownership_verified:boolean}[];
};
export type RPSamples = {samples:{message_id:string;sender_id:string;fields:{name:string;value:string}[];
  parsed:null|{kind:string;action:string;actor:null|{id:string;name:string};target:null|{id:string;name:string};external_state:string}}[]};
