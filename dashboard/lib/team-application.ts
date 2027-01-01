export interface ApplyRole {
  key: string;
  label: string;
  short: string;
  questions: number;
  question_list: string[];
  open: boolean;
}
export interface ApplyLimits { min: number; max: number }
export type ApplicationStatus = "open" | "accepted" | "denied" | "withdrawn";
export interface TeamApplication {
  ticket: string;
  role_key: string;
  role_label: string;
  status: ApplicationStatus;
  reason: string;
  questions: string[];
  answers: string[];
  created_at: number;
  updated_at: number;
  decided_at: number;
}
/** Question index, or the final check before sending. */
export type ApplyStep = number | "review";

/** Every role has its own time of day. The pictures are shared with the server list. */
export const ROLE_SKIES = ["evening", "morning", "day", "night"] as const;
export type RoleSky = (typeof ROLE_SKIES)[number];
const SKY_BY_ROLE: Record<string, RoleSky> = { content: "evening", designer: "morning", moderator: "day", tester: "night" };
export function roleSky(key: string, index = 0): RoleSky {
  return Object.hasOwn(SKY_BY_ROLE, key) ? SKY_BY_ROLE[key] : ROLE_SKIES[Math.max(0, index) % ROLE_SKIES.length];
}

/** The bot counts characters, not UTF-16 units: one emoji is one character. */
export function answerLength(value: string): number {
  return [...value.trim()].length;
}
export function answered(value: string | undefined, limits: ApplyLimits): boolean {
  return answerLength(value || "") >= limits.min;
}
export function firstMissing(answers: string[], limits: ApplyLimits): number {
  return answers.findIndex((value) => !answered(value, limits));
}

/** `?rolle=tester&frage=3` or `&frage=pruefen`, so Back and reload keep the place. */
export function readPlace(search: string): { role: string; step: ApplyStep | null } {
  const params = new URLSearchParams(search);
  const step = params.get("frage");
  return {
    role: params.get("rolle") || "",
    step: step === "pruefen" ? "review" : step && /^[1-9]\d?$/.test(step) ? Number(step) - 1 : null,
  };
}
export function writePlace(href: string, role: string, step: ApplyStep | null): string {
  const url = new URL(href);
  if (role) url.searchParams.set("rolle", role); else url.searchParams.delete("rolle");
  if (role && step !== null) url.searchParams.set("frage", step === "review" ? "pruefen" : String(step + 1));
  else url.searchParams.delete("frage");
  return url.pathname + url.search + url.hash;
}
export function clampStep(step: ApplyStep | null, count: number): ApplyStep | null {
  return typeof step === "number" ? Math.min(Math.max(step, 0), Math.max(0, count - 1)) : step;
}

export function applicationDraftKey(userId: string, role: string) {
  return `cloudtix-application:${encodeURIComponent(userId)}:${encodeURIComponent(role)}`;
}
type DraftStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** A missing, old or broken draft is an empty draft. */
export function readDraft(storage: DraftStorage, userId: string, role: ApplyRole): string[] {
  const empty: string[] = role.question_list.map(() => "");
  try {
    const saved = JSON.parse(storage.getItem(applicationDraftKey(userId, role.key)) || "null");
    return Array.isArray(saved) && saved.length === empty.length
      ? saved.map((value) => (typeof value === "string" ? value : ""))
      : empty;
  } catch {
    return empty;
  }
}
/** Returns false when this browser refuses to store anything. */
export function writeDraft(storage: DraftStorage, userId: string, role: string, answers: string[]): boolean {
  try {
    const key = applicationDraftKey(userId, role);
    if (answers.some((value) => value.trim())) storage.setItem(key, JSON.stringify(answers));
    else storage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
/** One application per person: after sending, drafts for the other roles are obsolete too. */
export function clearDrafts(storage: DraftStorage, userId: string, roles: string[]): void {
  for (const role of roles) {
    try { storage.removeItem(applicationDraftKey(userId, role)); } catch { /* nothing to clear */ }
  }
}

/** Applicants see the decision, not which staff account made it. */
export function ownApplicationView<T>(body: T): T {
  if (!body || typeof body !== "object" || Array.isArray(body)) return body;
  const view = { ...(body as Record<string, unknown>) };
  for (const key of ["decided_by", "decided_by_name", "granted_role_id"]) delete view[key];
  for (const key of ["application", "detail"]) if (view[key]) view[key] = ownApplicationView(view[key]);
  return view as T;
}
