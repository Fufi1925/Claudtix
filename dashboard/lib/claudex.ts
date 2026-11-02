export type ClaudexConfig = { enabled: boolean; channel_id: string | null; commands_enabled: boolean; history_pairs: number; personality_mode: "neutral" | "custom"; personality: string; deletion_ack: boolean; response_length: "short" | "normal"; stopped_reason: string };
export type CreditRequest = { id: string; guild_id: string; guild_name: string; requester: string; reason: string; feedback: string; requested: number; created_at: number; status: "pending" | "approved" | "rejected"; granted: number; grant_month: string | null; note: string };
export type Allowance = { total: number; used: number; reserved: number; remaining: number };
export type ClaudexState = { premium: boolean; config: ClaudexConfig; channels: { id: string; name: string }[]; usage: { month?: string; day?: string; bonus?: number; monthly: Allowance; daily: Allowance }; sources: { id: string; title: string; kind: string; characters: number }[]; requests: CreditRequest[]; provider_configured: boolean; module_enabled: boolean };

export type ClaudexDiagnostic = { ok: boolean; code: string; message: string; action?: string; http_status?: number | null; retry_after?: number | null; reference?: string; checked_at?: number; duration_ms?: number; answer?: string; guild_id?: string | null; credits_charged?: number };
export type ClaudexDiagnostics = { configured: boolean; recent: ClaudexDiagnostic[] };
