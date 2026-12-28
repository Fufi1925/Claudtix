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
export const FEEDBACK_STATES: Record<string, { label: string }> =
  {
    open: { label: "Offen" },
    confirmed: { label: "Bestätigt" },
    in_progress: {
      label: "In Arbeit",
    },
    done: { label: "Erledigt" },
    rejected: { label: "Abgelehnt" },
    duplicate: { label: "Duplikat" },
  };
export const FEEDBACK_PRIORITIES: Record<string, string> = {
  low: "Kleine Einschränkung",
  normal: "Normal",
  high: "Stört die Nutzung",
  critical: "Nicht nutzbar",
};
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
