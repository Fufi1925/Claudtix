import { PremiumBoostLegal } from "@/components/premium-boost-legal";
import { publicPageMetadata } from "@/lib/public-page-metadata";
import { previewBySlug } from "@/lib/link-previews";
import React from "react";
import { ShieldCheck } from "lucide-react";
import { LegalPage, Section } from "@/components/legal-page";
// Die Cookie-Liste steht EINMAL, in `lib/cookie-consent.ts`. Stünde sie
// hier ein zweites Mal, könnte das Hinweisfenster zwei Cookies nennen,
// während diese Seite drei aufzählt -- und beide Angaben wären belegbar
// falsch.
import { COOKIES } from "@/lib/cookie-consent";
import { websiteLocale } from "@/lib/i18n/server-language";
import {
  ADDRESS,
  BRAND,
  HOSTER,
  LEGAL_UPDATED,
  OPERATOR,
  PRIVACY_EMAIL,
  SUPPORT_INVITE,
  addressOneLine,
} from "@/lib/legal";

// Rendered per request, not baked in at build time.
//
// These pages read the operator's details from the environment, and
// those are configured in the deployment environment after the image is built. As a
// static page the imprint would freeze whatever was set during the
// docker build -- which is nothing -- and keep reporting every field
// as missing however the deployment is configured.
export const dynamic = "force-dynamic";

export async function generateMetadata() { return publicPageMetadata(previewBySlug("privacy")!); }

/**
 * Privacy policy.
 *
 * The version this replaces was English marketing copy on a German
 * site, and two of its claims were simply false:
 *
 *   * "All configuration data is AES-256 encrypted at rest" -- it is
 *     not. The data sits in plain SQLite files. The only thing in the
 *     project called "encryption" is a cog that base64-encodes text on
 *     request, which is not encryption and not applied to stored data.
 *   * "distributed across global edge nodes" -- it runs in one
 *     container on one host.
 *
 * A privacy policy is the one document that has to be literally true:
 * it is a legal statement about what happens to other people's data,
 * and a wrong claim about encryption is exactly the kind that matters
 * after an incident. Everything below was checked against the code --
 * the list of what is stored comes from reading the actual database
 * schemas, not from guessing.
 */
export default async function PrivacyPage() {
  const locale = await websiteLocale();
  const controller = OPERATOR || "der Betreiber dieses Angebots";

  return (
    <LegalPage design="privacy"
      title="Datenschutz"
      subtitle="Welche Daten verarbeitet werden, wozu, und wie du sie wieder loswirst."
      icon={ShieldCheck}
      updated={LEGAL_UPDATED}
    >
      <Section title="Kurzfassung">
        <p>{locale === "en-GB"
          ? `${BRAND} stores data needed for its features, including Discord IDs and dashboard settings. Message contents are processed for features you configure, such as logging, ticket transcripts and the Ticket AI described below.`
          : `${BRAND} speichert Daten, die seine Funktionen benötigen, darunter Discord-IDs und Dashboard-Einstellungen. Nachrichteninhalte werden für Funktionen verarbeitet, die ihr selbst einrichtet, etwa Logging, Ticket-Transkripte und die unten beschriebene Ticket-KI.`}</p>
        <p>{locale === "en-GB"
          ? "There is no advertising, tracking, analytics scripting or data sharing for advertising or analytics. Transmission for enabled AI features is described below."
          : "Es gibt keine Werbung, kein Tracking, keine Analyse-Skripte und keine Weitergabe für Werbung oder Analyse. Die Übermittlung bei eingeschalteten KI-Funktionen ist unten beschrieben."}</p>
      </Section>

      <Section title="Verantwortlich">
        <p>
          {controller}
          {ADDRESS ? `, ${addressOneLine()}` : ""}
          {PRIVACY_EMAIL ? (
            <>
              {" "}—{" "}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className="text-blue-400 hover:underline"
              >
                {PRIVACY_EMAIL}
              </a>
            </>
          ) : null}
        </p>
        <p>
          Vollständige Anbieterangaben im{" "}
          <a href="/imprint" className="text-blue-400 hover:underline">
            Impressum
          </a>
          .
        </p>
      </Section>

      <Section title="Was der Bot speichert">
        <p>
          Alles unten Genannte liegt in Datenbanken auf dem Server des
          Bots. Gespeichert wird nur, was für die jeweilige Funktion
          gebraucht wird.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>
            <strong className="text-slate-300">Server- und Kanal-IDs</strong> —
            damit Einstellungen dem richtigen Server zugeordnet werden.
          </li>
          <li>
            <strong className="text-slate-300">Benutzer-IDs</strong> — für
            Level-Punkte, Warnungen, Sperren, Ticket-Zuordnung,
            Geburtstage von Kanälen und Ähnliches. Es wird die Zahl
            gespeichert, nicht euer Name.
          </li>
          <li>
            <strong className="text-slate-300">Eure Einstellungen</strong> —
            gewählte Rollen, Kanäle, Schwellenwerte, an/aus-Schalter.
          </li>
          <li>
            <strong className="text-slate-300">Von euch verfasste Texte</strong>{" "}
            — Willkommensnachrichten, Autoresponder-Antworten,
            Sticky-Nachrichten, AFK- und Jail-Begründungen. Das sind Texte,
            die ihr selbst eingebt, keine mitgelesenen Nachrichten.
          </li>
          <li>
            <strong className="text-slate-300">Zähler und Zeitstempel</strong> —
            etwa wann eine Aktion zuletzt ausgeführt wurde, damit
            Wiederholungssperren funktionieren.
          </li>
        </ul>
      </Section>

      <Section title="Custom Bot">
        <p data-no-translate>{locale === "en-GB"
          ? "For explicitly whitelisted accounts and servers, CloudTIX can host a separate Discord bot. We store the account/server grant, bot application ID, operational status and an encrypted bot token. The token is used only to operate that bot and upload its application emojis; it cannot be read back through the dashboard. Removing the token or revoking the grant deletes the active stored credential and restores the main bot. Encrypted copies in existing backups expire with those backups. Server settings remain stored for the main bot. Personal exports contain grant metadata and never the token. Discord sign-in, OAuth grants and User Pull continue through the central CloudTIX application."
          : "Für ausdrücklich freigeschaltete Konten und Server kann CloudTIX einen separaten Discord-Bot hosten. Gespeichert werden die Konto-/Serverfreigabe, Bot-Anwendungs-ID, Betriebsstatus und ein verschlüsselter Bot-Token. Der Token dient nur zum Betrieb dieses Bots und zum Hochladen seiner Anwendungs-Emojis; er lässt sich im Dashboard nicht wieder auslesen. Das Entfernen des Tokens oder der Freigabe löscht den aktiv gespeicherten Zugang und reaktiviert den Hauptbot. Verschlüsselte Kopien in bestehenden Sicherungen verfallen mit diesen Sicherungen. Die Server-Einstellungen bleiben für den Hauptbot erhalten. Persönliche Exporte enthalten Freigabedaten und niemals den Token. Discord-Anmeldung, OAuth-Freigaben und User Pull laufen weiter über die zentrale CloudTIX-Anwendung."}</p>
      </Section>

      <Section title="Was der Bot nicht speichert">
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>{locale === "en-GB" ? "No general archiving of your channel messages. Exceptions are enabled features such as ticket transcripts, Ticket AI and the Discord AI chat." : "Keine allgemeine Archivierung eurer Kanalnachrichten. Ausnahmen sind aktivierte Funktionen wie Ticket-Transkripte, Ticket-KI und der Discord-KI-Chat."}</li>
          <li>Keine E-Mail-Adressen, Telefonnummern oder Passwörter.</li>
          <li>
            Keine IP-Adressen zu Werbe-, Analyse- oder Ortungszwecken. Die
            eine Ausnahme steht unten im Abschnitt{" "}
            <strong className="text-slate-300">IP-Adressen</strong>.
          </li>
          <li>{locale === "en-GB" ? "No unrestricted reading of messages on servers where the bot is not present. Separately authorized OAuth guild lists and verification checks are described below." : "Kein unbeschränktes Lesen von Nachrichten auf Servern, auf denen der Bot nicht ist. Gesondert autorisierte OAuth-Serverlisten und Verifizierungsprüfungen sind unten beschrieben."}</li>
        </ul>
        <p>
          <strong className="text-slate-300">Logging:</strong> Wenn
          ein Server-Administrator die Protokoll-Funktion („Logging“)
          einschaltet, schreibt der Bot Ereignisse wie gelöschte oder
          bearbeitete Nachrichten in einen Kanal <em>auf eurem eigenen
          Server</em>. Diese Nachrichten liegen dann bei Discord in eurem
          Server, nicht in unserer Datenbank. Wer das einschaltet, ist für
          diese Verarbeitung selbst verantwortlich.
        </p>
      </Section>

      <Section title={locale === "en-GB" ? "Discord AI chat" : "Discord-KI-Chat"}>
        <p>{locale === "en-GB"
          ? "Using /chat, ai ask or an enabled AI channel sends your current message and recent personal conversation context to Groq or Google Gemini, depending on the bot's configuration. Context is separated by user, server and channel; other users' messages are not included. Up to 20 messages are saved per conversation. Messages older than 30 days are removed when the chat is used. /chat-clear deletes your saved chat history on the current server. These personal records are also included in account data export and account erasure."
          : "Bei /chat, ai ask oder einem aktivierten KI-Kanal werden deine aktuelle Nachricht und dein letzter persönlicher Gesprächskontext je nach Bot-Konfiguration an Groq oder Google Gemini übermittelt. Der Kontext ist nach Nutzer, Server und Kanal getrennt; Nachrichten anderer Nutzer werden nicht einbezogen. Pro Gespräch werden höchstens 20 Nachrichten gespeichert. Nachrichten älter als 30 Tage werden beim Benutzen des Chats entfernt. /chat-clear löscht deinen gespeicherten Chatverlauf auf dem aktuellen Server. Diese persönlichen Daten sind auch im Kontodatenexport und in der Kontolöschung enthalten."}</p>
      </Section>

      <Section title={locale === "en-GB" ? "Ticket AI and server knowledge" : "Ticket-KI und Serverwissen"}>
        <p>{locale === "en-GB"
          ? "The optional Ticket AI workspace stores your personal coaching chat for your dashboard account and the selected server. It retains up to 60 messages; messages older than 30 days are removed when chat history is accessed. You can clear the chat yourself. Chat history is included in your account data export and removed through account erasure. Clearing the chat does not delete shared server knowledge."
          : "Der optionale Ticket-KI-Bereich speichert deinen persönlichen Lernchat für dein Dashboard-Konto und den ausgewählten Server. Er behält höchstens 60 Nachrichten; Nachrichten älter als 30 Tage werden beim Abruf des Chatverlaufs entfernt. Du kannst den Chat selbst leeren. Der Verlauf ist im Kontodatenexport enthalten und wird bei der Kontolöschung entfernt. Das Leeren des Chats löscht das gemeinsame Serverwissen nicht."}</p>
        <p>{locale === "en-GB"
          ? "Remember knowledge saves the exact information you enter as shared server knowledge. Authorized server administrators can view, edit and delete these entries and imported TXT documents. The Read server action creates a local review draft from server structure, readable configuration with credentials filtered out, and owner or administrator messages among the latest 300 messages per channel from the past 30 days. Up to 50 archived threads per channel are checked. Backups and binary data are excluded. Member messages and ticket channels are excluded. This scan makes no AI provider request. The draft is stored locally; you must explicitly accept it before it becomes knowledge used for answers."
          : "Wissen merken speichert deine eingegebene Information unverändert als gemeinsames Serverwissen. Berechtigte Server-Administratoren können diese Einträge und importierte TXT-Dokumente ansehen, bearbeiten und löschen. Server lesen erstellt lokal einen prüfbaren Entwurf aus Serverstruktur, lesbarer Konfiguration mit herausgefilterten Zugangsdaten und Nachrichten des Inhabers oder von Administratoren unter den letzten 300 Nachrichten pro Kanal aus den vergangenen 30 Tagen. Bis zu 50 archivierte Threads pro Kanal werden geprüft. Backups und Binärdaten werden ausgelassen. Mitgliedernachrichten und Ticketkanäle werden ausgelassen. Dieser Scan ruft keinen KI-Anbieter auf. Der Entwurf wird lokal gespeichert; erst deine ausdrückliche Übernahme macht ihn zu Wissen für Antworten."}</p>
        <p>{locale === "en-GB"
          ? "When you use Test reply or enable AI replies in a ticket category, the existing Groq service receives the current question, matching excerpts of saved knowledge and category instructions. Follow-ups may also include your recent questions from your own coaching chat or the same ticket. Recent ticket questions are read temporarily and are not stored by Ticket AI. Ticket AI does not store ticket conversations itself; a separately enabled ticket transcript can still retain them. Avoid adding passwords, access credentials or unnecessary personal information to server knowledge."
          : "Wenn du Antwort testen verwendest oder KI-Antworten in einer Ticketkategorie einschaltest, erhält der bestehende Dienst Groq die aktuelle Frage, passende Ausschnitte des gespeicherten Wissens und Kategorieanweisungen. Bei Rückfragen können auch deine letzten Fragen aus deinem eigenen Lernchat oder demselben Ticket enthalten sein. Die letzten Ticketfragen werden nur vorübergehend gelesen und nicht von der Ticket-KI gespeichert. Die Ticket-KI selbst speichert keine Ticketgespräche; ein separat aktiviertes Ticket-Transkript kann sie weiterhin speichern. Hinterlege keine Passwörter, Zugangsdaten oder unnötigen persönlichen Angaben im Serverwissen."}</p>
      </Section>

      <Section title="Verifizierung und optionaler User Pull">
        <p>{locale === "en-GB"
          ? "Servers can enable additional checks after Discord authorization: a math question, an image CAPTCHA, Cloudflare Turnstile browser checks and ProxyCheck VPN/proxy screening. Turnstile receives browser and connection data; ProxyCheck receives your IP address only when that check is enabled. We do not place raw IP addresses in verification records. Temporary sessions contain encrypted authorized Discord data and refresh authorization, hashed challenge answers and a keyed IP binding where needed. They expire after 10 minutes and are deleted on completion, or by the regular cleanup cycle (normally within one further minute while the bot is running). Access tokens are never stored in these sessions. Up to five submissions per session and five new sessions per account/server in ten minutes are allowed. No verification roles are assigned before the enabled checks pass. Account-age rules use the Discord account creation date and do not establish whether someone owns another account."
          : "Server können nach der Discord-Autorisierung zusätzliche Prüfungen aktivieren: Matheaufgabe, Bild-CAPTCHA, Browser-Prüfung durch Cloudflare Turnstile und VPN-/Proxy-Prüfung durch ProxyCheck. Turnstile erhält Browser- und Verbindungsdaten; ProxyCheck erhält deine IP-Adresse nur bei aktivierter Prüfung. Unverschlüsselte IP-Adressen werden nicht in Verifizierungsdatensätzen abgelegt. Temporäre Sitzungen enthalten verschlüsselte freigegebene Discord-Daten und die Refresh-Freigabe, gehashte Antworten und bei Bedarf eine schlüsselgebundene IP-Bindung. Sie verfallen nach 10 Minuten und werden beim Abschluss oder durch die regelmäßige Bereinigung gelöscht, bei laufendem Bot normalerweise innerhalb einer weiteren Minute. Access-Tokens werden darin nicht gespeichert. Erlaubt sind höchstens fünf Eingaben pro Sitzung und fünf neue Sitzungen pro Konto und Server in zehn Minuten. Verifizierungsrollen werden erst nach bestandenen aktivierten Prüfungen vergeben. Das Kontoalter stammt aus dem Discord-Erstellungsdatum und beweist nicht, ob jemand weitere Konten besitzt."}</p>
        <p>{locale === "en-GB"
          ? "When a server enables its verification membership blacklist, the authorized guild list is checked regularly after verification. A later match removes verification roles; leaving the restricted server requires a new verification. The refresh authorization is stored encrypted for these checks; access tokens remain transient in memory. No additional Discord scope is needed beyond guilds. Tokens are removed when no active membership check or separately authorized User Pull needs them. Revoking the application in Discord stops access and requires verification again. Discord events are immediate only for servers where CloudTIX is present; other checks may be delayed by queues, outages and rate limits."
          : "Wenn ein Server seine Verifizierungs-Server-Blacklist aktiviert, wird die freigegebene Serverliste auch nach der Verifizierung regelmäßig nachgeprüft. Ein späterer Treffer entfernt die Verifizierungsrollen; nach dem Austritt ist eine neue Verifizierung erforderlich. Für die Nachprüfung bleibt die Refresh-Freigabe verschlüsselt gespeichert; Access-Tokens bleiben vorübergehend im Arbeitsspeicher. Dafür ist neben guilds keine zusätzliche Discord-Berechtigung nötig. Tokens werden entfernt, sobald weder eine aktive Nachprüfung noch ein separat autorisierter User Pull sie benötigt. Ein Widerruf der App in Discord beendet den Zugriff und erfordert eine neue Verifizierung. Sofortige Discord-Ereignisse sind nur auf Servern verfügbar, auf denen CloudTIX ist; andere Prüfungen können durch Warteschlangen, Ausfälle und Rate-Limits verzögert werden."}</p>
        <p>
          {locale === "en-GB"
            ? "Server verification requests identify and guilds through Discord OAuth2. Depending on the website owner's settings, it also requests connections and guilds.members.read; both are enabled by default. These authorize the Discord profile, guild list and, when enabled, connected accounts and the user's own membership details, including roles and join dates. Email addresses, IP addresses, location and device data are not collected through these scopes."
            : "Die Server-Verifizierung fragt über Discord OAuth2 nach identify und guilds. Je nach Einstellung der Website-Inhaber kommen connections und guilds.members.read dazu; beide sind standardmäßig aktiviert. Damit werden das Discord-Profil, die Serverliste und bei aktivierter Berechtigung verknüpfte Konten sowie die eigenen Mitgliedschaftsdaten einschließlich Rollen und Beitrittsdatum freigegeben. E-Mail-Adressen, IP-Adressen, Standort und Gerät werden über diese Berechtigungen nicht erhoben."}
        </p>
        <p>
          Schaltet der tatsächliche Serverinhaber „User Pull“ ein, wird
          zusätzlich nach <strong className="text-slate-300">guilds.join</strong>
          gefragt. Der Bot fügt niemanden automatisch hinzu. Für einen späteren,
          manuellen Pull wird ausschließlich die widerrufbare
          Refresh-Autorisierung verschlüsselt gespeichert; Access-Tokens werden
          nicht gespeichert. Beim Ausschalten von User Pull werden diese
          gespeicherten Autorisierungen des Servers gelöscht. Nutzer können den
          Zugriff außerdem jederzeit in ihren Discord-Einstellungen widerrufen.
        </p>
      </Section>

      <Section title="Anmeldung am Dashboard">
        <p>
          {locale === "en-GB"
            ? "Dashboard sign-in uses Discord OAuth2 and requests identify and guilds. The website owners can additionally enable connections and guilds.members.read; both are enabled by default. After your consent, Discord provides your profile and guild list with permissions, plus connected accounts and your own membership details when those scopes are enabled. No email permission is requested."
            : "Die Dashboard-Anmeldung läuft über Discord OAuth2 und fragt nach identify und guilds. Die Website-Inhaber können zusätzlich connections und guilds.members.read aktivieren; beide sind standardmäßig aktiviert. Nach eurer Zustimmung liefert Discord euer Profil und die Serverliste mit Berechtigungen sowie bei aktivierten Scopes verknüpfte Konten und eure eigenen Mitgliedschaftsdaten. Die E-Mail-Berechtigung wird nicht angefordert."}
        </p>
        <p>
          {locale === "en-GB"
            ? "The sign-in session uses a session cookie, which is removed on sign-out and expires after at most 30 days. Authorized Discord data can also be retained on the server as described under sign-in history and owner OAuth records below; it is not stored only in the cookie. Signing out does not automatically delete those records."
            : "Die Anmeldung verwendet ein Sitzungs-Cookie, das beim Abmelden entfernt wird und spätestens nach 30 Tagen abläuft. Freigegebene Discord-Daten können außerdem serverseitig gespeichert werden, wie unten im Anmeldeverlauf und bei den Inhaber-OAuth-Datensätzen beschrieben; sie liegen nicht ausschließlich im Cookie. Durch Abmelden werden diese Datensätze nicht automatisch gelöscht."}
        </p>
        <p>
          Für den geschlossenen Inhaber-Bereich gilt das{" "}
          <strong className="text-slate-300">nicht</strong> — dort werden
          zusätzlich E-Mail-Adresse, Serverliste und IP-Adresse
          verarbeitet. Das steht im Abschnitt{" "}
          <strong className="text-slate-300">
            Geschlossener Inhaber-Bereich
          </strong>
          .
        </p>
      </Section>

      <Section title={locale === "en-GB" ? "Dashboard sign-in history" : "Dashboard-Anmeldehistorie"}>
        <p>{locale === "en-GB"
          ? "For account security and dashboard administration, we retain first and latest recorded sign-in times and the total sign-in count, plus up to 200 device-history entries per account for up to 90 days. New entries include the time the authenticated dashboard session was issued, a broad browser/device label and the local sign-in destination, without query parameters or fragments. The raw User-Agent, IP address, location, passwords and access tokens are not stored in this history. Device labels are inferred from the browser report. Reloading the confirmation page does not count as a new sign-in for the same session. Older data cannot provide destinations or sign-in events that were never retained."
          : "Für Kontosicherheit und Dashboard-Verwaltung speichern wir erste und letzte erfasste Anmeldezeit sowie den Anmeldezähler und höchstens 200 Gerätehistorien-Einträge pro Konto für maximal 90 Tage. Neue Einträge enthalten den Ausstellungszeitpunkt der authentifizierten Dashboard-Sitzung, eine grobe Browser-/Gerätebezeichnung und das lokale Anmeldeziel ohne Abfrageparameter oder Fragmente. Der rohe User-Agent, IP-Adresse, Standort, Passwörter und Access-Tokens werden in diesem Verlauf nicht gespeichert. Geräteangaben werden aus der Browsermeldung abgeleitet. Erneutes Laden der Bestätigungsseite zählt für dieselbe Sitzung nicht als neue Anmeldung. Ältere Daten liefern keine Ziele oder Anmeldeereignisse, die nie aufbewahrt wurden."}</p>
        <p>{locale === "en-GB"
          ? "You can view recent device history in your account. Authorized administrators with the dashboard-user management permission can view the retained history on a protected user-detail page and export the displayed timeline. The complete retained device history is included in the account data export and removed on account erasure. Administrators can delete sign-in history independently of roles, bans and existing session revocations. This feature records sign-ins, not a browsing or activity history, and does not claim to list currently open sessions."
          : "Im Konto könnt ihr die jüngsten Geräte-Einträge einsehen. Berechtigte Administratoren mit der Berechtigung zur Dashboard-Nutzerverwaltung können den aufbewahrten Verlauf auf einer geschützten Nutzer-Detailseite einsehen und den angezeigten Zeitverlauf exportieren. Die gesamte aufbewahrte Gerätehistorie ist im Kontodatenexport enthalten und wird bei der Kontolöschung entfernt. Administratoren können den Anmeldeverlauf unabhängig von Rollen, Sperren und bestehenden Sitzungswiderrufen löschen. Diese Funktion erfasst Anmeldungen, keinen Surf- oder Aktivitätsverlauf, und behauptet keine Liste aktuell geöffneter Sitzungen."}</p>
      </Section>

      <Section title={locale === "en-GB" ? "Owner Louckup in the admin dashboard" : "Owner-Louckup im Admin-Dashboard"}>
        <p>{locale === "en-GB"
          ? "After a Discord dashboard sign-in or server verification, we retain the latest authorized profile, guild list, connected accounts (account ID, name, provider and sharing flags), and your own guild membership details (nickname, avatar ID, role IDs, join and boost dates, pending status, voice restrictions and timeout) for up to 30 days. Collection uses only scopes enabled by the website owners and granted by you: identify and guilds, plus connections and guilds.members.read when enabled. These data support account support and bot security. Snapshots may differ from current Discord data and are replaced at the next authorization. Email is retained only if Discord has expressly granted the email scope; this lookup does not add that permission to sign-in. No IP addresses, passwords, private messages or OAuth credentials are included. Access tokens are used temporarily in server memory for collection and discarded afterwards; this collector does not persist them."
          : "Nach einer Discord-Anmeldung am Dashboard oder einer Server-Verifizierung speichern wir das letzte freigegebene Profil, die Serverliste, verknüpfte Konten (Konto-ID, Name, Anbieter und Freigabeeinstellungen) und eure eigenen Servermitgliedschaftsdaten (Nickname, Avatar-ID, Rollen-IDs, Beitritts- und Boostdatum, ausstehende Freigabe, Sprachbeschränkungen und Timeout) für höchstens 30 Tage. Der Abruf nutzt nur Berechtigungen, die von den Website-Inhabern aktiviert und von euch freigegeben wurden: identify und guilds sowie bei aktivierter Einstellung connections und guilds.members.read. Die Daten dienen dem Kontosupport und der Bot-Sicherheit, können vom aktuellen Discord-Stand abweichen und werden bei der nächsten Freigabe ersetzt. Eine E-Mail-Adresse wird nur bei ausdrücklich freigegebener Discord-Berechtigung email gespeichert; der Lookup fügt diese Berechtigung nicht zur Anmeldung hinzu. IP-Adressen, Passwörter, private Nachrichten und OAuth-Zugangsdaten sind ausgeschlossen. Access-Tokens werden für den Abruf vorübergehend im Arbeitsspeicher des Servers verwendet und anschließend verworfen; dieser Abruf speichert sie nicht dauerhaft."}</p>
        <p>{locale === "en-GB"
          ? "Only configured owner IDs can access this separate admin area after additional authenticator verification. Access expires after ten minutes. Lookup and authentication events are retained for up to 90 days without storing codes or data results. The snapshot is included in your account data export and is removed through account erasure. This area is separate from the existing closed owner application."
          : "Nur fest konfigurierte Owner-IDs erhalten nach einer zusätzlichen Authenticator-Prüfung Zugriff auf diesen separaten Admin-Bereich. Der Zugang endet nach zehn Minuten. Abrufe und Authentifizierungsereignisse werden für höchstens 90 Tage protokolliert, ohne Codes oder Ergebnisdaten zu speichern. Die Momentaufnahme ist im Kontodatenexport enthalten und wird bei der Kontolöschung entfernt. Dieser Bereich ist von der bestehenden geschlossenen Inhaber-Anwendung getrennt."}</p>
        <p>{locale === "en-GB"
          ? "During an owner lookup we also display available public Discord profile metadata and shared bot-server metadata, such as roles, nickname, join and boost dates, permissions and timeout status. For a publicly visible, Discord-verified GitHub connection, the server may retrieve the public GitHub profile using the connected account name. GitHub receives this request; the returned account ID must match the authorized connection before data is attributed. Only public profile text and public repository, gist and follower counts are displayed. Email addresses, private repositories and credentials are excluded. These additional lookup results are not stored in the lookup database. Other external profile and search links are opened only when the owner clicks them, and are not automatically crawled."
          : "Bei einer Owner-Suche zeigen wir zusätzlich verfügbare öffentliche Discord-Profilmerkmale und Metadaten gemeinsamer Bot-Server, etwa Rollen, Nickname, Beitritts- und Boostdatum, Berechtigungen und Timeout-Status. Bei einer öffentlich sichtbaren, von Discord bestätigten GitHub-Verknüpfung kann der Server das öffentliche GitHub-Profil über den verknüpften Kontonamen abrufen. GitHub erhält diese Anfrage; die zurückgegebene Konto-ID muss vor der Zuordnung mit der freigegebenen Verknüpfung übereinstimmen. Angezeigt werden nur öffentliche Profiltexte und Zähler für öffentliche Repositories, Gists und Follower. E-Mail-Adressen, private Repositories und Zugangsdaten sind ausgeschlossen. Diese zusätzlichen Lookup-Ergebnisse werden nicht in der Lookup-Datenbank gespeichert. Andere externe Profil- und Suchlinks werden erst beim Anklicken durch den Owner geöffnet und nicht automatisch durchsucht."}</p>
        <p>{locale === "en-GB"
          ? "The owner-only Activity & provenance category joins retained sign-in records, guild verification successes and automatic membership-check status with their actual sources. Up to 1,000 additional verification/authorization events per account are stored for at most 90 days, including timestamp, guild ID, method, outcome, granted scopes and, where known, acting account ID. Background cleanup enforces retention. Additional checks and role-removal failures are distinguished from successful verification. No passwords, tokens, IP addresses, raw user agents, challenge answers or private message content are recorded. Historical successes are not represented as proof of current roles. These events and verification records are included in the account export and removed through account erasure."
          : "Die nur für Owner zugängliche Kategorie Verlauf & Herkunft verbindet aufbewahrte Anmeldeereignisse, erfolgreiche Serververifizierungen und den Status automatischer Mitgliedschaftsprüfungen mit ihren tatsächlichen Quellen. Höchstens 1.000 zusätzliche Verifizierungs-/Freigabeereignisse pro Konto werden maximal 90 Tage gespeichert: Zeitpunkt, Server-ID, Methode, Ergebnis, freigegebene Berechtigungen und gegebenenfalls ausführende Konto-ID. Eine Hintergrundbereinigung setzt die Frist um. Zusatzprüfungen und fehlgeschlagene Rollenentzüge werden von erfolgreichen Verifizierungen unterschieden. Passwörter, Tokens, IP-Adressen, rohe User-Agents, Prüfungsantworten und private Nachrichten werden darin nicht protokolliert. Frühere Erfolge werden nicht als Nachweis aktueller Rollen ausgegeben. Die Ereignisse und Verifizierungsprotokolle sind im Kontodatenexport enthalten und werden bei Kontolöschung entfernt."}</p>
      </Section>

      <Section title="IP-Adressen">
        <p>
          <strong className="text-slate-300">Ja, wir speichern sie —</strong>{" "}
          und zwar genau eine: die Adresse, mit der eine Anmeldung am
          geschlossenen Inhaber-Bereich erfolgt. Sie landet neben dem
          Zeitpunkt im Anmelde-Verlauf.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>
            <strong className="text-slate-300">Wozu:</strong> um
            ungewöhnliche Anmeldungen zu bemerken, Angriffe auf den
            Anmeldeweg abzuwehren und nachvollziehen zu können, von wo aus
            der Bot und der Bereich benutzt werden.
          </li>
          <li>
            <strong className="text-slate-300">Wie lange:</strong> 90 Tage,
            danach wird die Adresse automatisch entfernt. Der Eintrag selbst
            bleibt ohne Adresse stehen.
          </li>
          <li>
            <strong className="text-slate-300">
              Wozu ausdrücklich nicht:
            </strong>{" "}
            keine Ortung, keine Zusammenführung mit anderen Diensten, keine
            Werbung, keine Analyse, keine Weitergabe an Dritte.
          </li>
        </ul>
        <p>
          Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO — das berechtigte
          Interesse, einen Dienst zu betreiben, der gegen Missbrauch
          geschützt ist und dessen Nutzung sich zurückverfolgen lässt.
        </p>
        <p>
          Einschränkung, die dazugehört: eine IP-Adresse sagt, welche
          Leitung eine Anfrage geschickt hat — nicht, wer davor saß. Sie ist
          ein Hinweis, kein Beweis.
        </p>
      </Section>

      <Section title="Geschlossener Inhaber-Bereich">
        <p>
          Neben diesem Dashboard gibt es einen Bereich, der nur für
          eingetragene Inhaber erreichbar ist. Wer nicht auf dieser Liste
          steht, bekommt dort keine Sitzung und wird ohne Umweg
          zurückgeschickt.
        </p>
        <p>
          Der Anmeldeweg dort ist derselbe wie hier, übergibt aber mehr:
          zusätzlich die E-Mail-Adresse und die Serverliste des
          Discord-Kontos. Beides liegt in der Datenbank des Bereichs,
          gemeinsam mit den oben genannten IP-Adressen.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>
            <strong className="text-slate-300">Wozu:</strong> nachvollziehen,
            wer Zugriff hatte und von wo, und im Störungsfall sehen können,
            wo der Bot überall läuft.
          </li>
          <li>
            <strong className="text-slate-300">Wer es sieht:</strong> nur die
            eingetragenen Inhaber. Jeder sieht im Reiter „Self“
            ausschließlich seine eigenen Daten.
          </li>
          <li>
            <strong className="text-slate-300">
              Was daraus nicht folgt:
            </strong>{" "}
            E-Mail-Adressen <em>fremder</em> Konten können damit nicht
            abgefragt werden. Discord gibt eine Adresse ausschließlich dem
            Konto selbst und nur bei dessen eigener Anmeldung heraus — für
            eine fremde ID gibt es keinen Weg, auch nicht mit einem
            Bot-Token.
          </li>
          <li>
            <strong className="text-slate-300">
              Zugangs- und Auffrisch-Token
            </strong>{" "}
            werden gespeichert, weil der Bereich sonst nicht funktioniert,
            aber auf keiner Seite ausgegeben — auch nicht auszugsweise.
          </li>
        </ul>
      </Section>

      <Section title="Cookies">
        <p>
          Es werden ausschließlich technisch notwendige Cookies gesetzt —
          keine Werbe-, Tracking- oder Analyse-Cookies. Für solche Cookies
          ist nach § 25 Abs. 2 TDDDG keine Einwilligung nötig; der Hinweis
          beim ersten Besuch ist deshalb eine Information und keine
          Abfrage. Aus demselben Grund gibt es dort keinen
          Ablehnen-Knopf: er könnte nichts abschalten, ohne die Anmeldung
          mit abzuschalten.
        </p>
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          {COOKIES.map((eintrag) => (
            <li key={eintrag.name}>
              <code className="text-slate-300">{eintrag.name}</code> —{" "}
              {eintrag.zweck} <em>Laufzeit: {eintrag.dauer}.</em>
            </li>
          ))}
        </ul>
        <p>
          <strong className="text-slate-300">
            Warum die Bestätigung gespeichert wird:
          </strong>{" "}
          Art. 7 Abs. 1 DSGVO verlangt, dass sich eine Einwilligung
          nachweisen lässt. Festgehalten werden dafür die vom Browser
          erzeugte Zufallskennung, der Zeitpunkt, die Fassung des
          Hinweistextes und die Seite, auf der er stand — sowie eure
          Discord-ID, falls ihr zu dem Zeitpunkt angemeldet wart.{" "}
          <strong className="text-slate-300">
            Keine IP-Adresse, kein Browser-Kennzeichen.
          </strong>{" "}
          Nach 400 Tagen wird der Eintrag automatisch gelöscht, auf Anfrage
          sofort.
        </p>
      </Section>

      <Section title="Login-Coins und freiwillige Bestenliste">
        <p>Für Login-Coins speichern wir deine Discord-ID, deinen Saldo, Tagesboni, Serien und Einlösungen. Die Bestenliste ist standardmäßig ausgeschaltet. Erst wenn du sie aktivierst, erscheinen dort dein Discord-Name, Avatar und die gewählte Wertung. Beim Ausschalten wirst du sofort ausgeblendet.</p>
        <p>Deine Coin-Daten sind im Kontodatenauszug enthalten und werden bei einer genehmigten Kontolöschung mit entfernt. Öffentliche Wachstumsdiagramme enthalten nur aggregierte Server- und Mitgliedschaftszahlen, keine einzelnen Mitgliederlisten.</p>
      </Section>

      <Section title="Voice Stats">
        <p>{locale === "en-GB"
          ? "Voice Stats is off by default. When a server enables the module, CloudTIX records Discord user and channel IDs and connection times to calculate voice activity. Audio, bots and the server's AFK channel are excluded. Server owners and administrators can view individual and aggregate statistics. Turning off the module stops collection. Recorded activity remains available for up to 366 days and can be viewed again if the module is re-enabled."
          : "Voice Stats ist standardmäßig aus. Wenn ein Server das Modul einschaltet, erfasst CloudTIX Discord-Nutzer- und Kanal-IDs sowie Verbindungszeiten, um Sprachaktivität auszuwerten. Audio, Bots und der AFK-Kanal des Servers bleiben außen vor. Serverinhaber und Administratoren können einzelne und zusammengefasste Statistiken ansehen. Beim Ausschalten endet die Erfassung. Die bisherigen Daten bleiben bis zu 366 Tage gespeichert und sind nach dem Wiedereinschalten wieder sichtbar."}</p>
      </Section>

      <Section title="Wie die Daten gespeichert sind">
        <p>
          {locale === "en-GB" ? "The website runs on Vercel and the bot on Infynix. Aiven PostgreSQL is the authoritative store for the managed database contents; local SQLite files serve as runtime caches. Access to private dashboard data requires an authenticated session and authorization for the requested server or account." : "Die Website läuft auf Vercel, der Bot auf Infynix. Aiven PostgreSQL ist der verbindliche Speicher für die verwalteten Datenbankinhalte; lokale SQLite-Dateien dienen als Laufzeit-Caches. Private Dashboard-Daten benötigen eine authentifizierte Sitzung und die Freigabe für den angefragten Server oder das angefragte Konto."}
        </p>
        <p>
          {locale === "en-GB" ? "General server configuration is not additionally end-to-end encrypted. Selected secrets, including retained OAuth credentials, are encrypted separately where their storage requires it. This does not mean that all stored data is encrypted or inaccessible to the operator." : <>Allgemeine Serverkonfiguration ist <strong>nicht zusätzlich Ende-zu-Ende verschlüsselt</strong>. Einzelne Geheimnisse, etwa aufbewahrte OAuth-Zugangsdaten, werden bei ihrer Speicherung gesondert verschlüsselt. Daraus folgt keine Verschlüsselung sämtlicher gespeicherter Daten und keine Unzugänglichkeit für den Betreiber.</>}
        </p>
        <p>
          {locale === "en-GB" ? "Automatic operational backups, database recovery copies and server backups can have different retention settings. They may contain the data present when created. Deleting an active record does not immediately overwrite every retained backup; recovery must respect recorded deletion decisions." : "Automatische Betriebssicherungen, Datenbank-Wiederherstellungskopien und Serversicherungen können unterschiedliche Aufbewahrungseinstellungen haben. Sie können die zum Erstellungszeitpunkt vorhandenen Daten enthalten. Das Löschen eines aktiven Datensatzes überschreibt nicht sofort jede aufbewahrte Sicherung; eine Wiederherstellung muss dokumentierte Löschentscheidungen berücksichtigen."}
        </p>
      </Section>

      <Section title="Wer die Daten sonst noch sieht">
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>
            <strong className="text-slate-300">Discord Inc.</strong> — ohne
            Discord funktioniert ein Discord-Bot nicht. Für alles, was in
            Discord passiert, gilt deren{" "}
            <a
              href="https://discord.com/privacy"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:underline"
            >
              Datenschutzerklärung
            </a>
            .
          </li>
          <li>
            <strong className="text-slate-300">Vercel, {HOSTER}, Aiven</strong> — {locale === "en-GB" ? "website hosting, bot hosting and PostgreSQL storage. These services process the connection and application data required to provide their part of the service. Provider locations and any international processing depend on their respective deployment and contractual arrangements." : "Website-Hosting, Bot-Hosting und PostgreSQL-Speicherung. Diese Dienste verarbeiten die für ihren Betrieb benötigten Verbindungs- und Anwendungsdaten. Anbieterstandorte und eine mögliche internationale Verarbeitung hängen von der jeweiligen Bereitstellung und den Vereinbarungen mit dem Anbieter ab."}
          </li>
          <li>
            <strong className="text-slate-300">{locale === "en-GB" ? "Optional external services." : "Optionale externe Dienste."}</strong> {locale === "en-GB" ? "Configured AI functions can send their selected request content to Groq or Google, as described in the relevant AI section. They are not an advertising network and do not receive unrestricted access to all server data." : "Eingerichtete KI-Funktionen können ausgewählte Anfrageinhalte an Groq oder Google übertragen, wie im jeweiligen KI-Abschnitt beschrieben. Das ist kein Werbenetzwerk und kein unbeschränkter Zugriff auf alle Serverdaten."}
          </li>
        </ul>
        <p>{locale === "en-GB" ? "Services from US providers such as Discord and Vercel can involve processing in the USA. International transfers require an applicable legal basis and, where necessary, safeguards such as standard contractual clauses. The relevant provider notices and the actual deployment and contractual arrangements determine the details; the hosting names alone do not establish a guarantee of EU-only processing." : "Dienste von US-Anbietern wie Discord und Vercel können Verarbeitung in den USA einschließen. Internationale Übermittlungen benötigen eine einschlägige Grundlage und gegebenenfalls Schutzmaßnahmen wie Standardvertragsklauseln. Maßgeblich sind die Anbieterhinweise und die tatsächliche Bereitstellung und vertraglichen Vereinbarungen; aus den Hosting-Namen allein folgt keine Zusage einer ausschließlich europäischen Verarbeitung."}</p>
      </Section>

      <Section title="Wie lange">
        <ul className="list-disc pl-5 space-y-2 text-slate-400">
          <li>
            Einstellungen bleiben, solange der Bot auf dem Server ist.
          </li>
          <li>
            Wird der Bot von einem Server entfernt, werden die Daten dieses
            Servers bei der nächsten automatischen Bereinigung gelöscht.
          </li>
          <li>
            {locale === "en-GB" ? "Backup retention depends on the backup type and configured retention period. Existing recovery copies are not all overwritten daily." : "Die Aufbewahrung von Sicherungen hängt vom Sicherungstyp und der eingestellten Frist ab. Vorhandene Wiederherstellungskopien werden nicht sämtlich täglich überschrieben."}
          </li>
          <li>Auf Anfrage wird sofort gelöscht (siehe unten).</li>
        </ul>
      </Section>

      <Section title="Eure Rechte">
        <p>
          Nach DSGVO habt ihr das Recht auf Auskunft (Art. 15), Berichtigung
          (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung
          (Art. 18), Datenübertragbarkeit (Art. 20) und Widerspruch
          (Art. 21).
        </p>
        <p>
          In der Praxis am schnellsten:{" "}
          {PRIVACY_EMAIL ? (
            <>
              eine kurze Mail an{" "}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className="text-blue-400 hover:underline"
              >
                {PRIVACY_EMAIL}
              </a>
            </>
          ) : (
            "eine Nachricht an den Betreiber"
          )}{" "}
          oder eine Nachricht im{" "}
          <a
            href={SUPPORT_INVITE}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            Support-Server
          </a>
          . Bitte die betroffene Benutzer- oder Server-ID mitschicken, sonst
          lässt sich nichts zuordnen.
        </p>
        <p>
          Außerdem besteht ein Beschwerderecht bei einer
          Datenschutz-Aufsichtsbehörde (Art. 77 DSGVO).
        </p>
      </Section>

      <Section title="Rechtsgrundlage">
        <p>
          Die Verarbeitung erfolgt zur Erfüllung des Nutzungsverhältnisses
          (Art. 6 Abs. 1 lit. b DSGVO) sowie auf Grundlage des berechtigten
          Interesses am Betrieb eines funktionsfähigen und missbrauchs­
          sicheren Dienstes (Art. 6 Abs. 1 lit. f DSGVO).
        </p>
      </Section>

      <Section title="Minderjährige">
        <p>
          Für die Nutzung von Discord gilt ein Mindestalter von 13 Jahren
          (in einigen Ländern höher). Wir richten uns an dieselbe
          Zielgruppe und erheben wissentlich keine Daten von jüngeren
          Personen.
        </p>
      </Section>

      <Section title="Änderungen">
        <p>
          Ändert sich etwas Wesentliches, wird diese Seite aktualisiert und
          das Datum oben angepasst. Größere Änderungen kündigen wir im
          Support-Server an.
        </p>
      </Section>
    <PremiumBoostLegal privacy />
    </LegalPage>
  );
}
