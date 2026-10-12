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

export async function teamProfile(
  id: string,
): Promise<{ name: string | null; avatar: string | null } | null> {
  const base =
    process.env.API_BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || 8080}/api/v1`;
  try {
    const response = await fetch(`${base}/bot/profiles?ids=${id}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: process.env.DASHBOARD_API_KEY
        ? { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY}` }
        : {},
    });
    if (!response.ok) return null;
    return (await response.json())?.profiles?.[id] || null;
  } catch {
    return null;
  }
}
export async function teamActivity(): Promise<Record<string, number>> {
  const base =
    process.env.API_BASE_URL ||
    `http://127.0.0.1:${process.env.PORT || 8080}/api/v1`;
  try {
    const response = await fetch(`${base}/bot/growth`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: process.env.DASHBOARD_API_KEY
        ? { Authorization: `Bearer ${process.env.DASHBOARD_API_KEY}` }
        : {},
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
