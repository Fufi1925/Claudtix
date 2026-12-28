import { ADDRESS, BRAND, DISCORD_CONTACT_NAME, DISCORD_CONTACT_URL, EMAIL, HOSTER, OPERATOR, RESPONSIBLE, SUPPORT_INVITE } from "@/lib/legal";
import { HOSTING_PARTNER_URL } from "@/lib/hosting-partner";
import { p, steps, ul, type LegalDocument } from "./types";

const address = ADDRESS.replace(/\n/g, ", ");

/** Provider details come from lib/legal.ts. Nothing here is assumed or filled in. */
export const imprint: LegalDocument = {
  slug: "imprint",
  path: "/imprint",
  name: ["Impressum", "Legal notice"],
  headline: ["Impressum", "Legal notice"],
  intro: [
    `Anbieter von ${BRAND}: Discord-Bot, Website und Dashboard.`,
    `Provider of ${BRAND}: Discord bot, website and dashboard.`,
  ],
  about: ["Wer CloudTIX betreibt und wie du uns erreichst.", "Who runs CloudTIX and how to reach us."],
  cloudy: ["Hier erfährst du, wer hinter CloudTIX steckt.", "Here you can find out who is behind CloudTIX."],
  revisions: [
    {
      version: "2.0", date: "2026-12-28",
      summary: ["Neu geschrieben. Ergänzt: Kontaktstelle nach dem Digital Services Act und Meldung rechtswidriger Inhalte.", "Rewritten. Added: point of contact under the Digital Services Act and how to report illegal content."],
    },
    { version: "1.0", date: "2026-10-30", summary: ["Anbieterangaben und Kontakt.", "Provider details and contact."] },
  ],
  sections: [
    {
      id: "anbieter", title: ["Anbieter", "Provider"],
      blocks: [
        p("Angaben nach § 5 Digitale-Dienste-Gesetz (DDG).", "Information under section 5 of the German Digital Services Act (DDG)."),
        { type: "facts", rows: [
          { label: ["Betreiber", "Operator"], value: [OPERATOR, OPERATOR] },
          { label: ["Anschrift", "Address"], value: [address, `${address}, Germany`] },
          { label: ["Verantwortlich für den Inhalt", "Responsible for content"], value: [RESPONSIBLE, RESPONSIBLE] },
        ] },
      ],
    },
    {
      id: "kontakt", title: ["Kontakt", "Contact"],
      blocks: [
        { type: "facts", rows: [
          { label: ["E-Mail", "Email"], value: [`[${EMAIL}](mailto:${EMAIL})`, `[${EMAIL}](mailto:${EMAIL})`] },
          { label: ["Discord", "Discord"], value: [`[${DISCORD_CONTACT_NAME}](${DISCORD_CONTACT_URL})`, `[${DISCORD_CONTACT_NAME}](${DISCORD_CONTACT_URL})`] },
          { label: ["Hilfe zum Bot", "Help with the bot"], value: [`[Support-Server](${SUPPORT_INVITE})`, `[Support server](${SUPPORT_INVITE})`] },
        ] },
        p("Rechtliche Anliegen schickst du am besten per E-Mail. Dann liegen sie beiden Seiten schriftlich vor.", "Please send legal matters by email, so both sides have them in writing."),
      ],
    },
    {
      id: "kontaktstelle", title: ["Kontaktstelle nach dem Digital Services Act", "Point of contact under the Digital Services Act"],
      blocks: [
        p(`Behörden der Mitgliedstaaten, die EU-Kommission und das Europäische Gremium für digitale Dienste (Art. 11 DSA) sowie alle Nutzerinnen und Nutzer (Art. 12 DSA) erreichen uns unter [${EMAIL}](mailto:${EMAIL}). Du kannst auf Deutsch oder Englisch schreiben.`, `Authorities of the Member States, the European Commission and the European Board for Digital Services (Article 11 DSA) and all users (Article 12 DSA) can reach us at [${EMAIL}](mailto:${EMAIL}). You can write in German or English.`),
      ],
    },
    {
      id: "inhalte-melden", title: ["Rechtswidrige Inhalte melden", "Reporting illegal content"],
      blocks: [
        p(`Auf ${BRAND} können andere Personen Inhalte veröffentlichen, zum Beispiel Ideen, Kommentare und Servervorlagen. Hältst du einen davon für rechtswidrig, schreib an [${EMAIL}](mailto:${EMAIL}). Nenne bitte:`, `People can publish content on ${BRAND}, for example ideas, comments and server templates. If you believe something is illegal, write to [${EMAIL}](mailto:${EMAIL}). Please include:`),
        steps(
          ["die genaue Adresse (URL) oder die Stelle, an der der Inhalt steht,", "the exact address (URL) or place where the content appears,"],
          ["warum du ihn für rechtswidrig hältst,", "why you believe it is illegal,"],
          ["deinen Namen und deine E-Mail-Adresse. Bei Hinweisen auf sexuellen Missbrauch von Kindern sind diese Angaben nicht nötig.", "your name and email address. You can leave these out when reporting child sexual abuse material."],
        ),
        p("Wir bestätigen den Eingang, prüfen den Hinweis und teilen dir die Entscheidung mit. Nachrichten auf einem Discord-Server meldest du dem Serverteam oder direkt bei Discord. Darauf haben wir keinen Einfluss.", "We confirm receipt, review the report and tell you what we decided. Report messages on a Discord server to that server’s team or to Discord. We have no control over them."),
      ],
    },
    {
      id: "rechte", title: ["Marken und Rechte", "Trademarks and rights"],
      blocks: [
        ul(
          [`${BRAND} ist ein eigenständiges Angebot. Es wird nicht von Discord betrieben, unterstützt oder geprüft. Discord ist eine Marke der Discord Inc.`, `${BRAND} is an independent service. It is not operated, endorsed or reviewed by Discord. Discord is a trademark of Discord Inc.`],
          ["Name, Logo, Texte, Grafiken, die Figur Cloudy und der Quellcode sind geschützt. Der Quellcode steht unter keiner freien Lizenz.", "The name, logo, texts, graphics, the Cloudy character and the source code are protected. The source code is not under an open licence."],
          [`Der Bot läuft beim Hosting-Partner [${HOSTER}](${HOSTING_PARTNER_URL}), die Website bei Vercel.`, `The bot runs at our hosting partner [${HOSTER}](${HOSTING_PARTNER_URL}), the website at Vercel.`],
        ),
      ],
    },
  ],
};
