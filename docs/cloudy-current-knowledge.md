# Cloudy: aktuelles Produktwissen

## Gemeinsame öffentliche Quelle

`dashboard/public/cloudy-knowledge.json` enthält die deutschen und englischen
Hilfetexte für Cloudys Seitenhilfe und Chat. Das Dashboard importiert denselben
Katalog, den der Hauptbot pro Chat-Anfrage aus dem vorhandenen Public-Verzeichnis
liest. Ein Update wird mit dem normalen Deployment ausgeliefert; es ist kein
manuelles Hochladen in eine KI-Wissensbank nötig. Ein älterer laufender Build
wird dadurch nicht ohne Deployment aktualisiert.

Der Katalog enthält öffentliche Anleitungen, keine ausgelesenen privaten
Servereinstellungen. Cloudy kennt dadurch weder eine gerade ausgewählte
Ticket-Kategorie noch den tatsächlichen Erfolg einer Nickname-Übernahme oder
die aktuelle Zahl laufender Schichten.

## Aktualisierte Themen

- Gemeinsamer Ticket-Editor mit **Panels und Kategorien**, aufklappbaren
  Bereichen, **Alle öffnen**, Speichern und getrennter Veröffentlichung.
- Eigene Anleitung **Ticket: Nutzer auswählen**: Kategorie auswählen,
  **Nutzerauswahl**, einschalten und speichern. Die Personenauswahl erscheint
  beim Öffnen dieser Kategorie in Discord.
- Eigene Anleitung **Ticket-Panel in einen Kanal senden**: den Panel-Namen
  auswählen, Panel-Kanal wählen, speichern, mindestens eine Kategorie anlegen
  und **Panel senden** verwenden.
- Ticket-Kategorien, Vererbung und Ausnahmen; separate Ticket-KI mit Premium.
- **Aktivitäts-Check** und **Schichtsystem** unter **Team-Alltag** beziehungsweise
  **Team Operations**. Beide sind als vorhandene Navigationsziele bekannt.
- Aktiv-/Inaktiv-Rollen nach Checks, Rollenrechte, Wiederholung fehlgeschlagener
  Änderungen sowie getrennte Einstellungskopien pro Check.
- Texte, Farben, Buttons und direkte Bild-/GIF-Links für Checks und Schichtpanels;
  gespeicherte Schichten und die vorhandenen Discord-Befehle.
- **KI-Chat** ist ausdrücklich grau und nicht anklickbar. Cloudy verwechselt
  diesen Eintrag nicht mit Ticket-KI, KI-Einrichtung oder dem eigenen Chat.
- Nickname-Hintergrundabgleich, Fortschritt, Stoppen und erneute Anwendung;
  Discord-Rollenhierarchie und der geschützte tatsächliche Serverinhaber.
- Teamlisten mit Ebenen und Rollen, eigenem Bild/GIF am Ende und Dateigrenzen.
- Eigene Premium-Rollenzähler in Server Stats.
- Support-Warteraum mit Zeiten, zwei Standardspuren, Premium-Audio und Voice-Rechten.
- Sticky-Editor für Text, Embed und Components v2 mit Custom-Emojis; Administrator
  umfasst die benötigten Rechte.
- Verify-Sicherheit nach OAuth2 mit Mathe, CAPTCHA, Turnstile, Anti-VPN und
  Kontoalter; Betreiber-Variablen sind von geheimen Werten unterschieden.
- Englische Welcome-/Goodbye-Standards, Banner, Profilbild und Components v2.
- Design-Vorschau gegenüber tatsächlichem Discord-Namensformat.
- Honeypot-Standardname, Schutz-DMs, Sprache und der englische Status-Bot.
- **Was ist neu bei CloudTIX?** bietet eine kurze Übersicht.

## Genauere Auswahl und kurze Folgefragen

`bot/utils/cloudy_knowledge.py` bewertet Titel, thematische Stichwörter,
vollständige Suchphrasen und bei kurzen Folgefragen die vorherigen Quellen.
Ein allgemeines „Tickets“ bevorzugt die Hauptanleitung; konkrete Wörter wie
„Nutzerauswahl“ oder „Panel senden“ führen zur jeweiligen Anleitung. Einzelne
unspezifische Wörter sollen keine spezielle direkte FAQ auslösen. KI-Chat
verlangt seinen ausdrücklichen Themenbegriff, damit ein allgemeiner Chatwunsch
nicht als Wunsch nach dem gesperrten Modul behandelt wird.

Häufige Einstiegsfragen können direkt aus den verfassten Anleitungen beantwortet
werden. Fragen nach Fehlern, Ausschalten oder gegenteiligem Verhalten erhalten
bei verfügbarem Anbieter weiterhin kontextbezogene Antworten. Ohne Anbieter
bleibt die dokumentierte Hilfe verfügbar. Fällt ein eingerichteter Anbieter aus,
kann eine gefundene verlässliche Themenanleitung als Ersatz dienen; ohne passende
Quelle bleibt die bisherige Nichtverfügbarkeitsmeldung bestehen.

Der KI-Prompt erklärt ausdrücklich, dass die aktuellen Quellen Vorrang vor alten
Antworten im Gesprächsverlauf haben. Vorhandene Verläufe werden nicht gelöscht.
Cloudy nennt aktuelle Beschriftungen und unterscheidet gespeicherte Einstellungen,
tatsächliche Discord-Übernahme und das Senden eines Panels.

## Navigation und bestätigte Aktionen

Neue FAQ-Einträge können über `destination` auf ihre vorhandene Elternseite
verweisen. Sie erzeugen keine erfundenen URLs. Verfügbar sind weiterhin nur
die von Cloudys bestehender Navigation tatsächlich freigegebenen Ziele.
Neue Aliasnamen helfen unter anderem bei Aktivitäts-Check, Schichten, Teamliste,
Nickname, Sticky und Ticket-Nutzerauswahl.

Modulschalter für Aktivitäts-Check und Schichten sind in der bestehenden
bestätigten Aktionslogik ergänzt. Teilfunktionen wie Statusrollen dürfen nicht
als Aktivierung des gesamten Moduls interpretiert werden. Eine direkte Änderung
benötigt weiterhin Vorschau, ausdrückliche Bestätigung und die vorhandenen
Server-/Bot-Rechte.

Die frühere automatische Ticket-Konfiguration zielte auf ein altes Einzelpanel-
Modell. Der aktuelle Intent besitzt keine eindeutige Panel-/Kategorie-ID. Diese
veralteten Detailfelder sind deshalb aus den beschreibbaren Registern entfernt;
Cloudy führt für solche Wünsche zum passenden aktuellen Editor. Der ausdrücklich
gewünschte allgemeine Tickets-Modulschalter bleibt unterstützt. Anfragen nach
Unterfunktionen werden nicht in ein Modul-Einschalten umgedeutet. Alte gespeicherte
Intents mit den entfernten Feldern werden auch im Browser abgewiesen.

Der gesperrte KI-Chat wird weder als Navigationsziel noch als beschreibbarer
Cloudy-Modulschalter angeboten. Andere vorhandene bestätigte Einstellungs- und
Moderationsaktionen bleiben bestehen. Der Chat führt keine neuen freien Tools,
Shell-Befehle oder beliebige API-Aufrufe aus.

## Künftige Pflege

Bei Änderungen an sichtbaren Funktionen den jeweiligen Eintrag und seine
konkreten Schritte mitpflegen. Neue echte Seiten benötigen einen katalogisierten
Pfad; reine Hilfethemen verwenden einen leeren Pfad und optional die bestehende
Elternseite als `destination`. Stichwörter gehören in `keywords`; direkte FAQs
sind mit `direct_answer` gekennzeichnet. `requires_keywords` grenzt ausdrücklich
benannte Themen ein. Quellen sollen auf die aktuelle Implementierung oder ihre
Anleitung zeigen. Zugriff und Aktionsfähigkeiten werden separat im begrenzten
Register gepflegt; ein Wissenseintrag erteilt keine Berechtigungen.

## Prüfungen

JSON-Syntaxprüfung, Python-Kompilierung der vier betroffenen Bot-Module,
TypeScript-Prüfung, Next.js-Produktionsbuild und `git diff --check` erfolgreich.
Vorhandene allgemeine Lint-Warnungen bleiben bestehen. Keine Testsuiten,
Live-KI-Anfragen, Browserprüfung oder Discord-Aktionen für diese Änderung ausgeführt.
