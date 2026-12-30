/** Daten der Beta Ticket-KI, wie sie bot/api/routes/support_ai.py liefert. */
export type SupportAiSettings = {
  enabled: boolean; answer_opening: boolean; read_images: boolean; send_guides: boolean; category_ids: number[];
  support_info: boolean; info_channel_id: string; ping_team: boolean; ask_rating: boolean;
  auto_close: boolean; auto_close_hours: number; max_answers: number; hourly_limit: number; updated_at?: number;
};
export type KnowledgeVersion = {
  version: string; date: string; entries: number; added: number; changed: number; removed: number;
  stale: string[]; kinds: Record<string, number>; position: number;
};
export type SupportAiOverview = {
  can_manage: boolean; settings: SupportAiSettings; limits: Record<"auto_close_hours" | "max_answers" | "hourly_limit", [number, number]>;
  status: { state: "on" | "off" | "problem"; problems: string[]; configured: boolean; available: boolean; last_error: string; model: string; vision_model: string };
  knowledge: { active: KnowledgeVersion | null; versions: KnowledgeVersion[]; pinned: boolean };
  statistics: {
    days: number; answers: number; cached: number; opened: number; solved: number; escalated: number; errors: number; images: number; guides: number; off_topic: number;
    ratings: number; rating: number | null; median_ms: number | null; daily: { day: string; answers: number; escalated: number; solved: number }[];
    reasons: { reason: string; count: number }[]; last: { kind: string; at: number; detail: string } | null;
  };
  categories: { id: number; name: string }[]; channels: { id: string; name: string }[]; guides: { available: number; stale: number };
};
export type SupportAiTrial = {
  action: "answer" | "clarify" | "escalate" | "solved" | "off_topic" | "smalltalk"; text: string; language: string; reason: string;
  guides: { id: string; caption: string }[]; sources: { id: string; title: string; stale: boolean }[]; confidence: number; cached: boolean; model: boolean; milliseconds: number;
};
export type SupportAiTicket = {
  channel_id: string; channel_name: string; ticket_number: number; category: string; language: string; status: "active" | "ask" | "solved" | "escalated" | "human";
  opened_at: number; updated_at: number; answers: number; server_id: string; rating: number; closed_at: number; user: string; reason: string;
};
export type SupportServer = { id: string; name: string; icon: string; members: number; authority_label: string; owner: boolean; administrator: boolean; permissions: string[] };
export type SupportCause = { severity: "critical" | "high" | "medium" | "low"; area: string; problem: string; solution: string };
export type SupportSnapshot = {
  user: { id: string; name: string; display_name: string; avatar: string; created_at: number; joined_at: number; present: boolean };
  servers: SupportServer[]; server_id: string; collected_at: number;
  server: null | {
    id: string; name: string; icon: string; bot_ready: boolean; bot_administrator: boolean; bot_missing: string[]; roles_above_bot: number; premium: boolean; prefix: string; deep: boolean;
    modules: { key: string; name: string; enabled: boolean; configured: boolean | null; missing: string[]; path: string }[]; causes: SupportCause[];
  };
  dashboard: null | { level: string; areas: string[]; restricted: string[] };
};
export type SupportAiTicketDetail = {
  ticket: Omit<SupportAiTicket, "user" | "reason" | "server_id"> & { summary: string; snapshot_at: number; url: string };
  snapshot: SupportSnapshot | null;
  escalation: null | { reason_label: string; problem: string; tried: string[]; errors: string[]; cause: string; outcome: string; screenshots: number; at: number };
  messages: { id: string; role: "user" | "ai" | "bot" | "team"; author: string; text: string; attachments: number; at: number }[];
  messages_complete: boolean;
};
