/** Public product copy, grounded in the linked guides; no customer configuration. */
export type PublicCopy = { de: string; en: string };
export const PUBLIC_CONTENT_UPDATED = "2026-11-01";
export const publicCopy = (value: PublicCopy, language: string) => language === "de" ? value.de : value.en;
export type PublicGuide = {
  id: string; title: PublicCopy; summary: PublicCopy; keywords: string;
  steps: PublicCopy[]; note: PublicCopy; source: string;
};
export const PUBLIC_GUIDES: PublicGuide[] = [
  {
    id: "support-warteraum", title: {de:"Support-Warteraum",en:"Support waiting room"},
    summary: {de:"Sprachkanal, Öffnungszeiten, Ansagen und Supportfälle gehören zu einer gemeinsamen Einrichtung.",en:"Voice channel, opening hours, announcements and support cases are configured together."},
    keywords:"support warteraum waiting room voice ping benachrichtigungen duty übernehmen claim audio",
    steps:[
      {de:"Im Server-Dashboard Support-Warteraum aktivieren, den Sprachkanal wählen und speichern.",en:"Enable Support Waiting Room in the server dashboard, choose a voice channel and save."},
      {de:"Unter Benachrichtigungen den Textkanal und die gewünschte Teamrolle beziehungsweise Duty-Empfänger einstellen. Support-Ping einschalten und speichern.",en:"Under Notifications, select the text channel and the team role or on-duty recipients. Enable support pings and save."},
      {de:"Öffnungszeiten und Zeitzone prüfen. Bei geschlossenem Support gibt es eine Schließungsansage und keine Team-Pings.",en:"Check opening hours and timezone. Closed support plays the closed announcement and does not ping the team."},
      {de:"Ein neuer Fall erscheint als vollständige Karte mit Ping und Übernehmen-Button. Für die Übernahme in einem eigenen Support-Sprachkanal sein.",en:"A new case appears as a complete card with its ping and Claim button. Join your own support voice channel before claiming."},
    ],
    note:{de:"Spätere Änderungen bearbeiten dieselbe Fallkarte ohne erneuten Ping. Die Voice-Ansage allein bestätigt nicht, dass ein Benachrichtigungskanal eingerichtet ist. Standardspuren sind kostenlos, eigene Audiodateien und Audiolinks benötigen Premium.",en:"Later changes edit the same case card without pinging again. Hearing the voice announcement alone does not confirm that a notification channel is configured. Default tracks are free; custom audio files and links require Premium."},
    source:"docs/support-waiting-room.md",
  },
  {
    id:"abmeldung",title:{de:"Abmeldung & Rückkehr",en:"Absence & return"},
    summary:{de:"Mitglieder melden sich über ein Discord-Panel selbst ab und später wieder zurück.",en:"Members record an absence and return through a Discord panel."},
    keywords:"abmeldung absence rückkehr grund dauer audit live stats zugang dashboard",
    steps:[
      {de:"Im Bereich Abmeldung den Panel-Kanal wählen. Grund und Dauer sind getrennt einstellbar.",en:"Choose the panel channel in Absence. Reason and duration are separate options."},
      {de:"Modul aktivieren, speichern und das Panel ausdrücklich senden oder aktualisieren.",en:"Enable the module, save, then explicitly publish or update the panel."},
      {de:"Abmeldungen, Audit-Log und Live-Stats zeigen Verlauf und aktuelle Abwesenheiten. Ohne Dauer endet eine Abmeldung erst bei der Rückmeldung.",en:"Absences, Audit Log and Live Stats show history and current absences. Without a duration, an absence lasts until the member returns."},
    ],
    note:{de:"Freigegebener Zugang zum jeweiligen Server-Dashboard reicht; zusätzliche Discord-Verwaltungsrechte sind nicht nötig. Gründe werden standardmäßig privat abgefragt. Der öffentliche Chat-Log ist eine gesonderte Premium-Option.",en:"Granted access to that server's dashboard is sufficient; additional Discord management permissions are unnecessary. Reasons are collected privately by default. Public chat logging is a separate Premium option."},
    source:"docs/absence-dashboard.md",
  },
  {
    id:"schichten",title:{de:"Schichten & Team-Alltag",en:"Shifts & team operations"},
    summary:{de:"Dienstbeginn, Pausen, Dienstende und Auswertungen an einem Ort.",en:"Clock-in, breaks, clock-out and reports in one place."},
    keywords:"schichten shifts duty pause dienst team tools logs planung auswertung",
    steps:[
      {de:"Im Schichtsystem Teamrollen und Panel-Kanal auswählen und die Einrichtung speichern.",en:"Choose team roles and the panel channel in Shift System, then save."},
      {de:"Das Discord-Panel veröffentlichen. Teammitglieder starten, pausieren und beenden dort ihren Dienst.",en:"Publish the Discord panel. Staff can start, pause and end their shift there."},
      {de:"Auswertungen und Protokolle im Server-Dashboard öffnen. Eigene berechtigte Dienste sind auch in der persönlichen Schichtübersicht erreichbar.",en:"Open reports and logs in the server dashboard. Your authorized shifts are also available in the personal shift overview."},
    ],
    note:{de:"Schichten, genehmigungspflichtige Abwesenheitsanträge und die sofortige Selbstabmeldung sind getrennte Funktionen. Ein Vorschau-Entwurf sendet noch kein Discord-Panel.",en:"Shifts, absence requests requiring approval and immediate self-reported absences are separate features. A preview does not publish a Discord panel."},
    source:"docs/team-tools-dashboard.md",
  },
  {
    id:"aktivitaets-check",title:{de:"Aktivitäts-Check",en:"Activity check"},
    summary:{de:"Teamreaktionen erfassen und die Auswertung mit optionalen Statusrollen verbinden.",en:"Collect staff responses and optionally apply status roles from the results."},
    keywords:"aktivitäts-check aktivitaet activity check team reaktion statusrollen bild gif",
    steps:[
      {de:"Rollen, Kanal und Laufzeit wählen. Nachricht, Bestätigungsbutton und optionales Bild oder GIF anpassen.",en:"Choose roles, channel and duration. Customize the message, confirmation button and optional image or GIF."},
      {de:"Bei Bedarf Aktiv-Rolle und Inaktiv-Rolle auswählen; beide müssen verschieden und vom Bot verwaltbar sein.",en:"Optionally choose active and inactive roles; they must differ and be manageable by the bot."},
      {de:"Check starten und nach Abschluss reagierende und nicht reagierende Mitglieder getrennt ansehen. Fehlgeschlagene Statusrollen gezielt erneut versuchen.",en:"Start the check and review responding and non-responding members separately after it ends. Retry failed status-role changes specifically."},
    ],
    note:{de:"Statusrollen sind optional und standardmäßig aus. Für Rollenänderungen gelten weiterhin die Rollen-Hierarchie und die passenden Dashboard-Berechtigungen.",en:"Status roles are optional and off by default. Role changes still require the appropriate dashboard permissions and obey Discord role hierarchy."},
    source:"docs/activity-status-roles-and-ticket-reports.md",
  },
  {
    id:"ticket-ki",title:{de:"Tickets & Ticket-KI",en:"Tickets & Ticket AI"},
    summary:{de:"Panels, Kategorien, Übernahme, Transkripte und optionaler KI-Assistent mit Serverwissen.",en:"Panels, categories, claiming, transcripts and an optional AI assistant using server knowledge."},
    keywords:"tickets ticket-ki ai panels kategorien transkript wissen banner formulare",
    steps:[
      {de:"Im Tickets-Bereich ein Panel und die zugehörigen Kategorien einrichten. Sichtbarkeit und Supportrollen prüfen.",en:"Create a panel and its categories in Tickets. Check visibility and support roles."},
      {de:"Panel veröffentlichen. Öffnen, Übernehmen und Schließen verwenden die eingerichteten Kategorien und Rechte.",en:"Publish the panel. Opening, claiming and closing use its configured categories and permissions."},
      {de:"Für Ticket-KI auf einem Premiumserver eigenes Serverwissen hinterlegen, eine Antwort testen und KI-Antworten für die gewünschte Kategorie einschalten.",en:"For Ticket AI on a Premium server, add server knowledge, test a reply and enable AI replies for the chosen category."},
    ],
    note:{de:"KI-Antworten benötigen einen eingerichteten Anbieter und können falsch liegen. Ein Wissensentwurf oder ein Test schaltet nicht automatisch alle Ticketkategorien um. Keine Zugangsdaten im Serverwissen hinterlegen.",en:"AI replies need a configured provider and can be wrong. A knowledge draft or test does not automatically enable every ticket category. Never put credentials in server knowledge."},
    source:"docs/ticket-workspace-overview.md",
  },
  {
    id:"cloudy",title:{de:"Cloudy einstellen",en:"Customize Cloudy"},
    summary:{de:"Cloudy begleitet die Website mit Seitenhilfe, Chat und persönlichen Einstellungen.",en:"Cloudy accompanies the website with contextual help, chat and personal settings."},
    keywords:"cloudy wolke begleiter geschwindigkeit speed tempo millisekunden zurücksetzen ausblenden",
    steps:[
      {de:"Cloudy anklicken und Einstellungen öffnen. Aussehen und Sichtbarkeit nach Wunsch anpassen.",en:"Click Cloudy and open Settings. Adjust appearance and visibility."},
      {de:"Unter dem Ausschalten die Bewegungsgeschwindigkeit zwischen 50 und 1000 ms je 100 Pixel wählen. Kleinere Werte bewegen Cloudy schneller.",en:"Below the hide control, set movement speed between 50 and 1000 ms per 100 pixels. Lower values move Cloudy faster."},
      {de:"Zurücksetzen stellt das bisherige Standardtempo von 225 wieder her. Dieselbe Einstellung findest du unter Konto → Cloudy.",en:"Reset restores the original default speed of 225. The same setting is available under Account → Cloudy."},
    ],
    note:{de:"Angemeldete Konten speichern ihr Tempo getrennt. Ein Tempo-Reset ändert weder Accessoires noch Sichtbarkeit. Cloudy kennt öffentliche Anleitungen, nicht automatisch deine privaten Serverdaten.",en:"Signed-in accounts save their speed separately. Resetting speed changes neither accessories nor visibility. Cloudy knows public guides, not automatically your private server data."},
    source:"docs/CLOUDY.md",
  },
  {
    id:"premium",title:{de:"Premium über Boosts",en:"Premium through boosts"},
    summary:{de:"Ein Konto, drei Serverplätze und zeitlich begrenzte Boost-Prämien.",en:"One account, three server slots and time-limited boost rewards."},
    keywords:"premium boost nitro zwei fünf monate 28 tage kalender slots cooldown ablauf",
    steps:[
      {de:"Premium öffnen und die aktuell freigegebenen Angebote und Bedingungen im Premium-Dashboard lesen.",en:"Open Premium and read the currently available offers and terms in the Premium dashboard."},
      {de:"Ein Boost bietet 2 Kalendermonate, zwei Boosts 5 Kalendermonate mit manueller Prüfung. Erforderliche Boosts mindestens 28 Tage halten.",en:"One boost offers 2 calendar months; two boosts offer 5 calendar months with manual verification. Keep the required boosts for at least 28 days."},
      {de:"Bis zu drei Serverplätze zuweisen. Nach dem Entfernen eines Servers hat dieser Platz 30 Tage Cooldown.",en:"Assign up to three server slots. Removing a server gives that slot a 30-day cooldown."},
    ],
    note:{de:"Einlösungen benötigen die Freigabe des Betreibers und werden nicht automatisch verlängert. Eine Booster-Phase zählt nur einmal. Boost-Prämien enden zum vereinbarten Datum auch bei der alten Option Einfrieren. Discord-Kosten bleiben davon getrennt.",en:"Redemptions require operator activation and do not renew automatically. A booster phase can be redeemed only once. Boost rewards end on the agreed date even with the old Freeze option. Discord costs remain separate."},
    source:"docs/premium-membership.md",
  },
  {
    id:"backups-vorlagen",title:{de:"Backups & Community-Vorlagen",en:"Backups & community templates"},
    summary:{de:"Eigene Sicherungen und bewusst veröffentlichte Vorlagen erfüllen unterschiedliche Aufgaben.",en:"Private backups and intentionally published templates serve different purposes."},
    keywords:"backup sicherung wiederherstellen community templates vorlagen import export entwurf",
    steps:[
      {de:"Vor umfangreichen Änderungen eine eigene Serversicherung im Backup-Bereich anlegen.",en:"Create a server backup before making substantial changes."},
      {de:"Eine Community-Vorlage zuerst ansehen und den Import prüfen. Vorlagen dienen der Einrichtung, nicht der Veröffentlichung privater Mitgliederdaten.",en:"Preview a community template and review its import first. Templates help with setup, not publishing private member data."},
      {de:"Öffentliche Vorlagen nur über die dafür vorgesehene Freigabe veröffentlichen. Ein privates Backup bleibt eine private Sicherung.",en:"Publish public templates only through their dedicated release flow. A private backup remains private."},
    ],
    note:{de:"Wiederherstellen kann bestehende Einstellungen und Serverstrukturen verändern. Umfang und Berechtigungen vor der Bestätigung lesen; Premium erweitert Backup-Möglichkeiten.",en:"Restoring can change existing settings and server structures. Read the scope and permissions before confirming; Premium extends backup capabilities."},
    source:"docs/community-templates.md",
  },
  {
    id:"partnerschaften",title:{de:"Server-Partnerschaften",en:"Server partnerships"},
    summary:{de:"Anfragen zwischen Servern mit bestätigtem Ablauf und gemeinsamer Übersicht.",en:"Requests between servers with a confirmation flow and shared overview."},
    keywords:"partnerschaften partnership anfrage einladung bestätigen ablehnen netzwerk",
    steps:[
      {de:"Als tatsächliche Serverleitung einen gültigen Einladungslink und den gewünschten Partnerschaftskanal einrichten.",en:"As a server manager, configure a valid invite link and the partnership channel."},
      {de:"Anfragen empfangen aktivieren, wenn dein Server neue Partnerschaften anbieten soll.",en:"Enable receiving requests if your server should accept new partnership proposals."},
      {de:"Anfragen senden, annehmen oder ablehnen und den Status in der Übersicht verfolgen.",en:"Send, accept or reject requests and follow their status in the overview."},
    ],
    note:{de:"Partnerschaften behalten ihre zusätzliche Prüfung der tatsächlichen Discord-Verwaltungsrechte. Ein Dashboard-Zugang ersetzt diese Freigabe nicht.",en:"Partnerships retain their additional check for actual Discord management rights. Dashboard access does not replace that permission."},
    source:"docs/partnership-dashboard.md",
  },
  {
    id:"rp-assistent",title:{de:"RP-Assistent",en:"RP assistant"},
    summary:{de:"Rollenspiel-Profile, Wissensquellen und nachvollziehbare Korrekturen im Premiumbereich.",en:"Roleplay profiles, knowledge sources and traceable corrections in the Premium area."},
    keywords:"rp assistent roleplay profile roblox wissen scan premium quellen",
    steps:[
      {de:"Den RP-Assistenten auf einem Premiumserver öffnen und die zulässigen Rollen und Wissensquellen auswählen.",en:"Open the RP assistant on a Premium server and choose permitted roles and knowledge sources."},
      {de:"Die Vorschau und den Umfang eines Scans prüfen, bevor du ihn startest.",en:"Review the preview and scan scope before starting."},
      {de:"Profile und Ergebnisse kontrollieren und erforderliche Korrekturen im vorgesehenen Editor speichern.",en:"Review profiles and results, then save any necessary corrections in the dedicated editor."},
    ],
    note:{de:"Der Zugriff und Premium werden serverseitig geprüft. Ein KI-Ergebnis ist keine bestätigte Tatsache und sollte vor Übernahme kontrolliert werden.",en:"Access and Premium are checked server-side. An AI result is not a confirmed fact and should be reviewed before use."},
    source:"docs/rp-assistant.md",
  },
  {
    id:"teamlisten",title:{de:"Teamlisten & eigene Bilder",en:"Team lists & custom images"},
    summary:{de:"Rollenbasierte Teamübersichten mit eigenen Überschriften, Emojis und optionalen Bildern.",en:"Role-based staff directories with custom headings, emojis and optional images."},
    keywords:"teamliste team list bild gif emoji rollen mitglieder zähler status",
    steps:[{de:"Teamliste öffnen, Textkanal und die anzuzeigenden Teamrollen auswählen.",en:"Open Team List and choose the text channel and staff roles to display."},{de:"Eigene Texte, Emojis und bei Bedarf öffentlich erreichbare Bild- oder GIF-Links einstellen und die Vorschau prüfen.",en:"Set custom text, emojis and optional publicly accessible image or GIF links, then check the preview."},{de:"Speichern und die Liste über den vorgesehenen Veröffentlichungsbutton senden beziehungsweise aktualisieren.",en:"Save, then publish or update the directory using its dedicated button."}],
    note:{de:"Ein fehlender oder gelöschter Textkanal muss neu ausgewählt werden. Eigene Bilder ersetzen keine Kanalrechte; vorhandene Custom-Emojis bleiben frei wählbar.",en:"Select another text channel if the configured one is missing or deleted. Custom images do not replace channel permissions; existing custom emojis remain selectable."},source:"docs/teamlist-custom-images.md",
  },
  {
    id:"nickname-rollen",title:{de:"Nickname-Regeln & Rollen",en:"Nickname rules & roles"},
    summary:{de:"Namensregeln einrichten und die tatsächliche Übernahme durch Discord nachvollziehen.",en:"Configure naming rules and follow their actual application on Discord."},
    keywords:"nickname spitzname name regeln rollen hierarchie owner inhaber abgleich",
    steps:[{de:"Unter Nickname-Regeln die gewünschte Vorlage und betroffene Rollen festlegen.",en:"Set the desired template and target roles in Nickname Rules."},{de:"Speichern und den angebotenen Abgleich beziehungsweise Übernahmestatus prüfen.",en:"Save and review the available reconciliation or application status."},{de:"Nicht geänderte Mitglieder auf Inhaberschaft und Rollen-Hierarchie prüfen, statt die gleiche Änderung wiederholt auszulösen.",en:"Check unchanged members for ownership and role hierarchy restrictions instead of repeatedly requesting the same change."}],
    note:{de:"Administrator hebt Discords Rollen-Hierarchie nicht auf. Den tatsächlichen Serverinhaber kann der Bot nicht umbenennen; verwaltete oder höhere Rollen können weitere Änderungen verhindern.",en:"Administrator does not override Discord role hierarchy. The bot cannot rename the actual server owner; managed or higher roles may prevent other changes."},source:"docs/nickname-rules.md",
  },
  {
    id:"sticky",title:{de:"Sticky-Nachrichten",en:"Sticky messages"},
    summary:{de:"Eine eingerichtete Nachricht nach neuen Kanalbeiträgen erneut unten veröffentlichen.",en:"Republish a configured message below new channel posts."},
    keywords:"sticky nachricht kanal panel text emoji erneut senden pause",
    steps:[{de:"Im Bereich Sticky-Nachrichten den Kanal und Nachrichtentext einrichten.",en:"Configure the channel and message text in Sticky Messages."},{de:"Vorschau und verfügbare Optionen prüfen, dann speichern und die Funktion aktivieren.",en:"Review the preview and available options, then save and enable the feature."},{de:"Zum Pausieren die eingerichtete Funktion ausschalten; den Inhalt für eine spätere Verwendung aufbewahren.",en:"Turn the configured feature off to pause it while retaining the content for later."}],
    note:{de:"Das ist eine Kanalfunktion, kein Ersatz für die Support-Fallkarte. Verwende für Support-Pings den Benachrichtigungskanal des Warteraums.",en:"This is a channel feature, not a replacement for a support case card. Use the waiting room's notification channel for support pings."},source:"docs/sticky-messages.md",
  },
  {
    id:"verifizierung",title:{de:"Verifizierung & Sicherheit",en:"Verification & security"},
    summary:{de:"Zugriff auf den Server mit konfigurierten Rollen, Discord-Anmeldung und optionalen Prüfungen verbinden.",en:"Combine server access with configured roles, Discord sign-in and optional checks."},
    keywords:"verify verifizierung captcha oauth sicherheit blockliste nachprüfung user pull",
    steps:[{de:"Verifizierung öffnen und Kanal, Zielrolle sowie gewünschte Prüfungen einrichten.",en:"Open Verification and configure the channel, target role and desired checks."},{de:"Beim Veröffentlichen die Vorschau und die Discord-Berechtigungen der Rolle prüfen.",en:"Check the preview and the role's Discord permissions when publishing."},{de:"Bei einer Discord-Anmeldung die angefragten Berechtigungen lesen. Abbrechen beendet die Anmeldung; späteres erneutes Versuchen bleibt möglich.",en:"Read requested permissions when signing in with Discord. Cancel ends that sign-in attempt; you can retry later."}],
    note:{de:"User Pull und laufende Nachprüfungen sind getrennte Funktionen mit eigener Freigabe. Administrator ersetzt keine Rollen-Hierarchie und erteilt keine Zustimmung zu zusätzlichen OAuth-Berechtigungen.",en:"User Pull and ongoing verification checks are separate features with their own authorization. Administrator does not override role hierarchy or grant consent to additional OAuth scopes."},source:"docs/verification-security.md",
  },
];
