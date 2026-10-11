import { BRAND } from "@/lib/brand";

/** Generic public copy only, including for authenticated pages. */
export const LINK_PREVIEW_VERSION = "20261011d";

export type LinkPreviewPage = {
  slug: string;
  path: string;
  label: string;
  title: string;
  description: string;
  highlights: string[];
  action: string;
  actionPath?: string;
  protected?: boolean;
};

export const LINK_PREVIEW_PAGES: LinkPreviewPage[] = [
  {
    slug: "home",
    path: "/",
    label: "Discord-Bot",
    title: `${BRAND} für deinen Discord-Server`,
    description:
      "Tickets, Moderation, Automatisierung und Community-Funktionen. Verwalte deinen Discord-Server mit CloudTIX und dem Web-Dashboard.",
    highlights: ["Tickets & Moderation", "Web-Dashboard", "Community"],
    action: "Dashboard öffnen",
    actionPath: "/dashboard",
  },
  {
    slug: "ideas",
    path: "/ideas",
    label: "Ideen",
    title: `${BRAND} Ideen und Vorschläge`,
    description:
      "Teile Vorschläge für CloudTIX, entdecke Ideen der Community und stimme für neue Funktionen ab.",
    highlights: ["Vorschläge", "Abstimmungen", "Community"],
    action: "Ideen ansehen",
  },
  {
    slug: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    title: `${BRAND} Dashboard`,
    description:
      "Deine zentrale Übersicht für Discord-Server und Bot-Funktionen. Melde dich mit Discord an, um deine Server zu verwalten.",
    highlights: ["Server verwalten", "Bot-Funktionen", "Discord-Anmeldung"],
    action: "Dashboard öffnen",
    protected: true,
  },
  {
    slug: "commands",
    path: "/commands",
    label: "Befehle",
    title: `${BRAND} Befehlsübersicht`,
    description:
      "Finde CloudTIX-Befehle nach Kategorie und Stichwort. Entdecke Slash-Befehle, Beschreibungen und die Nutzung der Befehle.",
    highlights: ["Slash-Befehle", "Kategorien", "Suche"],
    action: "Befehle ansehen",
  },
  {
    slug: "premium",
    path: "/premium",
    label: "Premium",
    title: `${BRAND} Premium für deine Server`,
    description:
      "Mehr Funktionen und höhere Limits für drei Discord-Server. 30 Tage, ein Jahr oder Lifetime – ohne automatische Verlängerung.",
    highlights: ["3 Serverplätze", "30 Tage · 1 Jahr · Lifetime"],
    action: "Dashboard öffnen",
    actionPath: "/dashboard",
  },
  {
    slug: "docs",
    path: "/docs",
    label: "Dokumentation",
    title: `${BRAND} Dokumentation`,
    description:
      "Lerne CloudTIX kennen: Einrichtung, Dashboard-Bereiche, Bot-Befehle und die benötigten Discord-Rechte verständlich erklärt.",
    highlights: ["Einrichtung", "Dashboard-Hilfe", "Discord-Rechte"],
    action: "Dokumentation öffnen",
  },
  {
    slug: "status",
    path: "/status",
    label: "Status",
    title: `${BRAND} Systemstatus`,
    description:
      "Sieh den aktuellen Zustand von CloudTIX und den Verlauf der Verfügbarkeit. Die Statusseite wird von einem unabhängigen Wächter aktualisiert.",
    highlights: ["Verfügbarkeit", "Statusverlauf", "Unabhängiger Wächter"],
    action: "Status ansehen",
  },
  {
    slug: "team",
    path: "/team",
    label: "Team",
    title: `Das Team hinter ${BRAND}`,
    description:
      "Lerne die Menschen hinter CloudTIX kennen. Entdecke ihre Aufgaben und erfahre, wie du selbst im Team mitwirken kannst.",
    highlights: ["Unser Team", "Aufgaben", "Mitwirken"],
    action: "Team kennenlernen",
  },
  {
    slug: "team-apply",
    path: "/team/apply",
    label: "Team-Bewerbung",
    title: `Bewirb dich beim ${BRAND}-Team`,
    description:
      "Wähle eine offene Teamrolle und bewirb dich über die Website. Nach der Discord-Anmeldung kannst du deine Antworten und den Bewerbungsstand verwalten.",
    highlights: ["Offene Rollen", "Bewerbung", "Bewerbungsstand"],
    action: "Zur Bewerbung",
    protected: true,
  },
  {
    slug: "servers",
    path: "/dashboard/guilds",
    label: "Serverübersicht",
    title: `${BRAND} – deine Discord-Server`,
    description:
      "Wähle einen Discord-Server, den du verwalten darfst. Öffne seine CloudTIX-Einstellungen oder füge den Bot einem weiteren Server hinzu.",
    highlights: ["Server auswählen", "Einstellungen", "Bot hinzufügen"],
    action: "Serverübersicht öffnen",
    protected: true,
  },
  {
    slug: "premium-manage",
    path: "/dashboard/premium",
    label: "Premiumverwaltung",
    title: `${BRAND} Premium verwalten`,
    description:
      "Verwalte dein Premium-Konto, deine drei Serverplätze und Kaufanfragen. Dieser Bereich ist nach der Discord-Anmeldung erreichbar.",
    highlights: ["Premium-Konto", "Serverplätze", "Kaufanfragen"],
    action: "Premium verwalten",
    protected: true,
  },
  {
    slug: "beta",
    path: "/dashboard/premium/beta",
    label: "Beta-Bewerbung",
    title: `${BRAND} Beta-Bewerbung`,
    description:
      "Bewirb dich als Beta-Tester für CloudTIX. Beantworte nach der Discord-Anmeldung die Fragen im Bewerbungsformular.",
    highlights: ["Beta-Tester", "Bewerbungsformular", "Discord-Anmeldung"],
    action: "Zur Beta-Bewerbung",
    protected: true,
  },
  {
    slug: "account",
    path: "/konto",
    label: "Dein Konto",
    title: `Dein ${BRAND}-Konto`,
    description:
      "Öffne deinen persönlichen CloudTIX-Kontobereich. Melde dich mit Discord an, um deine Kontoübersicht zu sehen.",
    highlights: ["Kontoübersicht", "Discord-Anmeldung"],
    action: "Konto öffnen",
    protected: true,
  },
  {
    slug: "new-idea",
    path: "/ideas/new",
    label: "Idee einreichen",
    title: `Eine Idee für ${BRAND} einreichen`,
    description:
      "Du hast einen Verbesserungsvorschlag? Melde dich mit Discord an und teile deine Idee für CloudTIX mit der Community.",
    highlights: ["Verbesserungen", "Neue Funktionen", "Community"],
    action: "Idee einreichen",
    protected: true,
  },
  {
    slug: "my-ideas",
    path: "/ideas/me",
    label: "Meine Ideen",
    title: `Deine Ideen für ${BRAND}`,
    description:
      "Behalte deine eingereichten Vorschläge für CloudTIX im Blick. Deine persönliche Ideenübersicht ist nach der Discord-Anmeldung erreichbar.",
    highlights: ["Deine Vorschläge", "Ideenübersicht", "Discord-Anmeldung"],
    action: "Meine Ideen öffnen",
    protected: true,
  },
  {
    slug: "login",
    path: "/auth/login",
    label: "Anmelden",
    title: `Bei ${BRAND} anmelden`,
    description:
      "Melde dich mit deinem Discord-Konto bei CloudTIX an. Danach kannst du deine Server verwalten und die Kontofunktionen nutzen.",
    highlights: ["Discord-Anmeldung", "Server verwalten", "Kontofunktionen"],
    action: "Zur Anmeldung",
  },
  {
    slug: "imprint",
    path: "/imprint",
    label: "Impressum",
    title: `${BRAND} Impressum`,
    description:
      "Anbieterinformationen, Kontaktmöglichkeiten und rechtliche Angaben zu CloudTIX.",
    highlights: ["Anbieterinformationen", "Kontakt", "Rechtliche Angaben"],
    action: "Impressum öffnen",
  },
  {
    slug: "privacy",
    path: "/privacy",
    label: "Datenschutz",
    title: `${BRAND} Datenschutz`,
    description:
      "Erfahre, welche Daten CloudTIX verarbeitet, wofür sie genutzt werden und welche Rechte du als Nutzer hast.",
    highlights: ["Datenverarbeitung", "Datennutzung", "Deine Rechte"],
    action: "Datenschutz lesen",
  },
  {
    slug: "terms",
    path: "/terms",
    label: "Nutzungsbedingungen",
    title: `${BRAND} Nutzungsbedingungen`,
    description:
      "Die Bedingungen für die Nutzung von CloudTIX, dem Discord-Bot und dem Web-Dashboard.",
    highlights: ["Discord-Bot", "Web-Dashboard", "Nutzungsregeln"],
    action: "Bedingungen lesen",
  },
  {
    slug: "honeypot",
    path: "/honeypot/stats",
    label: "Honeypot-Statistik",
    title: `${BRAND} Honeypot-Statistik`,
    description:
      "Entdecke die öffentliche Statistik zur Honeypot-Moderation von CloudTIX und den dazugehörigen Serverwerten.",
    highlights: ["Honeypot", "Moderationsstatistik", "Serverwerte"],
    action: "Statistik ansehen",
  },
];

export function previewBySlug(slug: string): LinkPreviewPage | undefined {
  return LINK_PREVIEW_PAGES.find((page) => page.slug === slug);
}

export function previewByPath(path: string): LinkPreviewPage | undefined {
  const normalized = path.replace(/\/$/, "") || "/";
  return LINK_PREVIEW_PAGES.find((page) => page.path === normalized);
}

export function previewImagePath(page: LinkPreviewPage): string {
  return page.slug === "premium"
    ? `/premium/opengraph-image?v=${LINK_PREVIEW_VERSION}`
    : `/link-preview/${page.slug}/image?v=${LINK_PREVIEW_VERSION}`;
}
