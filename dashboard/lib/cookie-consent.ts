/**
 * Der Cookie-Hinweis: Text, Version und die Liste dessen, was wirklich
 * gesetzt wird.
 *
 * Fenster, Kontoseite und Cookie-Richtlinie lesen dieselbe Liste. Jeder
 * Eintrag steht im Code; `tests/legal-content.test.cjs` und
 * `bot/tests/test_cookie_hinweis.py` vergleichen beides. Ein Cookie, das
 * gesetzt wird und hier fehlt, lässt die Prüfung fehlschlagen.
 *
 * Es gibt keinen „Ablehnen“-Knopf, weil er nichts täte: Der Hinweis
 * informiert, er fragt keine Einwilligung ab. Kommt jemals ein Cookie dazu,
 * das nicht unbedingt erforderlich ist, braucht es vorher eine echte Abfrage.
 */

/**
 * Die Fassung des Hinweistextes.
 *
 * Sie wandert mit in den Nachweis. Ändert sich der Text wesentlich,
 * wird die Zahl erhöht — dann ist später zu sehen, wem welcher Text
 * gezeigt wurde, statt nur „hat irgendwann irgendetwas bestätigt“.
 */
export const HINWEIS_VERSION = "2026-12-1";

/** Der Name des Cookies, in dem die Bestätigung im Browser steht. */
export const HINWEIS_COOKIE = "ub_cookie_hinweis";

/** Die Browser-Kennung, die zusammen mit der Bestätigung gespeichert wird. */
export const BESUCHER_COOKIE = "ub_besucher";

/**
 * Wie lange die Bestätigung im Browser gilt: ein Jahr.
 *
 * Länger wäre unehrlich — nach einem Jahr weiß niemand mehr, was er
 * bestätigt hat. Der Nachweis in der Datenbank hält etwas länger
 * (`KEEP_DAYS = 400`), damit er die Bestätigung überdauert und nicht
 * umgekehrt.
 */
export const HINWEIS_TAGE = 365;

export type CookieGruppe = "immer" | "anmeldung" | "verifizierung" | "team";
export type CookieEintrag = {
  name: string;
  /** Wann das Cookie entsteht. */
  gruppe: CookieGruppe;
  zweck: string;
  dauer: string;
  zweckEn: string;
  dauerEn: string;
};

/**
 * Was diese Seite in den Browser legt. Über HTTPS stellt NextAuth seinen
 * Namen `__Secure-` oder `__Host-` voran.
 */
export const COOKIES: CookieEintrag[] = [
  {
    name: HINWEIS_COOKIE, gruppe: "immer",
    zweck: "Merkt sich, dass du den Cookie-Hinweis gesehen hast.",
    dauer: "1 Jahr",
    zweckEn: "Remembers that you have seen the cookie notice.",
    dauerEn: "1 year",
  },
  {
    name: BESUCHER_COOKIE, gruppe: "immer",
    zweck: "Zufällige Kennung deines Browsers. Sie verbindet deine Bestätigung des Hinweises mit unserem Protokoll.",
    dauer: "1 Jahr",
    zweckEn: "A random ID for your browser. It links your confirmation of the notice to our record.",
    dauerEn: "1 year",
  },
  {
    name: "website-language", gruppe: "immer",
    zweck: "Speichert deine Sprache, damit Seiten gleich richtig geladen werden.",
    dauer: "1 Jahr",
    zweckEn: "Stores your language so pages load in it right away.",
    dauerEn: "1 year",
  },
  {
    name: "next-auth.csrf-token", gruppe: "immer",
    zweck: "Verhindert, dass eine fremde Seite in deinem Namen Formulare abschickt.",
    dauer: "Bis du den Browser schließt",
    zweckEn: "Stops other websites from submitting forms in your name.",
    dauerEn: "Until you close the browser",
  },
  {
    name: "next-auth.callback-url", gruppe: "immer",
    zweck: "Merkt sich, auf welche Seite du nach der Anmeldung zurückkommst.",
    dauer: "Bis du den Browser schließt",
    zweckEn: "Remembers which page to return to after signing in.",
    dauerEn: "Until you close the browser",
  },
  {
    name: "next-auth.state", gruppe: "anmeldung",
    zweck: "Schützt die Anmeldung bei Discord vor untergeschobenen Antworten.",
    dauer: "15 Minuten",
    zweckEn: "Protects the Discord sign-in against forged responses.",
    dauerEn: "15 minutes",
  },
  {
    name: "cloudtix-oauth-consent", gruppe: "anmeldung",
    zweck: "Hält während der Anmeldung fest, welche Discord-Freigaben du ausgewählt hast.",
    dauer: "10 Minuten",
    zweckEn: "Keeps track of the Discord permissions you chose while you sign in.",
    dauerEn: "10 minutes",
  },
  {
    name: "next-auth.session-token", gruppe: "anmeldung",
    zweck: "Hält dich angemeldet. Ohne dieses Cookie gibt es kein Dashboard.",
    dauer: "30 Tage",
    zweckEn: "Keeps you signed in. The dashboard does not work without it.",
    dauerEn: "30 days",
  },
  {
    name: "cloudtix_verify_oauth", gruppe: "verifizierung",
    zweck: "Schützt die Discord-Freigabe bei der Server-Verifizierung vor untergeschobenen Antworten.",
    dauer: "10 Minuten",
    zweckEn: "Protects the Discord authorization during server verification against forged responses.",
    dauerEn: "10 minutes",
  },
  {
    name: "cloudtix_verify_challenge", gruppe: "verifizierung",
    zweck: "Ordnet deine Zusatzprüfung deinem Browser zu.",
    dauer: "10 Minuten",
    zweckEn: "Links your additional check to your browser.",
    dauerEn: "10 minutes",
  },
  {
    name: "wartung_bypass", gruppe: "team",
    zweck: "Bestätigt den passwortgeschützten Zugang während einer Wartung.",
    dauer: "2 Stunden",
    zweckEn: "Confirms password-protected access during maintenance.",
    dauerEn: "2 hours",
  },
  {
    name: "university-owner-louckup", gruppe: "team",
    zweck: "Bestätigt die zusätzliche Authenticator-Prüfung für Inhaber im Admin-Bereich.",
    dauer: "10 Minuten",
    zweckEn: "Confirms the additional authenticator check for owners in the admin area.",
    dauerEn: "10 minutes",
  },
  {
    name: "louckup_session", gruppe: "team",
    zweck: "Hält Inhaber im geschlossenen Inhaber-Bereich angemeldet.",
    dauer: "7 Tage",
    zweckEn: "Keeps owners signed in to the closed owner area.",
    dauerEn: "7 days",
  },
  {
    name: "louckup_oauth_state", gruppe: "team",
    zweck: "Schützt die Anmeldung am geschlossenen Inhaber-Bereich.",
    dauer: "10 Minuten",
    zweckEn: "Protects the sign-in to the closed owner area.",
    dauerEn: "10 minutes",
  },
  {
    name: "louckup_flash", gruppe: "team",
    zweck: "Zeigt im geschlossenen Inhaber-Bereich eine einmalige Rückmeldung an.",
    dauer: "30 Sekunden",
    zweckEn: "Shows a one-time message in the closed owner area.",
    dauerEn: "30 seconds",
  },
];

/**
 * Ein Cookie lesen.
 *
 * `document.cookie` ist eine einzige Zeichenkette; ohne das Trennen an
 * `; ` trifft ein `includes`-Vergleich auch ein Cookie, dessen Name
 * zufällig endet wie der gesuchte.
 */
export function leseCookie(name: string): string {
  if (typeof document === "undefined") return "";
  for (const teil of document.cookie.split(";")) {
    const [schluessel, ...rest] = teil.trim().split("=");
    if (schluessel === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

/**
 * Ein Cookie setzen.
 *
 * `SameSite=Lax` und nicht `None`: Diese Cookies haben in einem fremden
 * `<iframe>` nichts zu suchen. `Secure` nur über HTTPS — auf
 * `http://localhost` würde der Browser das Cookie sonst stillschweigend
 * verwerfen, und die Entwicklung liefe gegen ein Fenster, das sich
 * nicht schließen lässt.
 */
export function setzeCookie(name: string, wert: string, tage: number): void {
  if (typeof document === "undefined") return;
  const ablauf = new Date(Date.now() + tage * 86400 * 1000).toUTCString();
  const sicher = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    `${name}=${encodeURIComponent(wert)}; expires=${ablauf}; path=/; SameSite=Lax${sicher}`;
}

/**
 * Eine Kennung für diesen Browser — erzeugt, nicht erhoben.
 *
 * Sie sagt „dieser Browser“, sonst nichts: keine IP, kein Fingerabdruck,
 * nichts, was auf eine Person zurückführt. Ohne sie ließe sich eine
 * Bestätigung keiner Zeile zuordnen, und der Nachweis wäre eine
 * Strichliste.
 *
 * `randomUUID` gibt es nur in einem sicheren Kontext (HTTPS oder
 * localhost). Über einfaches HTTP ist die Funktion schlicht nicht
 * vorhanden — ohne Rückfallweg bliebe das Fenster dort für immer
 * stehen, weil das Speichern jedes Mal scheitert.
 */
export function besucherId(): string {
  const vorhanden = leseCookie(BESUCHER_COOKIE);
  if (vorhanden) return vorhanden;

  const neu =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : ersatzId();

  setzeCookie(BESUCHER_COOKIE, neu, HINWEIS_TAGE);
  return neu;
}

/**
 * Dieselbe Form wie `randomUUID`, falls es die Funktion nicht gibt.
 *
 * Die Form ist wichtig: der Bot prüft die Kennung gegen genau dieses
 * Muster und weist alles andere ab. Ein Ersatz in anderer Form würde
 * heißen, dass über HTTP nichts gespeichert wird — und niemand sähe,
 * warum.
 */
function ersatzId(): string {
  const zeichen = "0123456789abcdef";
  const zufall = (n: number) =>
    Array.from({ length: n }, () =>
      zeichen[Math.floor(Math.random() * 16)]
    ).join("");
  return [zufall(8), zufall(4), zufall(4), zufall(4), zufall(12)].join("-");
}
