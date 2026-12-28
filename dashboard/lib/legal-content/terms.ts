import { ADDRESS, BRAND, EMAIL, OPERATOR, SUPPORT_INVITE } from "@/lib/legal";
import { note, p, steps, ul, type LegalDocument } from "./types";

const address = ADDRESS.replace(/\n/g, ", ");
const mail = `[${EMAIL}](mailto:${EMAIL})`;

/**
 * Boost Premium has its own consent text in bot/utils/premium_boosts.py.
 * Offers, periods and withdrawal must say the same in both places.
 */
export const terms: LegalDocument = {
  slug: "terms",
  path: "/terms",
  name: ["Nutzungsbedingungen", "Terms of Service"],
  headline: ["Nutzungsbedingungen", "Terms of Service"],
  intro: [
    `Die Regeln zwischen dir und uns, wenn du ${BRAND} nutzt.`,
    `The rules between you and us when you use ${BRAND}.`,
  ],
  about: ["Was du von CloudTIX erwarten kannst und welche Regeln gelten.", "What you can expect from CloudTIX and which rules apply."],
  cloudy: ["Alles Wichtige zur Nutzung von CloudTIX auf einen Blick.", "Everything important about using CloudTIX at a glance."],
  revisions: [
    {
      version: "2.1", date: "2026-12-28",
      summary: [
        "Widerruf: Die Schaltfläche heißt jetzt „Vertrag widerrufen“, ist über jede Seite erreichbar und liefert sofort eine Eingangsbestätigung.",
        "Withdrawal: the button is now called “Withdraw from contract”, can be reached from every page and provides an acknowledgement right away.",
      ],
    },
    {
      version: "2.0", date: "2026-12-28",
      summary: [
        "Neu geschrieben. Neu geregelt: eigene Inhalte, KI-Antworten, Coins, eigene Bots, Sperren mit Begründung und Änderungen. Boost-Premium und Widerruf bleiben inhaltlich gleich.",
        "Rewritten. New rules on your content, AI replies, coins, custom bots, suspensions with reasons and changes. Boost Premium and withdrawal remain the same in substance.",
      ],
    },
    { version: "1.0", date: "2026-10-30", summary: ["Fassung vor der Neufassung.", "Version before the rewrite."] },
  ],
  sections: [
    {
      id: "geltung", title: ["Wofür diese Bedingungen gelten", "What these terms cover"], aliases: ["read-worum-es-geht"],
      blocks: [
        p(`Diese Bedingungen gelten für den Discord-Bot ${BRAND}, die Website, das Dashboard und Premium. Sie sind zugleich unsere Allgemeinen Geschäftsbedingungen. Dein Vertragspartner ist ${OPERATOR}, ${address}, ${mail}.`, `These terms apply to the ${BRAND} Discord bot, the website, the dashboard and Premium. They are also our general terms and conditions. Your contracting party is ${OPERATOR}, ${address}, Germany, ${mail}.`),
        p("Der Vertrag kommt zustande, wenn du den Bot auf deinen Server einlädst oder dich im Dashboard anmeldest. Für Discord selbst gelten zusätzlich dessen [Nutzungsbedingungen](https://discord.com/terms) und [Community-Richtlinien](https://discord.com/guidelines).", "The contract is formed when you invite the bot to your server or sign in to the dashboard. Discord’s own [Terms of Service](https://discord.com/terms) and [Community Guidelines](https://discord.com/guidelines) also apply to Discord itself."),
      ],
    },
    {
      id: "leistung", title: ["Was du bekommst", "What you get"], aliases: ["read-was-erlaubt-ist"],
      blocks: [
        p(`${BRAND} ist in der Grundversion kostenlos. Du darfst den Bot auf deinen Servern einsetzen, privat, im Verein, in der Schule oder für dein Unternehmen. Welche Funktionen es gibt, zeigt die [Funktionsübersicht](/features).`, `The basic version of ${BRAND} is free. You may use the bot on your servers, privately, in a club, at school or for your business. See the [feature overview](/features) for what is available.`),
        p("Premium schaltet weitere Funktionen frei. Du erhältst es über Server-Boosts, Coins oder Codes. Wir verkaufen Premium derzeit nicht gegen Geld.", "Premium unlocks additional features. You get it through server boosts, coins or codes. We currently do not sell Premium for money."),
      ],
    },
    {
      id: "voraussetzungen", title: ["Was du dafür brauchst", "What you need"],
      blocks: [
        ul(
          ["Ein Discord-Konto und das Mindestalter, das Discord für dein Land festlegt, mindestens aber 13 Jahre.", "A Discord account and the minimum age Discord sets for your country, which is at least 13."],
          ["Bist du minderjährig, brauchst du für Boost-Premium die Zustimmung deiner Eltern.", "If you are a minor, you need your parents’ consent for Boost Premium."],
          ["Zum Einladen und Einrichten des Bots brauchst du die nötigen Rechte auf dem Discord-Server.", "To invite and set up the bot, you need the required permissions on the Discord server."],
        ),
        p("Halte dein Discord-Konto geschützt. Vermutest du, dass jemand anderes darüber auf das Dashboard zugreift, beende die Sitzungen unter [Mein Konto → Sicherheit](/konto#sicherheit).", "Keep your Discord account secure. If you think someone else is using it to access the dashboard, end the sessions under [My account → Security](/konto#sicherheit)."),
      ],
    },
    {
      id: "regeln", title: ["Was nicht erlaubt ist", "What is not allowed"], aliases: ["read-was-nicht-erlaubt-ist"],
      blocks: [
        ul(
          ["Andere belästigen, Spam oder Massennachrichten verschicken, Raids durchführen oder Sperren umgehen.", "Harassing others, sending spam or mass messages, running raids or evading bans."],
          ["Rechtswidrige Inhalte über den Bot, die Website oder Vorlagen verbreiten.", "Distributing illegal content through the bot, the website or templates."],
          ["Berechtigungen, Grenzen oder Premium-Prüfungen umgehen.", "Bypassing permissions, limits or Premium checks."],
          ["Den Dienst absichtlich überlasten oder Schnittstellen automatisiert abfragen, die nicht dafür vorgesehen sind.", "Deliberately overloading the service or automating requests to interfaces not intended for it."],
          ["Den Quellcode kopieren, veröffentlichen oder weitergeben. Rechte, die dir das Urheberrecht zwingend einräumt, bleiben bestehen.", "Copying, publishing or passing on the source code. Mandatory rights under copyright law remain unaffected."],
        ),
        p(`Hast du eine Sicherheitslücke gefunden? Melde sie an ${mail}, bevor du sie veröffentlichst.`, `Found a security vulnerability? Report it to ${mail} before you publish it.`),
      ],
    },
    {
      id: "serverteams", title: ["Verantwortung der Serverteams", "Responsibility of server teams"], aliases: ["read-verantwortung-der-server-administratoren"],
      blocks: [
        p("Wer den Bot einrichtet, entscheidet über Funktionen, Berechtigungen und Empfänger. Prüfe Schutzfunktionen und automatische Strafen, bevor du sie auf echte Mitglieder anwendest.", "Whoever sets up the bot decides on features, permissions and recipients. Test protection features and automatic punishments before you apply them to real members."),
        p("Informiere deine Mitglieder, wenn du Protokolle, Transkripte, Sprachstatistiken, KI-Funktionen oder zusätzliche Verifizierungen einschaltest. Ein Verweis auf unsere [Datenschutzerklärung](/privacy) hilft, ersetzt aber nicht die eigene Information.", "Tell your members when you turn on logs, transcripts, voice statistics, AI features or additional verification. A link to our [privacy policy](/privacy) helps but does not replace your own information."),
      ],
    },
    {
      id: "inhalte", title: ["Deine Inhalte", "Your content"], aliases: ["read-eigene-inhalte"],
      blocks: [
        p("Texte, Bilder und Einstellungen, die du eingibst, bleiben deine. Du erlaubst uns, sie zu speichern und anzuzeigen, soweit das für die jeweilige Funktion nötig ist. Diese Erlaubnis endet, wenn du den Inhalt löschst. Kopien in Sicherungen verschwinden mit der jeweiligen Sicherung.", "Texts, images and settings you enter remain yours. You allow us to store and display them as far as the feature requires. This permission ends when you delete the content. Copies in backups disappear with the backup."),
        p("Veröffentlichst du Ideen, Kommentare oder Vorlagen, können andere sie sehen und Vorlagen auf ihren Servern verwenden. Stelle nur ein, wozu du berechtigt bist.", "If you publish ideas, comments or templates, others can see them and use templates on their servers. Only post what you have the right to share."),
        p("Rechtswidrige Inhalte kannst du uns melden. Wie das geht, steht im [Impressum](/imprint#inhalte-melden).", "You can report illegal content to us. The [legal notice](/imprint#inhalte-melden) explains how."),
      ],
    },
    {
      id: "ki", title: ["KI-Antworten", "AI replies"],
      blocks: [
        p("Antworten der KI-Funktionen werden automatisch erzeugt und können falsch oder unvollständig sein. Prüfe sie, bevor du dich darauf verlässt, besonders bei rechtlichen, medizinischen oder finanziellen Fragen. Wie dabei Daten verarbeitet werden, steht in der [Datenschutzerklärung](/privacy#ki).", "Replies from AI features are generated automatically and can be wrong or incomplete. Check them before relying on them, especially for legal, medical or financial questions. The [privacy policy](/privacy#ki) explains how data is processed."),
      ],
    },
    {
      id: "boost-premium", title: ["Premium durch Server-Boosts", "Premium through server boosts"], aliases: ["read-premium"],
      blocks: [
        { type: "table",
          caption: ["Angebote", "Offers"],
          head: [["Boosts auf unserem Support-Server", "Boosts on our support server"], ["Premium", "Premium"], ["Prüfung", "Check"]],
          rows: [
            [["1 Boost", "1 boost"], ["2 Kalendermonate", "2 calendar months"], ["Automatisch", "Automatic"]],
            [["2 Boosts", "2 boosts"], ["5 Kalendermonate", "5 calendar months"], ["Durch das Team", "By our team"]],
          ] },
        ul(
          ["**Ablauf:** Du registrierst die Einlösung im Dashboard und bestätigst Angebot und Bedingungen. Danach hast du 21 Tage Zeit für den Boost. Neue Einlösungen sind nur möglich, solange das Dashboard sie anbietet.", "**Process:** You register the redemption in the dashboard and confirm the offer and terms. You then have 21 days to boost. New redemptions are possible only while the dashboard offers them."],
          ["**Haltefrist:** Die nötigen Boosts müssen mindestens 28 Tage am Stück bestehen.", "**Holding period:** The required boosts must stay active for at least 28 consecutive days."],
          ["**Beginn:** Premium startet mit der Freischaltung. Verlangst du keinen sofortigen Beginn, schalten wir frühestens nach 14 Tagen frei.", "**Start:** Premium begins on activation. Unless you request an immediate start, we activate it after 14 days at the earliest."],
          ["**Umfang:** Premium gehört deinem Discord-Konto und gilt für drei Server. Es verlängert sich nicht automatisch.", "**Scope:** Premium belongs to your Discord account and covers three servers. It does not renew automatically."],
          ["**Einmal je Boost-Phase:** Einen ununterbrochenen Boost-Zeitraum kannst du nur einmal einlösen.", "**Once per boosting period:** Each uninterrupted boosting period can be redeemed only once."],
        ),
        p("Discord zeigt uns nur, ob du boostest, nicht wie oft. Deshalb prüft unser Team zwei Boosts am Anfang und nach 28 Tagen. Bis zur Abschlussprüfung kann Premium pausieren. Endet ein Boost nachweislich zu früh, endet auch das dadurch erhaltene Premium. Wir teilen dir das per Discord-Nachricht und im Dashboard mit. Ein Ausfall der Discord-Schnittstelle gilt nicht als Nachweis.", "Discord only tells us whether you are boosting, not how many times. Our team therefore checks two boosts at the start and after 28 days. Premium can pause until the final check. If a boost demonstrably ends early, the Premium it earned ends as well. We tell you by Discord message and in the dashboard. An outage of Discord’s interface does not count as proof."),
        note("**Kosten.** CloudTIX nimmt kein Geld ein. Boosts oder Nitro können bei Discord Geld kosten und sich dort verlängern. Preis, Zahlung und Kündigung regelst du mit Discord.", "**Costs.** CloudTIX does not collect money. Boosts or Nitro can cost money at Discord and renew there. Price, payment and cancellation are between you and Discord."),
      ],
    },
    {
      id: "widerruf", title: ["Widerruf", "Right of withdrawal"],
      blocks: [
        p("Verbraucherinnen und Verbraucher können eine Boost-Einlösung innerhalb von 14 Tagen ab der Registrierung ohne Angabe von Gründen widerrufen. Beginnt eine gesetzliche Frist später oder läuft sie länger, gilt diese.", "Consumers can withdraw from a boost redemption within 14 days of registration without giving a reason. If a statutory period starts later or runs longer, that period applies."),
        steps(
          ["**Online:** Wähle [Vertrag widerrufen](/dashboard/premium/widerruf), prüfe die Angaben und tippe auf **Widerruf bestätigen**. Der Link steht auch in der Fußzeile und im Dashboard bei deiner Einlösung.", "**Online:** Choose [Withdraw from contract](/dashboard/premium/widerruf), check the details and select **Confirm withdrawal**. You also find the link in the footer and next to your redemption in the dashboard."],
          [`**Per E-Mail oder Brief:** Schreib an ${mail} oder an die oben genannte Anschrift.`, `**By email or letter:** Write to ${mail} or to the address above.`],
        ),
        p("Zur Fristwahrung genügt es, den Widerruf rechtzeitig abzusenden. Widerrufst du online, bekommst du unverzüglich eine Eingangsbestätigung mit dem Inhalt deiner Erklärung, Datum und Uhrzeit. Du kannst sie sofort speichern und erhältst sie zusätzlich als Discord-Nachricht. Mit dem Widerruf endet das Premium aus dieser Einlösung.", "It is enough to send the withdrawal before the period ends. If you withdraw online, you receive an acknowledgement without delay, containing your declaration, the date and the time. You can save it right away and also receive it as a Discord message. The Premium from this redemption ends with the withdrawal."),
        p("Verlangst du einen sofortigen Beginn, bleibt dein Widerrufsrecht bestehen. Ein Widerruf bei uns kündigt weder deinen Boost noch ein Nitro-Abonnement. Erstattungen dafür klärst du mit Discord.", "If you request an immediate start, you keep your right of withdrawal. Withdrawing with us does not cancel your boost or a Nitro subscription. Contact Discord about refunds for those."),
        p("Du kannst dieses Muster verwenden, musst es aber nicht:", "You may use this template, but you do not have to:"),
        { type: "quote", text: [
          `An ${OPERATOR}, ${address}, ${EMAIL}: Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über Boost-Premium. Registriert am: … Bestell-ID: … Discord-ID: … Name: … Anschrift: … Datum: … Unterschrift (nur bei Mitteilung auf Papier)`,
          `To ${OPERATOR}, ${address}, Germany, ${EMAIL}: I hereby withdraw from my contract for Boost Premium. Registered on: … Order ID: … Discord ID: … Name: … Address: … Date: … Signature (only if sent on paper)`,
        ] },
      ],
    },
    {
      id: "coins", title: ["Coins und Codes", "Coins and codes"],
      blocks: [
        p("Coins sammelst du kostenlos im Dashboard und löst sie für Premium-Tage ein. Sie haben keinen Geldwert, lassen sich nicht auszahlen und nicht übertragen. Codes aus Aktionen gelten zu den Bedingungen, die dort angegeben sind.", "You collect coins for free in the dashboard and redeem them for Premium days. They have no cash value and cannot be paid out or transferred. Promotional codes apply under the conditions stated with them."),
        p("Wer Coins oder Codes durch Täuschung, Automatisierung oder mehrere Konten sammelt, kann das dadurch erhaltene Guthaben verlieren.", "Anyone who collects coins or codes through deception, automation or multiple accounts can lose the balance gained that way."),
      ],
    },
    {
      id: "eigene-bots", title: ["Eigene Bots", "Custom bots"],
      blocks: [
        p("Betreiben wir für dich einen Bot unter deinem Namen, bleibst du Inhaber der Discord-Anwendung und verantwortlich für ihren Namen, ihr Bild und ihre Einhaltung der Discord-Regeln. Gib das Token nur in das dafür vorgesehene Feld ein. Du kannst die Verbindung jederzeit entfernen.", "If we run a bot under your name, you remain the owner of the Discord application and are responsible for its name, its image and its compliance with Discord’s rules. Enter the token only in the field provided. You can remove the connection at any time."),
      ],
    },
    {
      id: "verfuegbarkeit", title: ["Verfügbarkeit und Änderungen am Dienst", "Availability and changes to the service"], aliases: ["read-verfugbarkeit"],
      blocks: [
        p("Wir arbeiten daran, dass CloudTIX zuverlässig läuft, sagen aber keine bestimmte Verfügbarkeit zu. Wartungen und Störungen bei uns, bei Discord oder bei einem Hoster können zu Ausfällen führen. Den aktuellen Stand zeigt die [Statusseite](/status).", "We work to keep CloudTIX running reliably but do not promise a specific availability. Maintenance and disruptions on our side, at Discord or at a host can cause outages. The [status page](/status) shows the current state."),
        p("Wir können Funktionen ändern oder einstellen, wenn es einen triftigen Grund gibt: neue Vorgaben von Discord oder aus Gesetzen, Sicherheit, technische Umstellungen, Wegfall eines Dienstes, den wir nutzen, oder kaum genutzte Funktionen. Dir entstehen dadurch keine Kosten. Verschlechtert eine Änderung dein laufendes Premium mehr als nur unerheblich, informieren wir dich vorher per Discord-Nachricht. Deine gesetzlichen Rechte, den Vertrag zu beenden, bleiben bestehen.", "We may change or discontinue features for a valid reason: new requirements from Discord or the law, security, technical changes, the loss of a service we rely on, or features that are hardly used. This will not cost you anything. If a change makes your current Premium more than slightly worse, we tell you beforehand by Discord message. Your statutory rights to end the contract remain."),
        p(`Stellen wir CloudTIX ganz ein, kündigen wir das im [Support-Server](${SUPPORT_INVITE}) und auf der Website an, damit du deine Einstellungen [exportieren](/docs) kannst.`, `If we shut CloudTIX down entirely, we announce it on the [support server](${SUPPORT_INVITE}) and on the website so you can [export](/docs) your settings.`),
      ],
    },
    {
      id: "haftung", title: ["Haftung", "Liability"], aliases: ["read-haftung"],
      blocks: [
        ul(
          ["Wir haften unbeschränkt bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz und soweit wir eine Garantie übernommen haben.", "We are liable without limit for intent and gross negligence, for injury to life, body or health, under the German Product Liability Act and to the extent we have given a guarantee."],
          ["Bei einfacher Fahrlässigkeit haften wir nur, wenn wir eine wesentliche Vertragspflicht verletzen. Das sind Pflichten, die den Vertrag überhaupt erst ermöglichen und auf deren Einhaltung du vertrauen darfst. Die Haftung ist dann auf den vorhersehbaren, vertragstypischen Schaden begrenzt.", "In cases of simple negligence, we are liable only if we breach an essential contractual obligation. These are obligations that make the contract possible in the first place and that you may rely on. Liability is then limited to the foreseeable damage typical for this type of contract."],
          ["Im Übrigen ist die Haftung für einfache Fahrlässigkeit ausgeschlossen. Das gilt auch zugunsten der Personen, die für uns arbeiten.", "Otherwise, liability for simple negligence is excluded. This also applies for the benefit of people working for us."],
        ),
        p("Deine gesetzlichen Rechte bei Mängeln digitaler Produkte und deine Datenschutzrechte bleiben davon unberührt. Sichere wichtige Einstellungen trotzdem regelmäßig mit einem [Backup](/docs).", "Your statutory rights regarding defects in digital products and your data protection rights remain unaffected. Still, protect important settings with regular [backups](/docs)."),
      ],
    },
    {
      id: "sperre", title: ["Beenden und Sperren", "Ending use and suspensions"],
      blocks: [
        p("Du kannst jederzeit aufhören: Entferne den Bot von deinem Server oder [lösche dein Konto](/konto#gefahrenbereich). Wir können die kostenlose Nutzung mit einer Frist von 14 Tagen beenden.", "You can stop at any time: remove the bot from your server or [delete your account](/konto#gefahrenbereich). We can end free use with 14 days’ notice."),
        p("Verstößt du gegen diese Bedingungen, können wir Inhalte entfernen oder dich oder einen Server sperren. Wir wählen das mildeste Mittel, das ausreicht, und warnen vorher, sofern keine Gefahr droht. Du erfährst den Grund und kannst widersprechen: mit einer E-Mail an " + mail + ". Dein Fall wird dann noch einmal von einem Menschen geprüft.", "If you violate these terms, we can remove content or suspend you or a server. We choose the mildest measure that is sufficient and warn you first unless there is an immediate risk. You are told the reason and can object by emailing " + mail + ". A person will then review your case again."),
      ],
    },
    {
      id: "aenderungen", title: ["Änderungen dieser Bedingungen", "Changes to these terms"], aliases: ["read-anderungen-dieser-bedingungen"],
      blocks: [
        p(`Neue Fassungen veröffentlichen wir auf dieser Seite und kündigen wesentliche Änderungen mindestens 14 Tage vorher im [Support-Server](${SUPPORT_INVITE}) an. Sie gelten nur für die Zukunft. Bist du nicht einverstanden, kannst du die Nutzung beenden.`, `We publish new versions on this page and announce significant changes on the [support server](${SUPPORT_INVITE}) at least 14 days in advance. They apply only to the future. If you do not agree, you can stop using the service.`),
        p("Für laufendes Boost-Premium gilt die Fassung, die du bei der Einlösung bestätigt hast. Du kannst sie im Dashboard herunterladen.", "For current Boost Premium, the version you confirmed when redeeming applies. You can download it in the dashboard."),
      ],
    },
    {
      id: "schluss", title: ["Anwendbares Recht", "Applicable law"], aliases: ["read-schlussbestimmungen"],
      blocks: [
        p("Es gilt deutsches Recht ohne das UN-Kaufrecht. Lebst du als Verbraucherin oder Verbraucher in einem anderen EU-Land, behältst du den Schutz der zwingenden Vorschriften deines Wohnsitzlandes. Ist eine Regelung unwirksam, gelten die übrigen weiter und an ihre Stelle tritt das Gesetz.", "German law applies, excluding the UN Convention on Contracts for the International Sale of Goods. If you are a consumer living in another EU country, you keep the protection of the mandatory rules of your country of residence. If a provision is invalid, the others remain in force and statutory law takes its place."),
        p(`Fragen beantworten wir unter ${mail} oder im [Support-Server](${SUPPORT_INVITE}). Diese Bedingungen gibt es auf Deutsch und Englisch. Bei Unterschieden gilt die deutsche Fassung.`, `We answer questions at ${mail} or on the [support server](${SUPPORT_INVITE}). These terms are available in German and English. The German version prevails if they differ.`),
      ],
    },
  ],
};
