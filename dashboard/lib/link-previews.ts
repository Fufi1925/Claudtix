import { PUBLIC_FEATURES } from "@/lib/public-feature-content";

/** Titles and descriptions for search engines. The Discord card has its own text in link-preview-cards.ts.
 * Public descriptions only; never include account or private server data. */
export const LINK_PREVIEW_VERSION = "20261228tiles";

export type LinkPreviewPage = {
  slug: string;
  path: string;
  label: string;
  title: string;
  description: string;
  /** Color of the Discord card's edge, matching the first motif of the artwork. */
  accent: string;
  protected?: boolean;
  translations?: { en?: { title: string; description: string; label: string } };
  /** Reuse the artwork of another page. */
  imageSlug?: string;
};

export const LINK_PREVIEW_PAGES: LinkPreviewPage[] = [
  {
    slug: "features", path: "/features", label: "Funktionen",
    title: "CloudTIX Discord Bot: Funktionen & Einrichtung",
    description: "Entdecke CloudTIX für Discord: Tickets, Moderation, Teamverwaltung und Musik. Verständliche Anleitungen zur Einrichtung, mit Voraussetzungen und Grenzen.",
    translations: { en: { title: "CloudTIX Discord Bot: Features & Setup", description: "Explore CloudTIX for Discord: tickets, moderation, team management and music. Practical setup guides with requirements and limitations.", label: "Features" } },
    imageSlug: "home",
    accent: "#3b82f6",
  },
  ...PUBLIC_FEATURES.map((feature): LinkPreviewPage => ({
    slug: `features-${feature.slug}`, path: `/features/${feature.slug}`, label: feature.label.de,
    title: feature.title.de, description: feature.description.de,
    translations: { en: { title: feature.title.en, description: feature.description.en, label: feature.label.en } },
    imageSlug: "home",
    accent: "#3b82f6",
  })),
  {
    slug: "growth",
    path: "/growth",
    label: "Wachstum",
    title: "CloudTIX Wachstum & Entwicklung",
    description:
      "Aktuelle CloudTIX-Zahlen, erfasste historische Messwerte, Wachstumsdiagramme und die Entwicklung unserer Community.",
    accent: "#1fbf62",
  },
  {
    slug: "home",
    path: "/",
    label: "Discord-Bot",
    title: "CloudTIX – Discord Bot für Tickets, Moderation & Community",
    description:
      "Verwalte deinen Discord-Server mit CloudTIX: Tickets, AutoMod, Verifizierung, Support-Warteraum, Schichten und Abmeldung. Kostenlos starten und im Dashboard einrichten.",
    accent: "#3b82f6",
  },
  {
    slug: "ideas",
    path: "/ideas",
    label: "Ideen",
    title: "CloudTIX Ideen und Vorschläge",
    description:
      "Welche Funktion fehlt dir? Entdecke Vorschläge der Community, stimme ab und bring deine eigene Idee ein.",
    accent: "#f5a90f",
  },
  {
    slug: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    title: "CloudTIX Dashboard",
    description:
      "Tickets, Module und Einstellungen für deine Discord-Server: Wähle nach der Anmeldung deinen Server und richte CloudTIX ein.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "commands",
    path: "/commands",
    label: "Befehle",
    title: "CloudTIX Befehlsübersicht",
    description:
      "Suche den passenden Slash-Befehl, filtere nach Kategorie und erfahre, was er macht und wie er genutzt wird.",
    accent: "#1fbf62",
  },
  {
    slug: "premium",
    path: "/premium",
    label: "Premium",
    title: "CloudTIX Premium für deine Server",
    description:
      "Premium über Support-Server-Boosts: 1 Boost für 2 oder 2 Boosts für 5 Kalendermonate, nach Freigabe und Angebotsbedingungen. Drei Serverplätze, keine automatische Prämienverlängerung.",
    accent: "#d946e0",
  },
  {
    slug: "docs",
    path: "/docs",
    label: "Dokumentation",
    title: "CloudTIX Dokumentation",
    description:
      "Anleitungen zu Einrichtung, Support-Warteraum, Abmeldung, Schichten, Ticket-KI, Cloudy und Boost-Premium. Mit Suche und direkten Themenlinks.",
    accent: "#3b82f6",
  },
  {
    slug: "status",
    path: "/status",
    label: "Systemstatus",
    title: "CloudTIX Systemstatus",
    description:
      "Server, Website, API und Discord-Bot im Überblick: aktueller Status, tägliche Verfügbarkeit und gemessene Störungen für 7, 30 oder 90 Tage. Fehlende Messungen bleiben sichtbar.",
    accent: "#3b82f6",
  },
  {
    slug: "team",
    path: "/team",
    label: "Team",
    title: "Das Team hinter CloudTIX",
    description:
      "Lerne die Menschen kennen, die CloudTIX entwickeln und die Community unterstützen. Erfahre mehr über ihre Aufgaben und offene Teamrollen.",
    accent: "#3b82f6",
  },
  {
    slug: "team-apply",
    path: "/team/apply",
    label: "Team-Bewerbung",
    title: "Bewirb dich beim CloudTIX-Team",
    description:
      "Du möchtest mithelfen? Sieh dir offene Rollen an und erzähle uns in deiner Bewerbung, was dich motiviert und was du mitbringst.",
    accent: "#d946e0",
    protected: true,
  },
  {
    slug: "servers",
    path: "/dashboard/guilds",
    label: "Serverübersicht",
    title: "CloudTIX – deine Discord-Server",
    description:
      "Wähle einen Server, den du verwalten darfst, und öffne seine Einstellungen. Ein weiterer Server braucht CloudTIX? Lade den Bot direkt ein.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "premium-manage",
    path: "/dashboard/premium",
    label: "Premiumverwaltung",
    title: "CloudTIX Premium verwalten",
    description:
      "Ordne deine Premium-Serverplätze zu und behalte Laufzeit und Boost-Einlösungen im Blick. Deine persönliche Übersicht öffnet sich nach der Anmeldung.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "beta",
    path: "/dashboard/premium/beta",
    label: "Beta-Bewerbung",
    title: "CloudTIX Beta-Bewerbung",
    description:
      "Du möchtest neue Funktionen ausprobieren und Feedback geben? Melde dich mit Discord an und fülle deine Beta-Bewerbung aus.",
    accent: "#1fbf62",
    protected: true,
  },
  {
    slug: "account",
    path: "/konto",
    label: "Dein Konto",
    title: "Dein CloudTIX-Konto",
    description:
      "Dein persönlicher Bereich bei CloudTIX. Melde dich mit Discord an und öffne deine Kontoübersicht oder wechsle zu deinen Servern.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "new-idea",
    path: "/ideas/new",
    label: "Idee einreichen",
    title: "Eine Idee für CloudTIX einreichen",
    description:
      "Beschreibe deine Idee und erkläre, welchen Nutzen sie für deinen Server hat. Nach der Discord-Anmeldung kannst du deinen Vorschlag einreichen.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "my-ideas",
    path: "/ideas/me",
    label: "Meine Ideen",
    title: "Deine Ideen für CloudTIX",
    description:
      "Finde deine eingereichten Vorschläge wieder und behalte ihren Stand im Blick. Deine persönliche Ideenübersicht ist nach der Anmeldung erreichbar.",
    accent: "#f2661c",
    protected: true,
  },
  {
    slug: "login",
    path: "/auth/login",
    label: "Anmelden",
    title: "Bei CloudTIX anmelden",
    description:
      "Melde dich über Discord an, um deine Server, dein Konto und deine Vorschläge bei CloudTIX zu verwalten.",
    accent: "#3b82f6",
    protected: true,
  },
  {
    slug: "imprint",
    path: "/imprint",
    label: "Impressum",
    title: "CloudTIX Impressum",
    description:
      "Wer CloudTIX betreibt: Anbieter, Anschrift, Kontakt und der Weg, rechtswidrige Inhalte zu melden.",
    accent: "#f5a90f",
  },
  {
    slug: "privacy",
    path: "/privacy",
    label: "Datenschutz",
    title: "CloudTIX Datenschutz",
    description:
      "Welche Daten CloudTIX speichert, wofür und wie lange. Und wie du deine Daten herunterlädst oder löschst.",
    accent: "#1fbf62",
  },
  {
    slug: "terms",
    path: "/terms",
    label: "Nutzungsbedingungen",
    title: "CloudTIX Nutzungsbedingungen",
    description:
      "Lies die Regeln und Bedingungen für die Nutzung des Discord-Bots und des Web-Dashboards. Hier findest du den rechtlichen Rahmen für CloudTIX.",
    accent: "#3b82f6",
  },
  {
    slug: "cookies",
    path: "/cookies",
    label: "Cookies",
    title: "CloudTIX Cookie-Richtlinie",
    description:
      "Alle Cookies und Einträge im Browserspeicher der CloudTIX-Website, jeweils mit Zweck und Laufzeit.",
    accent: "#1fbf62",
    imageSlug: "privacy",
  },
  {
    slug: "legal",
    path: "/legal",
    label: "Rechtliches",
    title: "CloudTIX Rechtliches im Überblick",
    description:
      "Impressum, Datenschutzerklärung, Nutzungsbedingungen und Cookie-Richtlinie von CloudTIX. Mit einer Suche über alle Dokumente.",
    accent: "#3b82f6",
    imageSlug: "terms",
  },
  {
    slug: "honeypot",
    path: "/honeypot/stats",
    label: "Honeypot-Statistik",
    title: "CloudTIX Honeypot-Statistik",
    description:
      "Sieh dir die öffentliche Auswertung der Honeypot-Moderation an. Die zugehörigen Moderations- und Serverwerte findest du direkt auf der Statistikseite.",
    accent: "#ef4452",
  },
];

export function previewBySlug(slug: string): LinkPreviewPage | undefined {
  return LINK_PREVIEW_PAGES.find((page) => page.slug === slug);
}

export function previewByPath(path: string): LinkPreviewPage | undefined {
  const normalized = path.replace(/\/$/, "") || "/";
  return LINK_PREVIEW_PAGES.find((page) => page.path === normalized);
}

/** Still image for Open Graph and every service that expects a small file. */
export function previewImagePath(page: LinkPreviewPage): string {
  return `/link-previews/${page.imageSlug || page.slug}.png?v=${LINK_PREVIEW_VERSION}`;
}

/** Discord cards play the animated version of the same artwork. */
export function previewCardImagePath(page: LinkPreviewPage): string {
  return previewImagePath(page).replace(".png?", ".gif?");
}
