import type { WorkspaceNavigationGroup } from "@/components/dashboard/workspace-navigation";

type Destination = WorkspaceNavigationGroup["items"][number];

/**
 * Die vier Bereiche der Seitenleiste. Häufige Seiten stehen immer da, der Rest
 * klappt unter „Mehr“ auf. Neue Gruppen ohne Zuordnung landen unter „Allgemein“,
 * damit keine Seite verschwindet.
 */
export const WORKSPACE_AREAS = [
  {
    id: "general", name: "Allgemein",
    groups: ["Server", "Statistik & Logs", "Werkzeuge", "Vorlagen"],
    featured: ["setup", "settings", "design", "premium", "server-stats"],
  },
  {
    id: "security", name: "Sicherheit",
    groups: ["Sicherheit", "Moderation"],
    featured: ["automod", "antinuke", "verification", "logging", "honeypot"],
  },
  {
    id: "community", name: "Community",
    groups: ["Community", "Mitglieder", "Rollen", "Nachrichten"],
    featured: ["leveling", "giveaways", "counting", "welcome", "partnerships"],
  },
  {
    id: "support", name: "Support & Team",
    groups: ["Support", "Team", "Befehle & KI", "Voice & Musik", "Roblox & RP"],
    featured: ["tickets", "applications", "shifts", "music"],
  },
] as const;

export type WorkspaceArea = {
  id: string;
  name: string;
  featured: Destination[];
  more: WorkspaceNavigationGroup[];
};

export function workspaceAreas(groups: WorkspaceNavigationGroup[], root: string): WorkspaceArea[] {
  const featured: string[] = WORKSPACE_AREAS.flatMap((area) => area.featured.map((route) => `${root}/${route}`));
  const assigned = new Set<string>(WORKSPACE_AREAS.flatMap((area) => [...area.groups]));
  const links = groups.flatMap((group) => group.items);
  return WORKSPACE_AREAS.map((area, index) => ({
    id: area.id,
    name: area.name,
    featured: area.featured.flatMap((route) => links.filter((link) => link.href === `${root}/${route}`)),
    more: groups
      .filter((group) => (area.groups as readonly string[]).includes(group.name) || (index === 0 && !assigned.has(group.name)))
      .map((group) => ({ ...group, items: group.items.filter((link) => !featured.includes(link.href)) }))
      .filter((group) => group.items.length > 0),
  }));
}
