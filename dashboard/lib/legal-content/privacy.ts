import { ADDRESS, BRAND, EMAIL, HOSTER, OPERATOR, SUPPORT_INVITE } from "@/lib/legal";
import { note, p, steps, ul, type LegalDocument } from "./types";

const address = ADDRESS.replace(/\n/g, ", ");
const mail = `[${EMAIL}](mailto:${EMAIL})`;

/**
 * Every statement here describes what the code does. When a feature starts to
 * store, share or delete data differently, change the text in the same commit
 * and add a revision. docs/dashboard/rechtliches.md lists the sources.
 */
export const privacy: LegalDocument = {
  slug: "privacy",
  path: "/privacy",
  name: ["Datenschutz", "Privacy"],
  headline: ["Datenschutzerklärung", "Privacy policy"],
  intro: [
    `Was ${BRAND} über dich speichert, wofür und wie lange. Und wie du deine Daten einsiehst oder löschen lässt.`,
    `What ${BRAND} stores about you, why and for how long. And how to view your data or have it deleted.`,
  ],
  about: ["Welche Daten wir verarbeiten, wie lange und welche Rechte du hast.", "Which data we process, for how long and what rights you have."],
  cloudy: ["Hier erfährst du, wie wir mit deinen Daten umgehen.", "Here you can find out how we handle your data."],
  revisions: [
    { version: "2.11", date: "2027-01-02", summary: ["Ergänzt: Vorfälle und Ausnahmen von Anti-Nuke und AutoMod sowie eigene Banner.", "Added: incidents and exceptions of Anti-Nuke and AutoMod, and own banners."] },
    { version: "2.10", date: "2027-01-02", summary: ["Ergänzt: Warteliste und Ausnahmen der Auto-Rollen.", "Added: waiting list and exceptions of auto roles."] },
    { version: "2.9", date: "2027-01-02", summary: ["Ergänzt: Vanity-Rollen und Benachrichtigungen zu YouTube, Twitch und TikTok. Entfernt: Sprachrollen.", "Added: vanity roles and notifications for YouTube, Twitch and TikTok. Removed: voice channel roles."] },
    { version: "2.8", date: "2027-01-01", summary: ["Präzisiert: Was CloudTIX zu einem eigenen Bot speichert und wann Token und Verbindung gelöscht werden.", "Clarified: what CloudTIX stores about a custom bot and when the token and connection are deleted."] },
    { version: "2.7", date: "2027-01-01", summary: ["Ergänzt: Was CloudTIX zu Server-Boosts und Beitritten über Einladungen speichert.", "Added: what CloudTIX stores about server boosts and joins through invites."] },
    { version: "2.6", date: "2027-01-01", summary: ["Ergänzt: Was CloudTIX speichert, wenn jemand im Honeypot-Kanal schreibt.", "Added: what CloudTIX stores when someone writes in a honeypot channel."] },
    { version: "2.5", date: "2027-01-01", summary: ["Ergänzt: Was CloudTIX speichert, wenn ein Serverteam jemanden ins Jail setzt.", "Added: what CloudTIX stores when a server team puts someone in jail."] },
    { version: "2.4", date: "2026-12-31", summary: ["Erklärt, wie du Cloudys Outfits speicherst und welche Daten ein Outfit-Code enthält.", "Explains how you save Cloudy’s outfits and what information an outfit code contains."] },
    { version: "2.3", date: "2026-12-30", summary: ["Ergänzt: Was Cloudy beim Bedienen des Dashboards übermittelt und protokolliert.", "Added: what Cloudy transmits and records when using the dashboard."] },
    { version: "2.2", date: "2026-12-30", summary: ["Ergänzt: Beta Ticket-KI und Support-Informationen in Tickets auf unserem Support-Server.", "Added: beta ticket AI and support information in tickets on our support server."] },
    { version: "2.1", date: "2026-12-28", summary: ["Ergänzt: Angaben, die wir bei einem Widerruf von Boost-Premium speichern.", "Added: the details we store when you withdraw from Boost Premium."] },
    {
      version: "2.0", date: "2026-12-28",
      summary: [
        "Neu geschrieben und mit dem Programmcode abgeglichen. Genauer beschrieben: Sicherheitsprotokolle mit IP-Adressen, Länderstatistik der Startseite, externe Dienste, Speicherfristen und das Entfernen des Bots.",
        "Rewritten and checked against the source code. Described more precisely: security logs with IP addresses, country statistics on the homepage, external services, retention periods and what happens when the bot is removed.",
      ],
    },
    { version: "1.0", date: "2026-10-30", summary: ["Fassung vor der Neufassung.", "Version before the rewrite."] },
  ],
  sections: [
    {
      id: "kurzfassung", title: ["Das Wichtigste", "The essentials"], aliases: ["read-kurzfassung"],
      blocks: [
        ul(
          ["**Discord-ID statt Name.** Fast alles, was der Bot speichert, hängt an deiner Discord-ID. Dein Passwort bekommen wir nie.", "**Discord ID, not your name.** Almost everything the bot stores is linked to your Discord ID. We never receive your password."],
          ["**Keine Werbung.** Wir verkaufen keine Daten und setzen keine Werbe- oder Tracking-Dienste ein.", "**No advertising.** We do not sell data and do not use advertising or tracking services."],
          ["**Nachrichten nur, wo es nötig ist.** Der Bot liest Nachrichten für Funktionen, die ein Serverteam einschaltet, etwa Tickets, AutoMod oder KI. Ein allgemeines Archiv gibt es nicht.", "**Messages only where needed.** The bot reads messages for features a server team turns on, such as tickets, AutoMod or AI. There is no general archive."],
          ["**Du hast Zugriff.** Unter [Mein Konto](/konto#datenschutz) lädst du deine Daten herunter oder beantragst die Löschung.", "**You have access.** Under [My account](/konto#datenschutz) you can download your data or request deletion."],
        ),
      ],
    },
    {
      id: "verantwortlich", title: ["Wer verantwortlich ist", "Who is responsible"], aliases: ["read-verantwortlich"],
      blocks: [
        p(`Verantwortlich im Sinne der DSGVO ist ${OPERATOR}, ${address}, ${mail}. Weitere Angaben stehen im [Impressum](/imprint).`, `The controller under the GDPR is ${OPERATOR}, ${address}, Germany, ${mail}. See the [legal notice](/imprint) for more.`),
        p(`Auf jedem Discord-Server entscheidet das Serverteam selbst, welche Funktionen von ${BRAND} laufen, was protokolliert wird und wer es sieht. Für diese Entscheidungen ist das Serverteam verantwortlich. Du kannst dich mit Fragen dazu an das Team oder an uns wenden.`, `On each Discord server, the server team decides which ${BRAND} features run, what is logged and who can see it. The server team is responsible for those decisions. You can ask the team or us about them.`),
      ],
    },
    {
      id: "website", title: ["Wenn du die Website besuchst", "When you visit the website"], aliases: ["read-ip-adressen"],
      blocks: [
        p("Beim Aufruf verarbeitet unser Hoster Vercel technische Verbindungsdaten: IP-Adresse, Zeitpunkt, aufgerufene Adresse und Angaben deines Browsers. Ohne sie lässt sich keine Seite ausliefern.", "When you open a page, our host Vercel processes technical connection data: IP address, time, address requested and details sent by your browser. No page can be delivered without them."),
        p("**Schutz vor Angriffen.** Unsere Firewall prüft jede Anfrage anhand von IP-Adresse, Land, Browserkennung, aufgerufener Seite und, falls du angemeldet bist, deiner Discord-ID. Gespeichert wird nur, was auffällt oder gesperrt wird. Diese Einträge löschen wir nach 90 Tagen. Dauerhafte Sperren bleiben bestehen, bis wir sie aufheben.", "**Protection against attacks.** Our firewall checks each request using the IP address, country, browser identifier, page requested and, if you are signed in, your Discord ID. We store only requests that stand out or are blocked. These entries are deleted after 90 days. Permanent blocks remain until we lift them."),
        p("**Länderstatistik.** Die Startseite zählt Aufrufe pro Land und zeigt sie auf einer Weltkarte. Damit niemand mehrfach zählt, merken wir uns einen Fingerabdruck deiner IP-Adresse, der mit einem geheimen Schlüssel berechnet wird. Er ist für höchstens zehn Minuten wirksam und wird bei der nächsten Zählung gelöscht, sobald er älter als eine Stunde ist. Dauerhaft bleiben nur Tag, Land und Anzahl. Das Land liefert in der Regel unser Hoster. Fehlt es, fragen wir es mit der IP-Adresse beim Dienst country.is ab.", "**Country statistics.** The homepage counts visits per country and shows them on a world map. To avoid counting anyone twice, we keep a fingerprint of your IP address calculated with a secret key. It is used for up to ten minutes and removed at the next count once it is older than an hour. Only the day, country and number remain. The country usually comes from our host. If it is missing, we look it up by IP address with the service country.is."),
        p("**Bilder von Discord.** Profilbilder und Servericons lädt dein Browser direkt von Discord. Discord erhält dabei deine IP-Adresse.", "**Images from Discord.** Your browser loads profile pictures and server icons directly from Discord. Discord receives your IP address in the process."),
        p("Welche Cookies und Browserspeicher wir nutzen, steht in der [Cookie-Richtlinie](/cookies).", "See the [cookie policy](/cookies) for the cookies and browser storage we use."),
      ],
    },
    {
      id: "konto", title: ["Wenn du dich anmeldest", "When you sign in"], aliases: ["read-anmeldung-am-dashboard", "read-dashboard-anmeldehistorie", "read-owner-louckup-im-admin-dashboard"],
      blocks: [
        p("Du meldest dich über Discord an. Discord übermittelt uns nach deiner Zustimmung dein Profil (ID, Name, Avatar) und die Liste deiner Server mit deinen Rechten dort. Deine E-Mail-Adresse fragen wir bei der Dashboard-Anmeldung nicht ab.", "You sign in through Discord. After you agree, Discord sends us your profile (ID, name, avatar) and the list of your servers with your permissions there. We do not request your email address for the dashboard."),
        p("Freiwillig kannst du bei der Anmeldung zusätzlich verknüpfte Konten und deine eigenen Servermitgliedschaften freigeben. Ohne diese Freigabe funktioniert das Dashboard genauso.", "When signing in, you can also choose to share connected accounts and your own server memberships. The dashboard works the same without them."),
        p("Wir speichern:", "We store:"),
        ul(
          ["**Kontoeintrag:** Discord-ID, Name, Avatar, erste und letzte Anmeldung, Zahl der Anmeldungen und zuletzt geöffneter Bereich.", "**Account entry:** Discord ID, name, avatar, first and latest sign-in, number of sign-ins and the last area opened."],
          ["**Anmeldeverlauf:** Zeitpunkt, grobe Angabe zu Browser und Gerät und das Ziel nach der Anmeldung. Höchstens 200 Einträge, höchstens 90 Tage, ohne IP-Adresse.", "**Sign-in history:** time, broad browser and device label and the destination after signing in. Up to 200 entries, up to 90 days, without IP address."],
          ["**Momentaufnahme für den Support:** nach einer Anmeldung oder Verifizierung das zuletzt freigegebene Profil, die Serverliste und deine freiwilligen Freigaben. Standardmäßig 24 Stunden, höchstens 7 Tage. Einsehen können sie nur die Inhaber nach einer zusätzlichen Prüfung per Authenticator-App. Jeder Abruf wird 90 Tage lang protokolliert.", "**Support snapshot:** after a sign-in or verification, the profile last shared, the server list and anything you chose to share. 24 hours by default, 7 days at most. Only the owners can view it after an additional check with an authenticator app. Each access is logged for 90 days."],
          ["**Ereignisse deines Kontos:** erteilte Freigaben und Ergebnisse von Verifizierungen. Höchstens 1.000 Einträge, höchstens 90 Tage.", "**Account events:** permissions granted and verification results. Up to 1,000 entries, up to 90 days."],
          ["**Deine Einstellungen:** Sprache, Design, Zeitzone, Formate und Cloudys Aussehen.", "**Your settings:** language, theme, time zone, formats and Cloudy’s look."],
          ["**Cloudys Kleiderschrank.** Wenn du ein Outfit speicherst, gehören der Name, die ausgewählten Teile und die Markierung als Favorit zu deinem Konto. Wir speichern sie, bis du das Outfit löschst oder deine Kontodaten gelöscht werden. Beim Teilen enthält der Code nur die Auswahl der Teile. Andere können eine eigene Kopie behalten, auch wenn du das Original löschst.", "**Cloudy’s wardrobe.** When you save an outfit, its name, selected items and favourite status are linked to your account. We keep them until you delete the outfit or your account data is erased. The code you share contains only the item selection. Others can keep a copy even if you delete the original."],
        ),
        p("Bei der Bearbeitung einer Supportanfrage kann ein Inhaber außerdem öffentliche Angaben ergänzen: dein öffentliches Discord-Profil, deine Rollen auf gemeinsamen Servern und bei einer öffentlich sichtbaren, bestätigten Verknüpfung dein GitHub-Profil. Diese Ergänzungen speichern wir nicht.", "While handling a support request, an owner can also add public details: your public Discord profile, your roles on shared servers and, if you have a public verified connection, your GitHub profile. We do not store these additions."),
      ],
    },
    {
      id: "bot", title: ["Wenn du auf einem Server mit CloudTIX bist", "When you are on a server that uses CloudTIX"],
      aliases: ["read-was-der-bot-speichert", "read-was-der-bot-nicht-speichert", "read-voice-stats"],
      blocks: [
        p("Der Bot speichert Server-, Kanal- und Rollen-IDs, die Einstellungen des Serverteams und die Texte, die das Team selbst eingibt. Über einzelne Mitglieder speichert er nur, was die eingeschalteten Funktionen brauchen:", "The bot stores server, channel and role IDs, the server team’s settings and the texts the team enters. About individual members, it stores only what the active features need:"),
        { type: "table",
          caption: ["Daten je Funktion", "Data per feature"],
          head: [["Funktion", "Feature"], ["Gespeicherte Daten", "Data stored"], ["Dauer", "Duration"]],
          rows: [
            [["Tickets", "Tickets"], ["Ersteller, Bearbeiter, Kategorie, Status, Bewertung", "Creator, assignee, category, status, rating"], ["Bis zur Löschung", "Until deleted"]],
            [["Ticket-Transkript", "Ticket transcript"], ["Alle Nachrichten des Tickets mit Namen, Zeitpunkt und Links zu Anhängen", "All ticket messages with names, times and links to attachments"], ["90 Tage", "90 days"]],
            [["Moderation", "Moderation"], ["Verwarnungen und Fälle mit Grund, Zeitpunkt und ausführender Person", "Warnings and cases with reason, time and acting person"], ["Bis zur Löschung durch das Serverteam", "Until deleted by the server team"]],
            [["Jail", "Jail"], ["Entzogene Rollen, Grund, Beginn, Ende und beteiligte Teammitglieder", "Roles taken away, reason, start, end and the team members involved"], ["Rollen bis zur Freilassung, beendete Einträge 180 Tage", "Roles until release, finished entries for 180 days"]],
            [["Auto-Rollen", "Auto roles"], ["Discord-ID und offene Rollen von Mitgliedern, die noch auf ihre Rollen warten, und vom Serverteam ausgenommene Nutzer. Dazu die Zahl der vergebenen Rollen je Tag, ohne Namen", "Discord ID and open roles of members who still wait for their roles, and users excluded by the server team. Also the number of roles given per day, without names"], ["Bis die Rollen vergeben sind oder das Mitglied den Server verlässt, Ausnahmen bis zur Änderung, Zahlen 30 Tage", "Until the roles are given or the member leaves the server, exceptions until changed, numbers 30 days"]],
            [["Vanity-Rollen", "Vanity roles"], ["Wer durch welchen Statustext eine Rolle hat, und wann sie vergeben oder entfernt wurde. Der übrige Inhalt deines Discord-Status wird nur geprüft und nicht gespeichert. Dazu vom Serverteam ausgenommene Mitglieder", "Who has a role through which status text, and when it was given or removed. The rest of your Discord status is only checked and not stored. Also members exempted by the server team"], ["Zuordnung, solange die Rolle besteht, Verlauf 30 Tage, Ausnahmen bis zur Änderung", "Assignment while the role lasts, history 30 days, exemptions until changed"]],
            [["Creator, denen ein Server folgt", "Creators a server follows"], ["Öffentlicher Name, Kanal-ID, Profilbild und gemeldete Inhalte. Bei TikTok zusätzlich verschlüsselte Zugangstokens, nachdem der Creator bei TikTok zugestimmt hat", "Public name, channel ID, profile picture and announced content. For TikTok also encrypted access tokens after the creator agreed at TikTok"], ["Bis der letzte Server den Creator entfernt, gesendete Meldungen 30 Tage. TikTok-Tokens werden dann gelöscht und der Widerruf bei TikTok angefragt", "Until the last server removes the creator, sent messages 30 days. TikTok tokens are then deleted and revocation is requested at TikTok"]],
            [["Server-Boosts", "Server boosts"], ["Wer wann boostet oder aufhört, Anzahl der Boosts und ob die Nachricht ankam", "Who starts or stops boosting and when, number of boosts and whether the message arrived"], ["180 Tage", "180 days"]],
            [["Einladungs-Log", "Invite log"], ["Wer wann über welche Einladung beigetreten ist, wer eingeladen hat und wann jemand den Server verlässt", "Who joined when through which invite, who invited them and when somebody leaves"], ["Bis 90 Tage nach dem Verlassen des Servers", "Until 90 days after leaving the server"]],
            [["Anti-Nuke", "Anti-Nuke"], ["Discord-ID, Name, Zeitpunkt, Art und Zahl der Änderungen und die Maßnahme, wenn jemand den Schutz auslöst. Dazu vom Serverteam festgelegte Ausnahmen und Vertrauenspersonen", "Discord ID, name, time, kind and number of changes and the action when someone triggers the protection. Also exceptions and trusted people chosen by the server team"], ["Vorfälle 90 Tage, Ausnahmen bis zur Änderung", "Incidents for 90 days, exceptions until changed"]],
            [["AutoMod", "AutoMod"], ["Discord-ID, Name, Zeitpunkt, Kanal, Regel, Zahl der Nachrichten und Maßnahme bei einem Verstoß. Kein Nachrichtentext", "Discord ID, name, time, channel, rule, number of messages and the action after a violation. No message text"], ["30 Tage", "30 days"]],
            [["Eigenes Banner", "Own banner"], ["Bild oder Link, den ein Serverteam für die Nachrichten des Bots hochlädt. Das Bild ist über seine Adresse öffentlich abrufbar, weil Discord es dort lädt", "Picture or link a server team uploads for the bot’s messages. The picture is publicly available at its address because Discord loads it there"], ["Bis zur Änderung oder Entfernung", "Until changed or removed"]],
            [["Honeypot", "Honeypot"], ["Discord-ID, Name, Zeitpunkt, Zahl der Nachrichten und Maßnahme, wenn jemand im Köderkanal schreibt. Kein Nachrichtentext. Dazu vom Serverteam ausgenommene Mitglieder", "Discord ID, name, time, number of messages and the action when someone writes in the bait channel. No message text. Also members exempted by the server team"], ["Vorfälle 30 Tage, Ausnahmen bis zur Änderung, Summen ohne Personenbezug dauerhaft", "Incidents for 30 days, exemptions until changed, totals without personal reference permanently"]],
            [["Level", "Levels"], ["Erfahrungspunkte, Level, Anzahl der Nachrichten", "Experience points, level, number of messages"], ["Bis zur Löschung", "Until deleted"]],
            [["Voice Stats", "Voice Stats"], ["Kanal und Verbindungszeiten, kein Ton", "Channel and connection times, no audio"], ["Bis zu 366 Tage", "Up to 366 days"]],
            [["Anonymer Chat", "Anonymous chat"], ["Wer welche Nachricht geschrieben hat, sichtbar für das Serverteam", "Who wrote which message, visible to the server team"], ["30 Tage, vom Serverteam änderbar", "30 days, adjustable by the server team"]],
            [["Teamverwaltung", "Team management"], ["Schichten, Pausen, Abmeldungen mit Grund, Bewerbungen", "Shifts, breaks, absences with reason, applications"], ["Bis zur Löschung", "Until deleted"]],
            [["Roleplay-Assistent", "Roleplay assistant"], ["Zuordnung zum Roblox-Konto, ausgewertete Spielereignisse", "Link to your Roblox account, analysed game events"], ["Ereignisse 90 Tage", "Events for 90 days"]],
            [["Support-Warteraum", "Support waiting room"], ["Wartende Person, Bearbeiter, Notizen, Bewertung", "Person waiting, assignee, notes, rating"], ["Bis zur Löschung", "Until deleted"]],
            [["Server-Backup", "Server backup"], ["Aufbau und Einstellungen. Mit Premium auf Wunsch bis zu 500 Nachrichten", "Structure and settings. With Premium, optionally up to 500 messages"], ["Bis zur Löschung oder Ablösung durch neuere Backups", "Until deleted or replaced by newer backups"]],
          ] },
        p("**Protokollkanäle.** Schaltet ein Serverteam „Logging“ ein, schreibt der Bot Ereignisse wie gelöschte oder bearbeitete Nachrichten in einen Kanal auf diesem Server. Sie liegen dann bei Discord und nicht in unserer Datenbank. Das Serverteam ist dafür selbst verantwortlich und muss die Mitglieder informieren.", "**Log channels.** If a server team turns on logging, the bot writes events such as deleted or edited messages to a channel on that server. They are then stored by Discord, not in our database. The server team is responsible for this and must inform its members."),
        p("**Kurz im Arbeitsspeicher.** Für AutoMod prüft der Bot neue und bearbeitete Nachrichten, ohne sie zu speichern. Um Spam zu erkennen, merkt er sich die letzten Nachrichten je Mitglied bis zu zwei Minuten im Arbeitsspeicher. Die letzte gelöschte Nachricht je Kanal bleibt im Arbeitsspeicher, bis die nächste sie ersetzt oder der Bot neu startet. Moderatoren können sie abrufen.", "**Briefly in memory.** For AutoMod, the bot checks new and edited messages without storing them. To recognise spam, it keeps a member’s latest messages in memory for up to two minutes. The last deleted message per channel stays in memory until the next one replaces it or the bot restarts. Moderators can view it."),
        p("**Betrieb.** Wir zählen, wie oft ein Befehl pro Server und Tag genutzt wird. Ist unser internes Befehlsprotokoll eingerichtet, erfasst es zusätzlich, wer einen Befehl wo ausgeführt hat, in einem nicht öffentlichen Discord-Kanal.", "**Operation.** We count how often a command is used per server and day. If our internal command log is set up, it also records who ran a command and where, in a private Discord channel."),
      ],
    },
    {
      id: "verifizierung", title: ["Wenn du dich auf einem Server verifizierst", "When you verify on a server"], aliases: ["read-verifizierung-und-optionaler-user-pull"],
      blocks: [
        p("Für die Verifizierung gibst du über Discord dein Profil und deine Serverliste frei. Je nach Einstellung fragen wir zusätzlich nach verknüpften Konten und deinen eigenen Mitgliedschaftsdaten. Discord zeigt dir vorher, was angefragt wird. Wir speichern Server, Discord-ID, Methode und Zeitpunkt.", "To verify, you share your profile and server list through Discord. Depending on the settings, we also ask for connected accounts and your own membership details. Discord shows you what is requested first. We store the server, Discord ID, method and time."),
        p("Das Serverteam kann zusätzliche Prüfungen einschalten:", "The server team can turn on additional checks:"),
        ul(
          ["**Matheaufgabe oder Bildcode:** läuft vollständig bei uns.", "**Math question or image code:** runs entirely on our side."],
          ["**Browser-Prüfung:** Cloudflare Turnstile erhält Browser- und Verbindungsdaten.", "**Browser check:** Cloudflare Turnstile receives browser and connection data."],
          ["**VPN-Prüfung:** ProxyCheck erhält deine IP-Adresse.", "**VPN check:** ProxyCheck receives your IP address."],
          ["**Kontoalter und gesperrte Server:** berechnet aus deiner Discord-ID und deiner Serverliste.", "**Account age and restricted servers:** derived from your Discord ID and server list."],
        ),
        p("Eine laufende Prüfung speichern wir verschlüsselt. Sie verfällt nach zehn Minuten und wird danach gelöscht. Deine IP-Adresse steht nicht im Verifizierungseintrag. Bestehst du eine Prüfung nicht, vergibt der Bot keine Rolle. Das Serverteam kann dich trotzdem von Hand freischalten.", "We store an ongoing check in encrypted form. It expires after ten minutes and is then deleted. Your IP address is not part of the verification record. If you do not pass, the bot does not assign a role. The server team can still approve you manually."),
        p("**Laufende Kontrolle.** Nutzt ein Server eine Sperrliste für andere Server, prüfen wir deine Serverliste regelmäßig erneut. Dafür speichern wir eine verschlüsselte Discord-Freigabe. Sie wird gelöscht, sobald sie nicht mehr gebraucht wird.", "**Ongoing check.** If a server uses a list of restricted servers, we check your server list again at regular intervals. We store an encrypted Discord authorization for this and delete it once it is no longer needed."),
        p("**User Pull.** Ein Serverinhaber kann dich fragen, ob CloudTIX dich später wieder auf einen Server holen darf. Nur wenn du zustimmst, speichern wir dafür eine verschlüsselte Freigabe. Du widerrufst sie in Discord unter **Einstellungen → Autorisierte Apps**.", "**User Pull.** A server owner can ask whether CloudTIX may bring you back to a server later. Only if you agree do we store an encrypted authorization for it. Revoke it in Discord under **Settings → Authorized Apps**."),
      ],
    },
    {
      id: "ki", title: ["Wenn du KI-Funktionen nutzt", "When you use AI features"], aliases: ["read-discord-ki-chat", "read-ticket-ki-und-serverwissen"],
      blocks: [
        p("KI-Antworten entstehen bei externen Anbietern. Sie erhalten deine Frage, den nötigen Gesprächsverlauf und passende Auszüge aus dem Wissen des Servers. Gib in KI-Chats keine Passwörter oder vertraulichen Angaben ein.", "AI replies are generated by external providers. They receive your question, the conversation needed for context and matching excerpts from the server’s knowledge base. Do not enter passwords or confidential information in AI chats."),
        { type: "table",
          caption: ["KI-Funktionen", "AI features"],
          head: [["Funktion", "Feature"], ["Anbieter", "Provider"], ["Was wir speichern", "What we store"]],
          rows: [
            [["KI-Chat in Discord", "AI chat in Discord"], ["Groq oder Google Gemini", "Groq or Google Gemini"], ["Bis zu 20 Nachrichten je Gespräch. Ältere als 30 Tage entfernt der Chat bei der nächsten Nutzung. `/chat-clear` löscht sofort.", "Up to 20 messages per conversation. The chat removes messages older than 30 days the next time it is used. `/chat-clear` deletes them right away."]],
            [["Claudex", "Claudex"], ["Groq", "Groq"], ["Den Gesprächsverlauf höchstens 24 Stunden. Quellen des Servers bis zur Löschung durch das Serverteam.", "The conversation for 24 hours at most. The server’s sources until the server team deletes them."]],
            [["Ticket-KI", "Ticket AI"], ["Groq, auf Wunsch mit Bildern und Dokumenten aus dem Ticket", "Groq, optionally with images and documents from the ticket"], ["Wissen des Servers und der Testchat des Teams (60 Nachrichten, 30 Tage). Ticketgespräche speichert die KI nicht.", "The server’s knowledge base and the team’s test chat (60 messages, 30 days). The AI does not store ticket conversations."]],
            [["Beta Ticket-KI, nur auf unserem Support-Server", "Beta ticket AI, only on our support server"], ["Groq, mit Text, Bildern und Dokumenten aus dem Ticket", "Groq, with text, images and documents from the ticket"], ["Support-Informationen, Zusammenfassung und Bewertung bis 30 Tage nach dem Schließen, sonst längstens 90 Tage. Nachrichten und Bilder speichert die KI nicht.", "Support information, summary and rating until 30 days after closing, otherwise 90 days at most. The AI does not store messages or images."]],
            [["Cloudy auf der Website", "Cloudy on the website"], ["Groq", "Groq"], ["Bis zu 60 Nachrichten, höchstens 30 Tage. Du kannst den Verlauf im Chat löschen.", "Up to 60 messages, 30 days at most. You can delete the history in the chat."]],
          ] },
        p("**Cloudy als Assistent.** Damit Cloudy versteht, was du meinst, erhält der KI-Anbieter neben deiner Frage den Namen des geöffneten Bereichs und die Beschriftungen der Bedienelemente auf dieser Seite. Beschriftungen, die nicht zur Website selbst gehören, etwa Kanal- oder Rollennamen, und eingetragene Werte geben wir nicht an ihn weiter. Im Modus „Nur Chat“ übermitteln wir keine Bedienelemente. Änderungen, die Cloudy für dich ausführt, stehen mit deiner Discord-ID, dem Server, dem betroffenen Bereich, Schalterwerten und Zahlen sowie dem Zeitpunkt im Änderungsprotokoll des Dashboards. Eingetragene Texte stehen dort nicht. Wir löschen diese Einträge nach 90 Tagen oder früher zusammen mit deinen Kontodaten.", "**Cloudy as an assistant.** To understand what you mean, the AI provider receives your question, the name of the open area and the labels of the controls on that page. We do not pass on labels that are not part of the website itself, such as channel or role names, or entered values. In “Chat only” mode we do not transmit any controls. Changes Cloudy makes for you are recorded in the dashboard’s change log with your Discord ID, the server, the affected area, switch values and numbers, and the time. Text you entered is not recorded there. We delete these entries after 90 days, or earlier together with your account data."),
        p("**Tickets auf unserem Support-Server.** Öffnest du dort ein Ticket, stellt der Bot Support-Informationen für unser Team zusammen: Discord-Name und ID, Erstellungs- und Beitrittsdatum, die Server mit CloudTIX, die du verwaltest, deine Rechte dort sowie Einstellungen, fehlende Rechte und technische Fehler des betroffenen Servers. Sichtbar ist das nur für das Support-Team. Die KI erhält davon, was du über deinen Server selbst sehen kannst. Beim Löschen des Tickets oder deines Kontos wird der Eintrag entfernt. Einen Menschen erreichst du jederzeit über **Team rufen**.", "**Tickets on our support server.** When you open a ticket there, the bot gathers support information for our team: Discord name and ID, account creation and join date, the servers with CloudTIX you manage, your permissions there, and the settings, missing permissions and technical errors of the affected server. Only the support team can see this. The AI receives the parts you can see about your own server. The entry is removed when the ticket or your account is deleted. You can always reach a person through **Call the team**."),
        p("**Eigener KI-Assistent.** Verbindest du unter [KI verbinden](/konto#ki-verbinden) einen Assistenten mit CloudTIX, erhält dessen Anbieter die Serverdaten, die du dafür freigibst. Dort gelten seine Bedingungen. Die Verbindung kannst du jederzeit trennen.", "**Your own AI assistant.** If you connect an assistant to CloudTIX under [Connect AI](/konto#ki-verbinden), its provider receives the server data you allow. Its terms apply there. You can disconnect it at any time."),
      ],
    },
    {
      id: "premium", title: ["Wenn du Premium oder Coins nutzt", "When you use Premium or coins"], aliases: ["boost-premium", "read-login-coins-und-freiwillige-bestenliste", "read-custom-bot"],
      blocks: [
        p("**Boost-Premium.** Wir speichern Discord-ID, Beginn deines Boosts, Angebot, bestätigte Bedingungen mit Fassung und Zeitpunkt, Laufzeit, Prüftermine und ob unsere Bestätigung zugestellt wurde. Bei einem Widerruf kommen deine Erklärung, der angegebene Name, Datum und Uhrzeit dazu. Zahlungsdaten bekommen wir nicht. Boosts bezahlst du bei Discord.", "**Boost Premium.** We store your Discord ID, the start of your boost, the offer, the terms you confirmed with version and time, the duration, check dates and whether our confirmation was delivered. If you withdraw, we add your declaration, the name you entered, the date and the time. We do not receive payment data. You pay Discord for boosts."),
        p("**Coins.** Wir speichern Guthaben, Tagesboni, Serien und Einlösungen. In der Bestenliste erscheinst du nur, wenn du sie einschaltest. Schaltest du sie aus, verschwindest du sofort.", "**Coins.** We store your balance, daily bonuses, streaks and redemptions. You appear in the leaderboard only if you turn it on. Turn it off and you are removed right away."),
        p("**Eigener Bot.** Betreiben wir für dich einen eigenen Bot, speichern wir Anwendungs-ID, Name und Bild des Bots, den Status, das Bot-Token und deine Discord-ID als die Person, die ihn verbunden hat. Das Token liegt verschlüsselt vor und lässt sich im Dashboard nicht mehr anzeigen. Schaltest du den Bot nur aus, bleibt es gespeichert. Entfernst du die Verbindung oder entziehen wir die Freigabe, löschen wir es.", "**Custom bot.** If we run a custom bot for you, we store the application ID, the bot’s name and picture, the status, the bot token and your Discord ID as the person who connected it. The token is encrypted and cannot be shown in the dashboard again. If you only turn the bot off, it stays stored. We delete it when you remove the connection or when we revoke access."),
      ],
    },
    {
      id: "mitmachen", title: ["Wenn du dich beteiligst oder uns schreibst", "When you take part or write to us"],
      blocks: [
        ul(
          ["**Ideen und Kommentare** erscheinen öffentlich mit deinem Discord-Namen und Avatar.", "**Ideas and comments** are public and show your Discord name and avatar."],
          ["**Öffentliche Servervorlagen** kann jede angemeldete Person ansehen und übernehmen.", "**Public server templates** can be viewed and used by anyone who is signed in."],
          ["**Teambewerbungen und Testerberichte** sehen nur die zuständigen Teammitglieder.", "**Team applications and tester reports** are visible only to the team members responsible."],
          ["**Supportanfragen und E-Mails** nutzen wir, um dein Anliegen zu bearbeiten.", "**Support requests and emails** are used to handle your request."],
        ),
      ],
    },
    {
      id: "inhaberbereich", title: ["Geschlossener Inhaber-Bereich", "Closed owner area"], aliases: ["read-geschlossener-inhaber-bereich"],
      blocks: [
        p("Für die Inhaber von CloudTIX gibt es einen getrennten Bereich mit eigener Discord-Anmeldung. Er betrifft dich nur, wenn du dich dort anmeldest. Versuche ohne Berechtigung werden abgewiesen und protokolliert.", "The owners of CloudTIX have a separate area with its own Discord sign-in. It affects you only if you try to sign in there. Attempts without permission are rejected and logged."),
        p("Gespeichert werden Discord-Profil, E-Mail-Adresse, Serverliste, Zugangs-Token der Inhaber sowie Zeitpunkt, Ergebnis und IP-Adresse jeder Anmeldung. Die IP-Adresse entfernen wir standardmäßig nach 90 Tagen. Gibt ein Inhaber dort eine IP-Adresse zur Prüfung ein, erhält der Ortungsdienst ipwho.is oder ersatzweise ipapi.co diese Adresse.", "It stores the owners’ Discord profile, email address, server list and access tokens, plus the time, result and IP address of each sign-in. IP addresses are removed after 90 days by default. If an owner enters an IP address there for review, the lookup service ipwho.is, or ipapi.co as a fallback, receives that address."),
      ],
    },
    {
      id: "empfaenger", title: ["Wer Daten erhält", "Who receives data"], aliases: ["read-wer-die-daten-sonst-noch-sieht", "read-wie-die-daten-gespeichert-sind"],
      blocks: [
        { type: "table",
          caption: ["Dienste für den Betrieb", "Services we rely on"],
          head: [["Dienst", "Service"], ["Aufgabe", "Purpose"], ["Wann", "When"]],
          rows: [
            [["Discord", "Discord"], ["Plattform, Anmeldung, Nachrichten, Bilder", "Platform, sign-in, messages, images"], ["Immer", "Always"]],
            [["Vercel", "Vercel"], ["Website und Dashboard", "Website and dashboard"], ["Immer", "Always"]],
            [[HOSTER, HOSTER], ["Server für Bot, Schnittstelle und Musik", "Servers for bot, API and music"], ["Immer", "Always"]],
            [["Aiven", "Aiven"], ["Datenbank (PostgreSQL)", "Database (PostgreSQL)"], ["Immer", "Always"]],
            [["Cloudflare", "Cloudflare"], ["Browser-Prüfung Turnstile", "Turnstile browser check"], ["Bei eingeschalteter Prüfung", "If the check is turned on"]],
            [["ProxyCheck", "ProxyCheck"], ["VPN-Erkennung", "VPN detection"], ["Bei eingeschalteter Prüfung", "If the check is turned on"]],
            [["Groq, Google", "Groq, Google"], ["KI-Antworten", "AI replies"], ["Wenn du KI nutzt", "When you use AI"]],
            [["xAI", "xAI"], ["Analyse eines einzelnen Firewall-Ereignisses samt IP-Adresse", "Analysis of a single firewall event including the IP address"], ["Nur wenn ein Inhaber sie von Hand auslöst", "Only when an owner starts it manually"]],
            [["Roblox, GitHub", "Roblox, GitHub"], ["Abgleich eines verknüpften Kontos", "Matching a linked account"], ["Bei Nutzung der Funktion", "When the feature is used"]],
            [["YouTube (Google), Twitch, TikTok", "YouTube (Google), Twitch, TikTok"], ["Neue Inhalte von Creatorn, denen ein Server folgt", "New content from creators a server follows"], ["Regelmäßig, sobald ein Server jemandem folgt. Sie erhalten die Kennung des Creators, keine Daten von Servermitgliedern.", "Regularly once a server follows someone. They receive the creator’s identifier, no data about server members."]],
            [["Google Übersetzer, Spotify, YouTube, GIPHY und ähnliche Quellen", "Google Translate, Spotify, YouTube, GIPHY and similar sources"], ["Übersetzungen, Musik, Bilder und Spiele", "Translations, music, images and games"], ["Beim jeweiligen Befehl. Sie erhalten den Suchbegriff, Text oder Link, nicht deine Discord-ID.", "When you use the command. They receive the search term, text or link, not your Discord ID."]],
          ] },
        p("Auf einem Server sehen die dafür berechtigten Mitglieder die Daten ihrer Funktionen. Außerdem geben wir Daten weiter, wenn uns ein Gesetz dazu verpflichtet.", "On a server, members with the right permissions see the data of their features. We also share data where the law requires it."),
      ],
    },
    {
      id: "drittlaender", title: ["Übermittlung in andere Länder", "Transfers to other countries"],
      blocks: [
        p("Mehrere dieser Unternehmen haben ihren Sitz in den USA oder verarbeiten dort Daten, darunter Discord, Vercel, Cloudflare, Groq, Google und xAI. Eine Übermittlung ist nur mit einer Grundlage nach Art. 44 ff. DSGVO zulässig. In Betracht kommen der Angemessenheitsbeschluss zum EU-U.S. Data Privacy Framework, wenn das Unternehmen dafür zertifiziert ist, und Standardvertragsklauseln der EU-Kommission.", "Several of these companies are based in the USA or process data there, including Discord, Vercel, Cloudflare, Groq, Google and xAI. A transfer requires a basis under Articles 44 et seq. GDPR. Possible bases are the adequacy decision for the EU-U.S. Data Privacy Framework, if the company is certified, and the European Commission’s standard contractual clauses."),
        p(`Welche Grundlage für einen bestimmten Anbieter gilt, teilen wir dir auf Anfrage mit: ${mail}. Eine Verarbeitung ausschließlich in der EU sagen wir nicht zu.`, `We will tell you which basis applies to a specific provider if you ask: ${mail}. We do not promise processing exclusively within the EU.`),
      ],
    },
    {
      id: "rechtsgrundlagen", title: ["Rechtsgrundlagen", "Legal bases"], aliases: ["read-rechtsgrundlage"],
      blocks: [
        { type: "table",
          caption: ["Rechtsgrundlagen nach Zweck", "Legal bases by purpose"],
          head: [["Zweck", "Purpose"], ["Grundlage", "Basis"]],
          rows: [
            [["Anmeldung, Dashboard, Premium, Coins und Funktionen, die du selbst nutzt", "Sign-in, dashboard, Premium, coins and features you use yourself"], ["Vertrag, Art. 6 Abs. 1 lit. b DSGVO", "Contract, Article 6(1)(b) GDPR"]],
            [["Funktionen, die ein Serverteam für seine Mitglieder einschaltet", "Features a server team turns on for its members"], ["Berechtigtes Interesse an der Verwaltung und Sicherheit des Servers, Art. 6 Abs. 1 lit. f DSGVO", "Legitimate interest in managing and securing the server, Article 6(1)(f) GDPR"]],
            [["Firewall, Anmeldeverlauf, Missbrauchsschutz, Datensicherung und Fehlersuche", "Firewall, sign-in history, abuse prevention, backups and troubleshooting"], ["Berechtigtes Interesse an einem sicheren Dienst, Art. 6 Abs. 1 lit. f DSGVO", "Legitimate interest in a secure service, Article 6(1)(f) GDPR"]],
            [["Länderstatistik und Protokoll des Cookie-Hinweises", "Country statistics and cookie notice record"], ["Berechtigtes Interesse an Reichweitenzahlen und Nachweisbarkeit, Art. 6 Abs. 1 lit. f DSGVO", "Legitimate interest in reach figures and accountability, Article 6(1)(f) GDPR"]],
            [["Zusätzliche Discord-Freigaben, User Pull und Bestenliste", "Additional Discord permissions, User Pull and leaderboard"], ["Einwilligung, Art. 6 Abs. 1 lit. a DSGVO", "Consent, Article 6(1)(a) GDPR"]],
            [["Gesetzliche Pflichten, etwa Auskunft, Widerruf oder Meldungen", "Legal duties such as access requests, withdrawals or reports"], ["Rechtliche Verpflichtung, Art. 6 Abs. 1 lit. c DSGVO", "Legal obligation, Article 6(1)(c) GDPR"]],
          ] },
        p("Eine Einwilligung kannst du jederzeit für die Zukunft widerrufen. Du musst uns keine Daten geben. Ohne Discord-Anmeldung kannst du das Dashboard aber nicht nutzen.", "You can withdraw consent at any time for the future. You are not required to give us data. Without signing in through Discord, however, you cannot use the dashboard."),
      ],
    },
    {
      id: "speicherdauer", title: ["Wie lange wir Daten behalten", "How long we keep data"], aliases: ["read-wie-lange"],
      blocks: [
        ul(
          ["**Feste Fristen** stehen oben bei der jeweiligen Funktion.", "**Fixed periods** are listed above with each feature."],
          ["**Kontodaten** bleiben, bis du die Löschung beantragst und wir sie ausgeführt haben.", "**Account data** stays until you request deletion and we have carried it out."],
          ["**Bot entfernt.** Entfernt ein Serverteam den Bot, löschen wir die Daten des Servers nicht automatisch. So sind die Einstellungen bei einer Rückkehr noch da. Wer den Server verwaltet, kann die Löschung jederzeit per E-Mail verlangen.", "**Bot removed.** If a server team removes the bot, we do not delete the server’s data automatically. The settings are still there if the bot returns. Whoever manages the server can request deletion by email at any time."],
          ["**Sicherungen.** Wir erstellen täglich eine Datensicherung und ersetzen die vorherige. Vor größeren Eingriffen legen wir zusätzliche Kopien an. Gelöschte Daten können darin noch enthalten sein, bis die Kopie entfernt wird. Spielen wir eine Sicherung ein, wenden wir bekannte Kontolöschungen erneut an.", "**Backups.** We create a backup every day and replace the previous one. We make extra copies before major changes. Deleted data can remain in them until the copy is removed. If we restore a backup, we apply known account deletions again."],
          ["**Cookie-Hinweis.** Das Protokoll deiner Bestätigung löschen wir nach 400 Tagen.", "**Cookie notice.** We delete the record of your confirmation after 400 days."],
        ),
      ],
    },
    {
      id: "sicherheit", title: ["Wie wir Daten schützen", "How we protect data"],
      blocks: [
        ul(
          ["Verbindungen zur Website und zur Datenbank sind per TLS verschlüsselt.", "Connections to the website and the database are encrypted with TLS."],
          ["Discord-Freigaben und Bot-Token, die wir aufbewahren, liegen zusätzlich verschlüsselt in der Datenbank.", "Discord authorizations and bot tokens we keep are additionally encrypted in the database."],
          ["Jede Anfrage aus dem Dashboard wird signiert, und der Bot prüft die Berechtigung noch einmal.", "Every dashboard request is signed, and the bot checks the permission again."],
        ),
        note("Einstellungen, Tickets und andere Inhalte sind **nicht zusätzlich Ende-zu-Ende verschlüsselt**. Der Betreiber kann technisch darauf zugreifen.", "Settings, tickets and other content are **not additionally end-to-end encrypted**. The operator can technically access them."),
      ],
    },
    {
      id: "rechte", title: ["Deine Rechte", "Your rights"], aliases: ["read-eure-rechte"],
      blocks: [
        p("Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung (Art. 18) und Datenübertragbarkeit (Art. 20).", "You have the right of access (Article 15 GDPR), rectification (Article 16), erasure (Article 17), restriction (Article 18) and data portability (Article 20)."),
        note("**Widerspruch (Art. 21 DSGVO).** Stützen wir eine Verarbeitung auf berechtigte Interessen, kannst du ihr aus Gründen widersprechen, die sich aus deiner besonderen Situation ergeben. Wir beenden sie dann, sofern keine zwingenden schutzwürdigen Gründe überwiegen.", "**Right to object (Article 21 GDPR).** Where we rely on legitimate interests, you can object on grounds relating to your particular situation. We will then stop unless compelling legitimate grounds override your interests."),
        p("So geht es am schnellsten:", "The quickest way:"),
        steps(
          ["**Daten ansehen oder herunterladen:** [Mein Konto → Datenschutz](/konto#datenschutz). Du erhältst eine JSON-Datei.", "**View or download your data:** [My account → Privacy](/konto#datenschutz). You receive a JSON file."],
          ["**Konto löschen:** [Mein Konto → Konto löschen](/konto#gefahrenbereich). Wir prüfen den Antrag und schreiben dir das Ergebnis per Discord-Nachricht.", "**Delete your account:** [My account → Delete account](/konto#gefahrenbereich). We review the request and send you the result as a Discord message."],
          [`**Alles andere:** ${mail}. Nenne deine Discord-ID, sonst können wir nichts zuordnen.`, `**Anything else:** ${mail}. Include your Discord ID so we can find your data.`],
        ),
        p("Bei einer Kontolöschung bleiben Daten bestehen, die zu einem Server gehören, zum Beispiel Tickets, Level, Sprachaktivität, Moderationsfälle, Sperren und Einstellungen. Auch deine veröffentlichten Ideen und Kommentare bleiben stehen. Ihre Löschung kannst du beim Serverteam oder bei uns gesondert verlangen. Außerdem behalten wir eine aus deiner Discord-ID berechnete Prüfsumme, nicht die ID selbst. Sie verhindert, dass Probezeiträume mehrfach genutzt oder gelöschte Daten aus Sicherungen zurückgeholt werden.", "When an account is deleted, data belonging to a server remains, for example tickets, levels, voice activity, moderation cases, bans and settings. Your published ideas and comments also stay. You can ask the server team or us to delete it separately. We also keep a checksum calculated from your Discord ID, not the ID itself. It prevents trials from being used repeatedly and deleted data from returning from backups."),
        p("Du kannst dich außerdem bei einer Datenschutzbehörde beschweren (Art. 77 DSGVO). Für uns zuständig ist die Berliner Beauftragte für Datenschutz und Informationsfreiheit, Alt-Moabit 59–61, 10555 Berlin, [datenschutz-berlin.de](https://www.datenschutz-berlin.de).", "You can also complain to a data protection authority (Article 77 GDPR). The authority responsible for us is the Berlin Commissioner for Data Protection and Freedom of Information, Alt-Moabit 59–61, 10555 Berlin, Germany, [datenschutz-berlin.de](https://www.datenschutz-berlin.de)."),
      ],
    },
    {
      id: "automatisch", title: ["Automatische Entscheidungen", "Automated decisions"],
      blocks: [
        p("AutoMod, Schutzfunktionen und die Verifizierung reagieren automatisch nach den Regeln des Serverteams, zum Beispiel mit einer gelöschten Nachricht oder einer Sperre auf dem Server. Sperren und Strafen kann das Team wieder aufheben. Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung im Sinne von Art. 22 DSGVO treffen wir nicht automatisch. Persönlichkeitsprofile erstellen wir nicht.", "AutoMod, protection features and verification act automatically according to the server team’s rules, for example by deleting a message or banning an account from the server. The team can lift bans and punishments. We do not make automated decisions with legal or similarly significant effects within the meaning of Article 22 GDPR, and we do not build personality profiles."),
      ],
    },
    {
      id: "minderjaehrige", title: ["Kinder und Jugendliche", "Children and teenagers"], aliases: ["read-minderjahrige"],
      blocks: [
        p("Für CloudTIX brauchst du ein Discord-Konto und musst das Mindestalter erfüllen, das Discord für dein Land festlegt, mindestens aber 13 Jahre. Erfahren wir, dass jemand jünger ist, löschen wir die Daten.", "To use CloudTIX you need a Discord account and must meet the minimum age Discord sets for your country, which is at least 13. If we learn that someone is younger, we delete their data."),
        p("Für Funktionen, die auf einer Einwilligung beruhen, brauchst du unter 16 Jahren zusätzlich die Zustimmung deiner Eltern (Art. 8 DSGVO). Das betrifft zusätzliche Discord-Freigaben, User Pull und die Bestenliste.", "For features based on consent, you also need your parents’ permission if you are under 16 (Article 8 GDPR). This applies to additional Discord permissions, User Pull and the leaderboard."),
      ],
    },
    {
      id: "aenderungen", title: ["Änderungen", "Changes"], aliases: ["read-anderungen"],
      blocks: [
        p(`Ändert sich die Verarbeitung, passen wir diese Erklärung an. Unter „Fassungen“ am Ende der Seite steht, was sich wann geändert hat. Wesentliche Änderungen kündigen wir im [Support-Server](${SUPPORT_INVITE}) an.`, `If our processing changes, we update this policy. “Versions” at the end of the page lists what changed and when. We announce significant changes on the [support server](${SUPPORT_INVITE}).`),
      ],
    },
  ],
};
