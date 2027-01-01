import { backendApiBaseUrl, backendFetch } from "@/lib/backend-url";
export type TeamMember = {
  id: string;
  name: string;
  role: string;
  description?: string;
  website?: string;
};
const DEFAULT_TEAM: TeamMember[] = [
  {
    id: "1303627964734246944",
    name: "Fufi",
    role: "Entwickler & Betrieb",
    description:
      "Baut und betreibt den Bot und das Dashboard. Kümmert sich um Updates, Störungen und den Support.",
  },
  {
    id: "1033826242270609449",
    name: "Vexo",
    role: "Entwickler · Template-Bot",
    description:
      "Von ihm stammt die ursprüngliche Idee zum Projekt. Entwickelt den Template-Bot mit den fertigen Server-Vorlagen.",
  },
];
export function publicTeam(): TeamMember[] {
  try {
    const value = JSON.parse(process.env.NEXT_PUBLIC_TEAM_JSON || "null");
    if (!Array.isArray(value) || !value.length) return DEFAULT_TEAM;
    const rows = value.filter(
      (member) =>
        member &&
        typeof member.id === "string" &&
        /^\d{15,22}$/.test(member.id) &&
        typeof member.name === "string" &&
        typeof member.role === "string",
    );
    return rows.length
      ? rows.map((member) => ({
          id: member.id,
          name: member.name.slice(0, 100),
          role: member.role.slice(0, 150),
          description:
            typeof member.description === "string"
              ? member.description
              : undefined,
          website:
            typeof member.website === "string" &&
            /^https?:\/\//.test(member.website)
              ? member.website
              : undefined,
        }))
      : DEFAULT_TEAM;
  } catch {
    return DEFAULT_TEAM;
  }
}

export type TeamProfiles = Record<string, { name: string | null; avatar: string | null }>;

const headers = (): Record<string, string> => process.env.DASHBOARD_API_KEY
  ? { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY}` }
  : {};

/** The bot answers for at most ten people at once. */
const PROFILE_BATCH = 10;

/**
 * Real Discord avatars. Display names there change often and may be a single dot,
 * so the page shows the name kept in the team list. Only the bot knows the avatar hash, so an
 * address cannot be built from the id. Without an answer the page shows initials.
 */
export async function teamProfiles(ids: string[]): Promise<TeamProfiles> {
  const batches = Array.from({ length: Math.ceil(ids.length / PROFILE_BATCH) }, (_, i) =>
    ids.slice(i * PROFILE_BATCH, (i + 1) * PROFILE_BATCH));
  const answers = await Promise.all(batches.map(async (batch): Promise<TeamProfiles> => {
    try {
      const response = await backendFetch(`${backendApiBaseUrl()}/bot/profiles?ids=${batch.join(",")}`, {
        cache: "no-store",
        signal: AbortSignal.timeout(4000),
        headers: headers(),
      });
      return response.ok ? (await response.json())?.profiles || {} : {};
    } catch {
      return {};
    }
  }));
  return Object.assign({}, ...answers);
}
export async function teamActivity(): Promise<Record<string, number>> {
  try {
    const response = await backendFetch(`${backendApiBaseUrl()}/bot/growth`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: headers(),
    });
    if (!response.ok) return {};
    const data = await response.json();
    return Object.fromEntries(
      (data.team || []).map((row: { id: string; actions: number }) => [
        row.id,
        row.actions,
      ]),
    );
  } catch {
    return {};
  }
}

export type OpenTeamRole = { key: string; label: string; short: string; questions: number };
/** Open roles come from the bot only. Without an answer there are none to show. */
export async function openTeamRoles(): Promise<OpenTeamRole[]> {
  try {
    const response = await backendFetch(`${backendApiBaseUrl()}/webapply/roles`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: headers(),
    });
    if (!response.ok) return [];
    const roles = (await response.json())?.roles;
    return Array.isArray(roles)
      ? roles.filter((role) => role?.open === true && typeof role.key === "string")
        .map(({ key, label, short, questions }) => ({ key, label, short, questions }))
      : [];
  } catch {
    return [];
  }
}
