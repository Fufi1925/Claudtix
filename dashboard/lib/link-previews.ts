import { PUBLIC_FEATURES } from "@/lib/public-feature-content";

/** Public descriptions only; never include account or private server data. */
export const LINK_PREVIEW_VERSION = "20261228tiles";

export type PreviewButton = {
  label: string;
  destination: string;
  icon: string;
};

export type LinkPreviewPage = {
  slug: string;
  path: string;
  label: string;
  title: string;
  description: string;
  highlights: string[];
  image: {
    heading: string;
    caption: string;
    icon: string;
    accent: string;
    layout: "cards" | "flow" | "terminal" | "document" | "signal";
  };
  stats?: "bot" | "commands";
  buttons: PreviewButton[];
  protected?: boolean;
  translations?: { en?: { title: string; description: string; label: string } };
  /** Reuse an existing public image; guides do not generate new media. */
  imageSlug?: string;
  /** Finished artwork in public/link-previews: <slug>.png and animated <slug>.gif. */
  artwork?: boolean;
};

export const LINK_PREVIEW_PAGES: LinkPreviewPage[] = [
  {
    slug: "features", path: "/features", label: "Funktionen",
    title: "CloudTIX Discord Bot: Funktionen & Einrichtung",
    description: "Entdecke CloudTIX für Discord: Tickets, Moderation, Teamverwaltung und Musik. Verständliche Anleitungen zur Einrichtung, mit Voraussetzungen und Grenzen.",
    translations: { en: { title: "CloudTIX Discord Bot: Features & Setup", description: "Explore CloudTIX for Discord: tickets, moderation, team management and music. Practical setup guides with requirements and limitations.", label: "Features" } },
    highlights: ["Tickets", "Moderation", "Team", "Musik"], imageSlug: "home",
    image: { heading: "Dein Discord-Bot.", caption: "Funktionen und Einrichtung.", icon: "book", accent: "#b8b8b8", layout: "cards" },
    buttons: [{ label: "Funktionen ansehen", destination: "/features", icon: "book" }, { label: "Dashboard öffnen", destination: "/dashboard", icon: "settings" }],
  },
  ...PUBLIC_FEATURES.map((feature): LinkPreviewPage => ({
    slug: `features-${feature.slug}`, path: `/features/${feature.slug}`, label: feature.label.de,
    title: feature.title.de, description: feature.description.de,
    translations: { en: { title: feature.title.en, description: feature.description.en, label: feature.label.en } },
    highlights: [feature.label.de, "Einrichtung"], imageSlug: "home",
    image: { heading: feature.label.de, caption: "CloudTIX für deinen Discord-Server.", icon: "book", accent: "#b8b8b8", layout: "document" },
    buttons: [{ label: "Anleitung lesen", destination: `/features/${feature.slug}`, icon: "book" }, { label: "Dashboard öffnen", destination: "/dashboard", icon: "settings" }],
  })),
  {
    slug: "growth",
    path: "/growth",
    label: "Wachstum",
    title: "CloudTIX Wachstum & Entwicklung",
    description:
      "Aktuelle CloudTIX-Zahlen, erfasste historische Messwerte, Wachstumsdiagramme und die Entwicklung unserer Community.",
    highlights: ["Aktuelle Zahlen", "Historischer Verlauf", "Community"],
    image: {
      heading: "CloudTIX wächst.",
      caption: "Zahlen, Verlauf und Entwicklung an einem Ort.",
      icon: "pulse",
      accent: "#bc91e3",
      layout: "signal",
    },
    stats: "bot",
    buttons: [
      { label: "Wachstum ansehen", destination: "/growth", icon: "statistics" },
      {
        label: "Dashboard öffnen",
        destination: "/dashboard",
        icon: "settings",
      },
      { label: "Team kennenlernen", destination: "/team", icon: "people" },
    ],
  },
  {
    slug: "home",
    path: "/",
    artwork: true,
    label: "Discord-Bot",
    title: "CloudTIX – Discord Bot für Tickets, Moderation & Community",
    description:
      "Verwalte deinen Discord-Server mit CloudTIX: Tickets, AutoMod, Verifizierung, Support-Warteraum, Schichten und Abmeldung. Kostenlos starten und im Dashboard einrichten.",
    highlights: ["Tickets", "Moderation", "Community"],
    image: {
      heading: "Dein Server.\nDein Workflow.",
      caption: "Support und Community an einem Ort.",
      icon: "ticket",
      accent: "#a5b4fc",
      layout: "cards",
    },
    buttons: [
      {
        label: "Dashboard",
        destination: "/dashboard",
        icon: "settings",
      },
      {
        label: "Bot einladen",
        destination: "invite",
        icon: "plus",
      },
      {
        label: "Befehle",
        destination: "/commands",
        icon: "book",
      },
    ],
    stats: "bot",
  },
  {
    slug: "ideas",
    path: "/ideas",
    label: "Ideen",
    title: "CloudTIX Ideen und Vorschläge",
    description:
      "Welche Funktion fehlt dir? Entdecke Vorschläge der Community, stimme ab und bring deine eigene Idee ein.",
    highlights: ["Entdecken", "Abstimmen", "Mitgestalten"],
    image: {
      heading: "Deine Idee zählt.",
      caption: "Gemeinsam die nächsten Funktionen gestalten.",
      icon: "bulb",
      accent: "#fcd34d",
      layout: "flow",
    },
    buttons: [
      {
        label: "Ideen ansehen",
        destination: "/ideas",
        icon: "book",
      },
      {
        label: "Idee einreichen",
        destination: "/ideas/new",
        icon: "edit",
      },
      {
        label: "Meine Ideen",
        destination: "/ideas/me",
        icon: "members",
      },
    ],
  },
  {
    slug: "dashboard",
    path: "/dashboard",
    label: "Dashboard",
    title: "CloudTIX Dashboard",
    description:
      "Tickets, Module und Einstellungen für deine Discord-Server: Wähle nach der Anmeldung deinen Server und richte CloudTIX ein.",
    highlights: ["Server wählen", "Module einrichten", "Einstellungen"],
    image: {
      heading: "Alles im Griff.",
      caption: "Deine Server und Funktionen in einer Übersicht.",
      icon: "dashboard",
      accent: "#93c5fd",
      layout: "cards",
    },
    buttons: [
      {
        label: "Dashboard öffnen",
        destination: "/dashboard",
        icon: "settings",
      },
      {
        label: "Server auswählen",
        destination: "/dashboard/guilds",
        icon: "servers",
      },
      {
        label: "Einrichtungshilfe",
        destination: "/docs",
        icon: "book",
      },
    ],
    protected: true,
  },
  {
    slug: "commands",
    path: "/commands",
    label: "Befehle",
    title: "CloudTIX Befehlsübersicht",
    description:
      "Suche den passenden Slash-Befehl, filtere nach Kategorie und erfahre, was er macht und wie er genutzt wird.",
    highlights: ["Slash-Befehle", "Kategorien", "Suche"],
    image: {
      heading: "Ein / reicht.",
      caption: "Finde den passenden Befehl für deinen Server.",
      icon: "terminal",
      accent: "#6ee7b7",
      layout: "terminal",
    },
    buttons: [
      {
        label: "Befehle suchen",
        destination: "/commands",
        icon: "book",
      },
      {
        label: "Dokumentation",
        destination: "/docs",
        icon: "book",
      },
      {
        label: "Bot einladen",
        destination: "invite",
        icon: "plus",
      },
    ],
    stats: "commands",
  },
  {
    slug: "premium",
    path: "/premium",
    label: "Premium",
    title: "CloudTIX Premium für deine Server",
    description:
      "Premium über Support-Server-Boosts: 1 Boost für 2 oder 2 Boosts für 5 Kalendermonate, nach Freigabe und Angebotsbedingungen. Drei Serverplätze, keine automatische Prämienverlängerung.",
    highlights: [
      "3 Serverplätze",
      "Boost-Prämien",
      "Keine Auto-Verlängerung",
    ],
    image: {
      heading: "Mehr für\ndeine Server.",
      caption: "Ticket-KI · Backups · Eigenes Bot-Design",
      icon: "diamond",
      accent: "#d8b4fe",
      layout: "cards",
    },
    buttons: [
      {
        label: "Boost-Angebote ansehen",
        destination: "/premium",
        icon: "gift",
      },
      {
        label: "Premium verwalten",
        destination: "/dashboard/premium",
        icon: "settings",
      },
      {
        label: "Fragen? Support",
        destination: "support",
        icon: "discord",
      },
    ],
  },
  {
    slug: "docs",
    path: "/docs",
    label: "Dokumentation",
    title: "CloudTIX Dokumentation",
    description:
      "Anleitungen zu Einrichtung, Support-Warteraum, Abmeldung, Schichten, Ticket-KI, Cloudy und Boost-Premium. Mit Suche und direkten Themenlinks.",
    highlights: ["Einrichtung", "Funktionen", "Discord-Rechte"],
    image: {
      heading: "Schritt für Schritt.",
      caption: "Einrichtung, Team-Alltag, Cloudy und Premium.",
      icon: "book",
      accent: "#7dd3fc",
      layout: "document",
    },
    buttons: [
      {
        label: "Anleitung öffnen",
        destination: "/docs",
        icon: "book",
      },
      {
        label: "Befehle ansehen",
        destination: "/commands",
        icon: "book",
      },
      {
        label: "Hilfe im Support",
        destination: "support",
        icon: "discord",
      },
    ],
  },
  {
    slug: "status",
    path: "/status",
    label: "Systemstatus",
    title: "CloudTIX Systemstatus",
    description:
      "Server, Website, API und Discord-Bot im Überblick: aktueller Status, tägliche Verfügbarkeit und Messabdeckung für 7, 30 oder 90 Tage. Fehlende Messungen bleiben sichtbar.",
    highlights: ["Systemzustand", "Verlauf", "Verfügbarkeit"],
    image: {
      heading: "Was läuft gerade?",
      caption: "Aktuellen Zustand auf der Statusseite prüfen.",
      icon: "pulse",
      accent: "#5eead4",
      layout: "signal",
    },
    buttons: [
      {
        label: "Status prüfen",
        destination: "/status",
        icon: "statistics",
      },
      {
        label: "Problem melden",
        destination: "support",
        icon: "discord",
      },
    ],
  },
  {
    slug: "team",
    path: "/team",
    label: "Team",
    title: "Das Team hinter CloudTIX",
    description:
      "Lerne die Menschen kennen, die CloudTIX entwickeln und die Community unterstützen. Erfahre mehr über ihre Aufgaben und offene Teamrollen.",
    highlights: ["Menschen", "Aufgaben", "Mitwirken"],
    image: {
      heading: "Menschen hinter\nCloudTIX.",
      caption: "Entwicklung, Support und Community.",
      icon: "people",
      accent: "#f9a8d4",
      layout: "cards",
    },
    buttons: [
      {
        label: "Team kennenlernen",
        destination: "/team",
        icon: "members",
      },
      {
        label: "Im Team mitmachen",
        destination: "/team/apply",
        icon: "plus",
      },
    ],
  },
  {
    slug: "team-apply",
    path: "/team/apply",
    label: "Team-Bewerbung",
    title: "Bewirb dich beim CloudTIX-Team",
    description:
      "Du möchtest mithelfen? Sieh dir offene Rollen an und erzähle uns in deiner Bewerbung, was dich motiviert und was du mitbringst.",
    highlights: ["Rolle wählen", "Bewerbung senden", "Stand verfolgen"],
    image: {
      heading: "Dein Platz\nim Team.",
      caption: "Bring deine Erfahrung und deine Ideen mit.",
      icon: "application",
      accent: "#f0abfc",
      layout: "flow",
    },
    buttons: [
      {
        label: "Jetzt bewerben",
        destination: "/team/apply",
        icon: "edit",
      },
      {
        label: "Team ansehen",
        destination: "/team",
        icon: "members",
      },
      {
        label: "Fragen stellen",
        destination: "support",
        icon: "discord",
      },
    ],
    protected: true,
  },
  {
    slug: "servers",
    path: "/dashboard/guilds",
    label: "Serverübersicht",
    title: "CloudTIX – deine Discord-Server",
    description:
      "Wähle einen Server, den du verwalten darfst, und öffne seine Einstellungen. Ein weiterer Server braucht CloudTIX? Lade den Bot direkt ein.",
    highlights: ["Server auswählen", "Bot hinzufügen", "Konfigurieren"],
    image: {
      heading: "Deine Server.\nEine Übersicht.",
      caption: "Wähle aus, wo du CloudTIX einrichten möchtest.",
      icon: "servers",
      accent: "#a5b4fc",
      layout: "cards",
    },
    buttons: [
      {
        label: "Server auswählen",
        destination: "/dashboard/guilds",
        icon: "servers",
      },
      {
        label: "Bot einladen",
        destination: "invite",
        icon: "plus",
      },
      {
        label: "Einrichtung",
        destination: "/docs",
        icon: "book",
      },
    ],
    protected: true,
  },
  {
    slug: "premium-manage",
    path: "/dashboard/premium",
    label: "Premiumverwaltung",
    title: "CloudTIX Premium verwalten",
    description:
      "Ordne deine Premium-Serverplätze zu und behalte Laufzeit und Boost-Einlösungen im Blick. Deine persönliche Übersicht öffnet sich nach der Anmeldung.",
    highlights: ["Serverplätze", "Laufzeit", "Boost-Einlösungen"],
    image: {
      heading: "Dein Premium.\nDeine Plätze.",
      caption: "Verwalte die Zuordnung zu deinen Servern.",
      icon: "slots",
      accent: "#c4b5fd",
      layout: "cards",
    },
    buttons: [
      {
        label: "Premium verwalten",
        destination: "/dashboard/premium",
        icon: "settings",
      },
      {
        label: "Pakete vergleichen",
        destination: "/premium",
        icon: "gift",
      },
    ],
    protected: true,
  },
  {
    slug: "beta",
    path: "/dashboard/premium/beta",
    label: "Beta-Bewerbung",
    title: "CloudTIX Beta-Bewerbung",
    description:
      "Du möchtest neue Funktionen ausprobieren und Feedback geben? Melde dich mit Discord an und fülle deine Beta-Bewerbung aus.",
    highlights: ["Ausprobieren", "Feedback geben", "Mitentwickeln"],
    image: {
      heading: "Teste, was\nals Nächstes kommt.",
      caption: "Hilf uns mit deinem Feedback.",
      icon: "flask",
      accent: "#86efac",
      layout: "flow",
    },
    buttons: [
      {
        label: "Für Beta bewerben",
        destination: "/dashboard/premium/beta",
        icon: "edit",
      },
      {
        label: "Ideen ansehen",
        destination: "/ideas",
        icon: "book",
      },
      {
        label: "Support",
        destination: "support",
        icon: "discord",
      },
    ],
    protected: true,
  },
  {
    slug: "account",
    path: "/konto",
    label: "Dein Konto",
    title: "Dein CloudTIX-Konto",
    description:
      "Dein persönlicher Bereich bei CloudTIX. Melde dich mit Discord an und öffne deine Kontoübersicht oder wechsle zu deinen Servern.",
    highlights: ["Kontoübersicht", "Discord-Anmeldung", "Deine Server"],
    image: {
      heading: "Dein Konto.\nDein Überblick.",
      caption: "Direkt mit deinem Discord-Konto verbunden.",
      icon: "user",
      accent: "#93c5fd",
      layout: "cards",
    },
    buttons: [
      {
        label: "Konto öffnen",
        destination: "/konto",
        icon: "members",
      },
      {
        label: "Meine Server",
        destination: "/dashboard/guilds",
        icon: "servers",
      },
      {
        label: "Datenschutz",
        destination: "/privacy",
        icon: "lock",
      },
    ],
    protected: true,
  },
  {
    slug: "new-idea",
    path: "/ideas/new",
    label: "Idee einreichen",
    title: "Eine Idee für CloudTIX einreichen",
    description:
      "Beschreibe deine Idee und erkläre, welchen Nutzen sie für deinen Server hat. Nach der Discord-Anmeldung kannst du deinen Vorschlag einreichen.",
    highlights: ["Problem beschreiben", "Idee erklären", "Vorschlag senden"],
    image: {
      heading: "Was fehlt dir?",
      caption: "Mach aus deinem Vorschlag eine neue Möglichkeit.",
      icon: "pencil",
      accent: "#fde68a",
      layout: "document",
    },
    buttons: [
      {
        label: "Vorschlag schreiben",
        destination: "/ideas/new",
        icon: "edit",
      },
      {
        label: "Bestehende Ideen",
        destination: "/ideas",
        icon: "book",
      },
    ],
    protected: true,
  },
  {
    slug: "my-ideas",
    path: "/ideas/me",
    label: "Meine Ideen",
    title: "Deine Ideen für CloudTIX",
    description:
      "Finde deine eingereichten Vorschläge wieder und behalte ihren Stand im Blick. Deine persönliche Ideenübersicht ist nach der Anmeldung erreichbar.",
    highlights: ["Eigene Vorschläge", "Stand ansehen", "Weitere Ideen"],
    image: {
      heading: "Deine Vorschläge\nim Blick.",
      caption: "Von der ersten Idee bis zum aktuellen Stand.",
      icon: "list",
      accent: "#fdba74",
      layout: "document",
    },
    buttons: [
      {
        label: "Meine Ideen öffnen",
        destination: "/ideas/me",
        icon: "members",
      },
      {
        label: "Neue Idee",
        destination: "/ideas/new",
        icon: "plus",
      },
      {
        label: "Alle Vorschläge",
        destination: "/ideas",
        icon: "book",
      },
    ],
    protected: true,
  },
  {
    slug: "login",
    path: "/auth/login",
    label: "Anmelden",
    title: "Bei CloudTIX anmelden",
    description:
      "Melde dich über Discord an, um deine Server, dein Konto und deine Vorschläge bei CloudTIX zu verwalten.",
    highlights: ["Mit Discord", "Zum Dashboard", "Zum Konto"],
    image: {
      heading: "Mit Discord\ngeht’s weiter.",
      caption: "Eine Anmeldung für deinen CloudTIX-Bereich.",
      icon: "login",
      accent: "#a5b4fc",
      layout: "flow",
    },
    buttons: [
      {
        label: "Mit Discord anmelden",
        destination: "/auth/login",
        icon: "discord",
      },
      {
        label: "Datenschutz",
        destination: "/privacy",
        icon: "lock",
      },
    ],
    protected: true,
  },
  {
    slug: "imprint",
    path: "/imprint",
    label: "Impressum",
    title: "CloudTIX Impressum",
    description:
      "Inhaber, Adresse, E-Mail und Verantwortlicher von CloudTIX auf einen Blick.",
    highlights: ["Inhaber", "Adresse", "E-Mail"],
    image: {
      heading: "Wer hinter\nCloudTIX steht.",
      caption: "Anbieterinformationen und Kontakt.",
      icon: "contact",
      accent: "#cbd5e1",
      layout: "document",
    },
    buttons: [
      {
        label: "Impressum lesen",
        destination: "/imprint",
        icon: "book",
      },
      {
        label: "Datenschutz",
        destination: "/privacy",
        icon: "lock",
      },
      {
        label: "Kontakt im Support",
        destination: "support",
        icon: "mail",
      },
    ],
  },
  {
    slug: "privacy",
    path: "/privacy",
    label: "Datenschutz",
    title: "CloudTIX Datenschutz",
    description:
      "Informiere dich über die Verarbeitung und Nutzung deiner Daten bei CloudTIX sowie über deine Rechte und Kontaktmöglichkeiten.",
    highlights: ["Verarbeitung", "Nutzung", "Deine Rechte"],
    image: {
      heading: "Deine Daten.\nDeine Rechte.",
      caption: "Informationen zum Datenschutz bei CloudTIX.",
      icon: "shield",
      accent: "#67e8f9",
      layout: "document",
    },
    buttons: [
      {
        label: "Datenschutz lesen",
        destination: "/privacy",
        icon: "lock",
      },
      {
        label: "Impressum",
        destination: "/imprint",
        icon: "book",
      },
      {
        label: "Fragen stellen",
        destination: "support",
        icon: "mail",
      },
    ],
  },
  {
    slug: "terms",
    path: "/terms",
    label: "Nutzungsbedingungen",
    title: "CloudTIX Nutzungsbedingungen",
    description:
      "Lies die Regeln und Bedingungen für die Nutzung des Discord-Bots und des Web-Dashboards. Hier findest du den rechtlichen Rahmen für CloudTIX.",
    highlights: ["Nutzung", "Regeln", "Bedingungen"],
    image: {
      heading: "Klare Regeln.",
      caption: "Die Bedingungen für Bot und Dashboard.",
      icon: "scales",
      accent: "#d1d5db",
      layout: "document",
    },
    buttons: [
      {
        label: "Bedingungen lesen",
        destination: "/terms",
        icon: "book",
      },
      {
        label: "Datenschutz",
        destination: "/privacy",
        icon: "lock",
      },
    ],
  },
  {
    slug: "honeypot",
    path: "/honeypot/stats",
    label: "Honeypot-Statistik",
    title: "CloudTIX Honeypot-Statistik",
    description:
      "Sieh dir die öffentliche Auswertung der Honeypot-Moderation an. Die zugehörigen Moderations- und Serverwerte findest du direkt auf der Statistikseite.",
    highlights: ["Honeypot", "Moderation", "Auswertung"],
    image: {
      heading: "Moderation\nim Überblick.",
      caption: "Die öffentliche Honeypot-Auswertung.",
      icon: "chart",
      accent: "#fca5a5",
      layout: "signal",
    },
    buttons: [
      {
        label: "Auswertung öffnen",
        destination: "/honeypot/stats",
        icon: "statistics",
      },
      {
        label: "Befehle ansehen",
        destination: "/commands",
        icon: "book",
      },
      {
        label: "Support",
        destination: "support",
        icon: "discord",
      },
    ],
  },
];

export function previewBySlug(slug: string): LinkPreviewPage | undefined {
  return LINK_PREVIEW_PAGES.find((page) => page.slug === slug);
}

export function previewByPath(path: string): LinkPreviewPage | undefined {
  const normalized = path.replace(/\/$/, "") || "/";
  return LINK_PREVIEW_PAGES.find((page) => page.path === normalized);
}

function artworkSlug(page: LinkPreviewPage): string | null {
  const slug = page.imageSlug || page.slug;
  return previewBySlug(slug)?.artwork ? slug : null;
}

/** Still image for Open Graph and every service that expects a small file. */
export function previewImagePath(page: LinkPreviewPage): string {
  const artwork = artworkSlug(page);
  if (artwork) return `/link-previews/${artwork}.png?v=${LINK_PREVIEW_VERSION}`;
  return page.slug === "premium"
    ? `/premium/opengraph-image?v=${LINK_PREVIEW_VERSION}`
    : `/link-preview/${page.imageSlug || page.slug}/image?v=${LINK_PREVIEW_VERSION}`;
}

/** Discord cards play the animated version when a page has one. */
export function previewCardImagePath(page: LinkPreviewPage): string {
  const artwork = artworkSlug(page);
  return artwork ? `/link-previews/${artwork}.gif?v=${LINK_PREVIEW_VERSION}` : previewImagePath(page);
}
