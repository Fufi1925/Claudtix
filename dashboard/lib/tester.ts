export const TESTER_CHANGELOG_PATH = "/dashboard/admin/tester/changelog";

export type ChangeEntry = {
  id: string;
  commit: string;
  at: number;
  summary: string;
  detail: string;
  scope: string;
  kind: string;
  kind_label: string;
  tone: string;
  breaking: boolean;
  path: string;
  body?: string;
  subject?: string;
  previous?: string | null;
  next?: string | null;
};
export type ChangeArchive = {
  entries: ChangeEntry[];
  total: number;
  offset: number;
  limit: number;
  has_more: boolean;
  commit: string;
  deployed_at: number;
  features: number;
  fixes: number;
};
export type TesterStatus = {
  tester: boolean;
  owner: boolean;
  premium_bypass: boolean;
  can_delete: boolean;
  role_label?: string;
};
export type FeedbackEntry = {
  id: number;
  user_id: string;
  user_name: string;
  kind: string;
  title: string;
  body: string;
  area: string;
  state: string;
  priority: string;
  assignee: string;
  duplicate_of: number | null;
  at: number;
  updated_at: number | null;
  votes: number;
  voted: boolean;
  closed: boolean;
  steps: string;
  expected: string;
  actual: string;
  environment: string;
  release_commit: string;
  screenshot_url: string;
  log?: {
    id: number;
    author: string;
    kind: string;
    text: string;
    at: number;
  }[];
};
export type FeedbackList = {
  entries: FeedbackEntry[];
  stats: Record<string, number>;
  scope: "all" | "own";
  total?: number;
};
export const FEEDBACK_STATES: Record<string, { label: string; color: string }> =
  {
    open: { label: "Offen", color: "bg-amber-400/10 text-amber-300" },
    confirmed: { label: "Bestätigt", color: "bg-sky-400/10 text-sky-300" },
    in_progress: {
      label: "In Arbeit",
      color: "bg-violet-400/10 text-violet-300",
    },
    done: { label: "Erledigt", color: "bg-emerald-400/10 text-emerald-300" },
    rejected: { label: "Abgelehnt", color: "bg-slate-400/10 text-slate-400" },
    duplicate: { label: "Duplikat", color: "bg-slate-400/10 text-slate-400" },
  };
export const FEEDBACK_PRIORITIES: Record<string, string> = {
  low: "Kleine Einschränkung",
  normal: "Normal",
  high: "Stört die Nutzung",
  critical: "Nicht nutzbar",
};
export const TESTER_CARD =
  "cloudtix-admin-card rounded-2xl border border-slate-800 bg-[#131318]";
export const TESTER_FIELD =
  "cloudtix-admin-field w-full rounded-xl border border-slate-700/70 bg-[#0e0e12] px-3.5 py-2.5 text-sm text-slate-100 outline-none focus:border-sky-400/60 disabled:opacity-50";
export const TESTER_BUTTON =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40";

export function changeHref(id: string) {
  return `${TESTER_CHANGELOG_PATH}/${id}`;
}
export function testerDate(at: number | null | undefined, locale = "de-DE") {
  return at
    ? new Date(at * 1000).toLocaleString(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short",
      })
    : "Keine Zeitangabe";
}
