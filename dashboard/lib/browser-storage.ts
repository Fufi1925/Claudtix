/**
 * What the website keeps in Local Storage and Session Storage. Shown on
 * /cookies. tests/legal-content.test.cjs compares the keys with the source.
 */
export type StorageEntry = {
  key: string;
  area: "local" | "session";
  purpose: readonly [de: string, en: string];
};

export const BROWSER_STORAGE: StorageEntry[] = [
  { key: "language", area: "local", purpose: ["Deine Sprache.", "Your language."] },
  { key: "dashboard-theme", area: "local", purpose: ["Helles oder dunkles Design.", "Light or dark mode."] },
  { key: "account-timezone", area: "local", purpose: ["Deine Zeitzone, kopiert aus deinem Konto.", "Your time zone, copied from your account."] },
  { key: "account-number-format", area: "local", purpose: ["Dein Zahlenformat, kopiert aus deinem Konto.", "Your number format, copied from your account."] },
  { key: "account-date-format", area: "local", purpose: ["Dein Datumsformat, kopiert aus deinem Konto.", "Your date format, copied from your account."] },
  { key: "account-start-page", area: "local", purpose: ["Deine Startseite nach der Anmeldung.", "Your start page after signing in."] },
  { key: "cloudtix.cloudy.", area: "local", purpose: ["Cloudys Aussehen, ob du ihn eingeblendet hast, was er selbst ausführen darf, wie er sich bewegt und welche Hinweise du schon kennst.", "Cloudy’s look, whether you show him, what he may do on his own, how he moves and which tips you have already seen."] },
  { key: "cloudtix.workspace.", area: "local", purpose: ["Dein Lieblingsserver, angeheftete und zuletzt geöffnete Bereiche sowie der Zustand der Seitenleiste.", "Your favourite server, pinned and recently opened areas, and the state of the sidebar."] },
  { key: "cloudtix.monochrome.", area: "local", purpose: ["Ob die Seitenleiste der Server-Ansicht eingeklappt ist.", "Whether the sidebar of the server view is collapsed."] },
  { key: "cloudtix.admin.", area: "local", purpose: ["Farbe, Favoriten und Seitenleiste im Admin-Bereich.", "Color, favorites and sidebar in the admin area."] },
  { key: "cloudtix-application:", area: "local", purpose: ["Der Entwurf deiner Teambewerbung, bis du sie abschickst.", "The draft of your team application until you submit it."] },
  { key: "cloudtix-tester-draft:", area: "local", purpose: ["Der Entwurf einer Fehlermeldung im Testerbereich.", "The draft of a report in the tester area."] },
  { key: "cloudtix-bug-report-draft", area: "session", purpose: ["Eine angefangene Fehlermeldung, wenn du dich zwischendurch anmeldest.", "A bug report you started before signing in."] },
  { key: "cloudtix.cloudy.shuffle.", area: "session", purpose: ["Ob Cloudy bei diesem Besuch schon einen neuen Look hat.", "Whether Cloudy already has a new look for this visit."] },
  { key: "cloudtix:guild-recovery:", area: "session", purpose: ["Wann das Laden deiner Serverliste zuletzt erneut versucht wurde.", "When loading your server list was last retried."] },
  { key: "cloudtix.admin.server-directory.", area: "session", purpose: ["Suche und Filter der Serverliste im Admin-Bereich.", "Search and filters of the server list in the admin area."] },
];
