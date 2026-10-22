export type PartnershipSettings = {
  enabled: boolean;
  receive_requests: boolean;
  invite_url: string;
  description: string;
  channel_id: string | null;
};
export type PartnershipState = "pending" | "accepted" | "active" | "rejected" | "cancelled" | "ended";
export type PartnershipAction = "accept" | "reject" | "confirm" | "cancel" | "end";
export type Partnership = {
  id: string; source_id: string; target_id: string;
  source_name: string; target_name: string;
  source_invite: string; target_invite: string;
  state: PartnershipState; message: string;
  created_at: number; updated_at: number;
};
export type PartnershipOverview = {
  guild_id: string; settings: PartnershipSettings;
  incoming: Partnership[]; outgoing: Partnership[]; partners: Partnership[];
  incoming_total: number; outgoing_total: number; partners_total: number;
  attention: number;
  channels: {id: string; name: string}[];
  audit: {id: number; request_id: string | null; source_id: string; target_id: string; action: string; actor_id: string; created_at: number}[];
  audit_total: number;
  delivery: {id: string; request_id: string; event: string; destination: "owner" | "channel"; status: string; detail: string; created_at: number}[];
};
