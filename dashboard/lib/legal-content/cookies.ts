import { EMAIL } from "@/lib/legal";
import { p, steps, ul, type LegalDocument } from "./types";

/** The inventories live in lib/cookie-consent.ts and lib/browser-storage.ts. */
export const cookies: LegalDocument = {
  slug: "cookies",
  path: "/cookies",
  name: ["Cookies", "Cookies"],
  headline: ["Cookie-Richtlinie", "Cookie policy"],
  intro: [
    "Jedes Cookie und jeder Speichereintrag, den diese Website anlegt. Mit Zweck und Laufzeit.",
    "Every cookie and storage entry this website creates, with its purpose and lifetime.",
  ],
  about: ["Welche Cookies und Browserspeicher wir nutzen.", "Which cookies and browser storage we use."],
  cloudy: ["Hier erklären wir dir, welche Cookies und Speichertechnologien wir verwenden.", "Here we explain which cookies and storage technologies we use."],
  revisions: [
    { version: "1.2", date: "2026-12-30", summary: ["Ergänzt: Was Cloudy selbst ausführen darf und wie er sich bewegt, wird in diesem Browser gespeichert.", "Added: what Cloudy may do on his own and how he moves is stored in this browser."] },
    { version: "1.1", date: "2026-12-30", summary: ["Ergänzt: Dein Lieblingsserver in der Serverauswahl wird in diesem Browser gespeichert.", "Added: your favourite server in the server list is stored in this browser."] },
    {
      version: "1.0", date: "2026-12-28",
      summary: ["Erste eigene Cookie-Richtlinie. Bisher stand die Liste in der Datenschutzerklärung. Ergänzt: Cookies der Anmeldung, der Verifizierung und des Inhaber-Bereichs sowie der Browserspeicher.", "First separate cookie policy. The list used to be part of the privacy policy. Added: cookies for sign-in, verification and the owner area, plus browser storage."],
    },
  ],
  sections: [
    {
      id: "ueberblick", title: ["Kurz gesagt", "In short"],
      blocks: [
        ul(
          ["Wir setzen Cookies für Anmeldung, Sicherheit und deine Einstellungen.", "We set cookies for sign-in, security and your settings."],
          ["Es gibt keine Werbe-, Tracking- oder Analyse-Cookies.", "There are no advertising, tracking or analytics cookies."],
          ["Beim ersten Besuch siehst du einen Hinweis. Er informiert dich, eine Auswahl gibt es nicht, weil keine freiwilligen Cookies gesetzt werden.", "You see a notice on your first visit. It informs you. There is nothing to choose because we do not set optional cookies."],
        ),
      ],
    },
    {
      id: "cookies", title: ["Alle Cookies", "All cookies"], aliases: ["read-cookies"],
      blocks: [
        p("Alle Cookies stammen von dieser Website. Über eine sichere Verbindung tragen die Namen mit `next-auth` zusätzlich den Zusatz `__Secure-` oder `__Host-`.", "All cookies come from this website. On a secure connection, names with `next-auth` also carry the prefix `__Secure-` or `__Host-`."),
        { type: "storage", kind: "cookies" },
      ],
    },
    {
      id: "browserspeicher", title: ["Speicher im Browser", "Browser storage"],
      blocks: [
        p("Einige Einstellungen und Entwürfe bleiben nur in deinem Browser. Sie werden nicht automatisch an uns gesendet. „Dauerhaft“ heißt: bis du sie löschst. „Tab“ heißt: bis du den Tab schließt. Endet ein Name mit Punkt oder Doppelpunkt, folgt die ID deines Kontos oder Servers.", "Some settings and drafts stay in your browser only. They are not sent to us automatically. “Permanent” means until you delete them. “Tab” means until you close the tab. If a name ends with a dot or colon, the ID of your account or server follows."),
        { type: "storage", kind: "browser" },
      ],
    },
    {
      id: "andere-anbieter", title: ["Andere Anbieter", "Other providers"],
      blocks: [
        ul(
          ["**Discord:** Bei der Anmeldung wechselst du zu discord.com. Dort setzt Discord eigene Cookies. Es gilt die [Datenschutzerklärung von Discord](https://discord.com/privacy).", "**Discord:** When you sign in, you go to discord.com, where Discord sets its own cookies. [Discord’s privacy policy](https://discord.com/privacy) applies."],
          ["**Cloudflare Turnstile:** Verlangt ein Server bei der Verifizierung die Browser-Prüfung, lädt die Seite ein Skript von Cloudflare. Es prüft Merkmale deines Browsers und kann dafür Daten auf deinem Gerät speichern. Auf anderen Seiten wird es nicht geladen. Mehr dazu in der [Datenschutzerklärung von Cloudflare](https://www.cloudflare.com/privacypolicy/).", "**Cloudflare Turnstile:** If a server requires the browser check during verification, the page loads a script from Cloudflare. It checks characteristics of your browser and may store data on your device for this. It is not loaded on other pages. See [Cloudflare’s privacy policy](https://www.cloudflare.com/privacypolicy/)."],
        ),
      ],
    },
    {
      id: "rechtsgrundlage", title: ["Warum wir nicht um Erlaubnis fragen", "Why we do not ask for permission"],
      blocks: [
        p("Speichern oder Auslesen auf deinem Gerät braucht grundsätzlich deine Einwilligung (§ 25 Abs. 1 TDDDG). Davon ausgenommen ist, was unbedingt erforderlich ist, um einen Dienst bereitzustellen, den du ausdrücklich nutzen willst (§ 25 Abs. 2 Nr. 2 TDDDG). Auf diese Ausnahme stützen wir uns: Die Einträge halten dich angemeldet, schützen Formulare, merken sich deine Auswahl oder sichern einen Entwurf.", "Storing or reading data on your device generally requires your consent (section 25(1) of the German TDDDG). An exception applies to what is strictly necessary to provide a service you explicitly want to use (section 25(2) no. 2 TDDDG). We rely on this exception: the entries keep you signed in, protect forms, remember your choices or save a draft."),
        p("Werden dabei personenbezogene Daten verarbeitet, stehen die Rechtsgrundlagen in der [Datenschutzerklärung](/privacy#rechtsgrundlagen). Führen wir jemals freiwillige Cookies ein, fragen wir dich vorher.", "Where personal data is processed, see the legal bases in the [privacy policy](/privacy#rechtsgrundlagen). If we ever introduce optional cookies, we will ask you first."),
      ],
    },
    {
      id: "bestaetigung", title: ["Was wir zu deiner Bestätigung speichern", "What we store about your confirmation"],
      blocks: [
        p("Schließt du den Hinweis, speichern wir eine Zufallskennung, den Zeitpunkt, die Fassung des Hinweises und die Seite, auf der er erschien. Bist du angemeldet, kommen Discord-ID und Name dazu. IP-Adresse und Browserkennung speichern wir dabei nicht. Nach 400 Tagen löschen wir den Eintrag, auf Anfrage früher.", "When you close the notice, we store a random ID, the time, the version of the notice and the page it appeared on. If you are signed in, we add your Discord ID and name. We do not store your IP address or browser identifier with it. We delete the entry after 400 days, or sooner if you ask."),
      ],
    },
    {
      id: "loeschen", title: ["Cookies löschen", "Deleting cookies"],
      blocks: [
        steps(
          ["Öffne die Einstellungen deines Browsers und suche nach „Websitedaten“ oder „Cookies“.", "Open your browser settings and look for “site data” or “cookies”."],
          ["Wähle diese Website aus und lösche die Daten.", "Select this website and delete its data."],
          ["Lade die Seite neu. Du bist dann abgemeldet, und Sprache, Design und Entwürfe sind zurückgesetzt.", "Reload the page. You are then signed out, and language, theme and drafts are reset."],
        ),
        p(`Blockierst du Cookies ganz, funktioniert die Anmeldung nicht. Fragen dazu beantworten wir unter [${EMAIL}](mailto:${EMAIL}).`, `If you block cookies entirely, signing in will not work. We answer questions at [${EMAIL}](mailto:${EMAIL}).`),
      ],
    },
  ],
};
