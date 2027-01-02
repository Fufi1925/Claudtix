<p align="center"><img src="../assets/banner/ki.svg" alt="Künstliche Intelligenz" width="100%"></p>

# Künstliche Intelligenz

CloudTIX nutzt KI an mehreren Stellen. Jede Funktion ist einzeln einschaltbar.

| Funktion | Wofür | Premium |
|---|---|---|
| **Ticket-KI** | Antwortet in Tickets mit eurem Wissen | ja |
| **Beta Ticket-KI** | Nur auf dem CloudTIX Support-Server, siehe [Anleitung](beta-ticket-ki.md) | – |
| **Claudex** | KI-Kanal für deinen Server | ja |
| **KI-Chat** | Unterhaltung mit `/chat` | nein |
| **Cloudy** | Hilfe auf der Website | nein |
| **KI verbinden** | Server per KI-Assistent einrichten | nein |

Die Ticket-KI ist unter [Tickets](tickets.md#ticket-ki) beschrieben, Cloudy unter [Cloudy](../dashboard/cloudy.md).

## Claudex

Claudex antwortet in einem eigenen Kanal und kennt auf Wunsch deine Quellen. Du richtest ihn unter **Support & Team → Mehr → KI-Chat** ein.

- Kontingent: **400 Antworten pro Tag** und **12.000 pro Monat** je Premium-Server. Fehler und Ablehnungen kosten nichts.
- Mehr Kontingent beantragst du direkt im Dashboard.
- Bis zu fünf Quellen: öffentliche HTTPS-Seiten, TXT, MD, CSV oder PDF bis 20 Seiten.

## KI-Chat

```text
/chat text:Hallo, ich heiße Alex.
/chat-clear
/chat-channel channel:#ki-chat enabled:True
```

Jede Unterhaltung gehört zu einer Person, einem Server und einem Kanal. Der Bot merkt sich die letzten zehn Frage-Antwort-Paare, höchstens 30 Tage lang. Zwischen zwei Fragen liegen zehn Sekunden.

## KI verbinden

Verbinde einen KI-Assistenten mit CloudTIX und richte deinen Server per Chat ein.

1. Beim Assistenten die Adresse als Connector eintragen: `https://cloudtix.vercel.app/api/mcp`
2. Der Assistent zeigt einen Code, der fünf Minuten gilt.
3. Unter [Mein Konto](https://cloudtix.vercel.app/konto) nach „KI verbinden“ suchen. Nach dem Laden begrüßt dich Cloudy. Wähle **Tour beginnen** für sechs Schritte oder **Später**. Cloudy trägt dabei dein aktuelles Outfit. Über **Tour starten** kannst du die Tour wiederholen.
4. Den Server nach Name oder ID suchen, auswählen und den eigenen Code mit **Verbinden** bestätigen.

Die Kopplung gilt eine Stunde und endet bei Trennung oder Bot-Neustart. Der Assistent muss seine Sitzungskennung behalten. Bei einer erneuten Initialisierung kann er die Sitzung auch über sein privates Cookie fortsetzen. Für häufig wechselnde Sitzungen kannst du den privaten Connector-Schlüssel aus deinem Konto im Client hinterlegen.

Mit `change_history` siehst du die letzten 50 Aktionen für dein Konto auf diesem Server auch nach erneuter Kopplung. Nur Einträge mit einer Undo-ID lassen sich über `undo_change` zurücknehmen.

Bei Gewinnspielen kannst du zuerst eine Vorschau ohne Veröffentlichung anfordern. Gib Preis, Kanal, Gewinnerzahl und Laufzeit in Minuten an. Überschrift, Beschreibung, Buttontext, Emoji, Bild und Farbe sind optional. In `ask` und `auto` bestätigst du Änderungen im Konto. In `full` werden sie direkt ausgeführt. Verwende bei Wiederholungen dieselbe `request_id`. Ohne Schlüssel fasst CloudTIX identische Aufrufe eine Stunde lang zusammen.

Über den Teilnahmebutton zählt der Bot die Einträge und lost am Ende automatisch aus. Mit der Nachrichten-ID kannst du das Gewinnspiel abfragen, bearbeiten, vorzeitig beenden, neu auslosen oder abbrechen. Eine neue Laufzeit beginnt beim Speichern.

Bei Tickets kann der Assistent Panel, Kategorien, Eröffnungsfragen, Bilder und Erinnerungen bearbeiten. Eine Kategorie mit offenen Tickets lässt sich so nicht löschen. Gelöschte Kategorien kommen nicht zurück.

Zu Beginn fragt CloudTIX bei jeder Änderung nach. Ob der Assistent mehr selbst darf, bestimmst nur du im Konto. Gib Zugangsdaten nie in einen Chat ein.

Den CloudTIX-Supportserver können nur Owner aus `OWNER_IDS` mit dem Recht „Server verwalten“ auswählen.

### Nachrichten und Tickets per KI

Schreib einfach, was du möchtest. Beispiele:

```text
Gestalte mein Ticket-Panel neu, mit Logo rechts und einem Regeln-Button.
Füge meinem Ticket-Panel die Themen Bewerbung und Partner hinzu.
Fasse meine drei Ticket-Panels zu einem zusammen.
Zeig Mitglieder und Boosts als Server Stats in der Kategorie Infos.
```

| Bereich | Was die KI einstellen kann |
|---|---|
| Nachrichten, Ticket-Panel, Begrüßung, Abschied, Sticky | Vollständige Components-V2-Designs aus Text, Bildern, Galerien, Abschnitten, Trennlinien und Link-Knöpfen |
| Ticket-Panel | Bis zu 25 Ticket-Arten in einem Panel, alle in derselben Discord-Kategorie |
| Server-Statistiken | Alles aus dem Dashboard: Zähler, eigene Statistiken mit Filtern, Kategorie, Reihenfolge, Abstand, Format und Verhalten. Es gelten dieselben Plätze |
| Anti-Nuke (`antinuke`) | Ein- und ausschalten, Stufe, Maßnahme, Bereiche mit Grenzen, Ausnahmen, Vertrauenspersonen und Meldungen ändern, Vorfälle lesen, Probleme finden |
| AutoMod (`automod`) | Ein- und ausschalten, Regeln ändern, Wortregeln anlegen, ändern und löschen, Ausnahmen, erlaubte Websites und Protokoll, Vorfälle und Zahlen lesen |
| Banner (`banner`) | CloudTIX-Banner, kein Banner oder ein eigenes per Link. Das eigene braucht Premium dieses Servers |
| Honeypot | Ein- und ausschalten, Kanal, Maßnahme, Warnung, Ausnahmen und Meldungen ändern, Zahlen lesen, Probleme finden, zurücksetzen |
| Mehrere Panels | Zusammenführen, offene Tickets und Teamrollen bleiben erhalten |

- Stickys unterstützen Text, Bilder, Trennlinien und Link-Knöpfe.
- Ein Design ersetzt Titel, Text und Bilder des Moduls. Mit **Klassisches Design nutzen** im Dashboard kehrst du zurück.
- Wird der Schutz schwächer, verlangt Anti-Nuke zuerst `confirm_weaker`, AutoMod beim Ausschalten `confirm_off`. Danach gibst du die Änderung im Dashboard frei, auch im Modus **Vollzugriff**. Sie steht im Protokoll.
- Anti-Nuke abschwächen können auch über die KI nur der Serverbesitz und Vertrauenspersonen.
- Beim Honeypot fragt die KI nach, bevor sie einen Kanal verwendet, in dem Mitglieder schreiben. Im Modus **Automatisch** gibst du jede Honeypot-Änderung selbst frei.
- Ein weiteres Panel legt die KI nur an, wenn du es ausdrücklich verlangst.

## Für Betreiber

| Variable | Verwendung |
|---|---|
| `GROQ_TICKET_AI_KEY` | Ticket-KI, Beta Ticket-KI, Claudex und RP-Assistent |
| `GROQ_TICKET_AI_VISION_MODEL` | Freiwillig: anderes Modell für Bilder. Ohne Angabe gilt ein bei Groq verfügbares Bildmodell |
| `GROQ_API_KEY` oder `GOOGLE_API_KEY` | KI-Chat, Groq hat Vorrang |
| `AI_CHAT_MODEL`, `AI_CHAT_GEMINI_MODEL` | Modellauswahl im KI-Chat |

Alle Schlüssel gehören nur auf den Bot-Server.

## Logging und Support-Warteschlange über MCP

Bitte die verbundene KI zum Beispiel „Leite Nachrichten-Logs nach #nachrichten und Sprach-Logs nach #voice weiter.“ Die Kanalwahl aktiviert den jeweiligen Log-Typ. Du kannst ihn auch ausschalten und den Kanal behalten.

Für die Warteschlange kannst du sagen „Nutze Lobby als Warteraum, benachrichtige #support und erwähne die Rolle Support-Team.“ Gib für eigene Ansagen mit Premium je einen direkten öffentlichen HTTPS-Audiolink für offene und geschlossene Zeiten an. Lass den Importstatus prüfen, bevor du die Ansage verwendest. Beide Spuren lassen sich einzeln auf die Standardansage zurücksetzen.

Im Werkzeug `dashboard` findest du die Felder über `catalog`. Lies `logging` oder `supportqueue` mit `read`, ändere mit `update` nur die gewünschten Felder und prüfe sie nach der Freigabe erneut. Schicke `audio_open` und `audio_closed` jeweils einzeln.

## Dashboard-Emojis über MCP verwenden

Mit `bot_emojis` erhältst du alle einsetzbaren Bot-Emojis mit Discord-ID. Über `search` und `category` kannst du die Auswahl eingrenzen, etwa auf „Mitglieder“. Nutze den Schlüssel im Text als `{{emoji:mono_member}}` und im Feld `button_emoji` als `{{emoji:mono_link}}`. Bei `discord` mit Aktion `post` gelten die Platzhalter in Textblöcken und im Feld `emoji` einzelner Buttons. Vorschauen ohne bestätigte ID bleiben im Dashboard.
