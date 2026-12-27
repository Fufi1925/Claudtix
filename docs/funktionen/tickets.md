<p align="center"><img src="../assets/banner/tickets.svg" alt="Tickets" width="100%"></p>

# Tickets

Mitglieder öffnen über ein Panel ein Ticket, dein Team bearbeitet es in einem eigenen Kanal.

<p align="center"><img src="../assets/grafik/ticket.svg" alt="Panel, Ticket-KI, Übernahme, Schließen und Bewertung" width="100%"></p>

## In fünf Schritten starten

1. **Dashboard → Server → Tickets** öffnen und **Neues Panel** wählen.
2. Unter **Basis und Rechte** die Teamrollen festlegen.
3. Mindestens eine **Kategorie** erstellen, etwa „Support“ oder „Beschwerde“.
4. **Änderungen speichern** und einen Kanal auswählen.
5. **Panel senden**.

> [!TIP]
> Speichern und Senden sind getrennt. Ein bereits gesendetes Panel zeigt Änderungen erst, nachdem du es erneut sendest.

## Was du einstellen kannst

| Bereich | Inhalt |
|---|---|
| Basis und Rechte | Teamrollen, Ticketlimit, Kanalnamen, Schließrechte |
| Kategorien | Eigene Rollen, Discord-Kategorie, Ausnahmen vom Panel |
| Nutzerauswahl | Auswahl der betroffenen Person, zum Beispiel bei Beschwerden |
| Nachrichten und Bilder | Panel, Eröffnungstext, Formular und Vorschau |
| Öffnungszeiten | Zeitzone und Zeitfenster |
| Textbausteine | Antworten für wiederkehrende Fragen |
| Bewertungen | Sterne und eigenes Formular nach dem Schließen |
| Automationen und Übernahme | Automatische Schritte, Zuständigkeit im Team |
| Protokolle und Archiv | Protokollkanal, Archiv-Kategorie, Transkripte |
| Benachrichtigungen | Direktnachrichten an Mitglieder |

Kategorien übernehmen die Vorgaben ihres Panels, bis du dort etwas anderes einstellst. Eigene Eröffnungsformulare je Kategorie benötigen Premium.

## Automatische Erinnerungen

Unter **Automationen** erinnert der Bot die Seite, die als Nächstes antworten muss:

- **Mitglied hat zuletzt geschrieben:** Nach der eingestellten Zeit wird das Team erinnert. Ist das Ticket übernommen, nur die zuständige Person.
- **Team hat zuletzt geschrieben:** Nach der eingestellten Zeit wird das Mitglied erinnert.

Jede neue Nachricht startet die Zeit neu. Pro Wartezeit kommt eine Erinnerung, geprüft wird einmal pro Minute. Außerhalb der Öffnungszeiten wird das Team nicht erinnert.

## Bewertungen

Nach dem Schließen kann die Person Sterne vergeben. Eine Karte mit Kategorie, Dauer und Sternen erscheint im eingestellten Kanal. Private Formularantworten bleiben im internen Kanal.

## Ticket-KI

Die Ticket-KI beantwortet Fragen mit dem Wissen, das du ihr gibst. Sie benötigt Premium für den Server.

1. Tab **Ticket-KI** öffnen.
2. Wissen eintragen, eine Textdatei hochladen oder den Server einlesen lassen und den Entwurf prüfen.
3. Im Testchat Fragen stellen.
4. Den Assistenten und die gewünschten Kategorien einschalten.

- Findet sie keine belegte Antwort, sagt sie das und verweist an dein Team.
- Sie hört auf, sobald jemand aus dem Team das Ticket übernimmt oder schließt.
- Auf Wunsch reagiert sie schon auf den Eröffnungsgrund und liest dabei Bilder, Text, PDF und DOCX.
- Ticketgespräche werden von der KI nicht gespeichert.

Grenzen: 200 Einträge, 100 KB Text, Dateien bis 5 MB.

## Häufige Fragen

**Ein alter Knopf reagiert nicht.** Sende das Panel neu. Bestehende Tickets bleiben erhalten.

**Der Bot kann keine Kanäle anlegen.** Er braucht **Kanäle verwalten** und muss die gewählte Kategorie sehen.
