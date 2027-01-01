<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Tickets

## Tickets

### Beschreibung

Richte Ticket-Panels ein und lege fest, wer welche Anfragen bearbeitet.

### Funktionsweise

Mitglieder öffnen über Knöpfe oder ein Auswahlmenü ein Ticket. Der Bot legt dafür einen eigenen privaten Kanal in der gewählten Discord-Kategorie an. Sehen können ihn die Person, die ihn geöffnet hat, die eingestellten Teamrollen und Administratoren.

Tickets hat eine gemeinsame Arbeitsansicht: Das erste Panel öffnet direkt. Wähle unter Panels und Kategorien das Panel oder eine Kategorie; am Handy die Auswahl erst aufklappen. Basis und Rechte, Kategorien, Nutzerauswahl, Nachrichten und Bilder, Öffnungszeiten, Formulare, Textbausteine, Bewertungen, Automationen, Übernahme, Protokolle und Benachrichtigungen sind Reiter auf derselben Seite; beim Wechsel bleiben deine Eingaben erhalten. Rechts zeigt die Vorschau das Panel wie in Discord. Änderungen speichern oben betrifft die aktuelle Auswahl. Panel senden ist eine getrennte Aktion im Panelkopf. Benachrichtigungen speichern ihre DM-Einstellungen sofort. Ticket-KI ist ein eigener Premium-Bereich.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder im Timeout
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Dashboard öffnen, Server auswählen und Support & Team → Tickets öffnen.
2. Neues Panel wählen oder ein vorhandenes Panel anklicken.
3. Unter „Basis und Rechte“ die Teamrollen festlegen.
4. Mindestens eine Ticket-Kategorie anlegen und ihr eine vorhandene Discord-Kategorie zuweisen.
5. Oben den Panel-Kanal auswählen.
6. Änderungen speichern.
7. Panel senden.

### Bedienung

Im Ticket übernimmt das Team mit „Claim“, gibt es mit „Release“ wieder frei und schließt es mit „Close“. Unter „Ticket options“ stehen Priorität, Textbausteine und Teilnehmer.

Zugehörige Befehle: `ticket`, `ticket claim`, `ticket close`, `ticket create`, `ticket lock`, `ticket unlock`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets

### Häufige Fehler

- Beim Öffnen erscheint, dass die Kategorie gelöscht oder falsch eingerichtet ist.
- Der Bot meldet, dass er keine Kanäle anlegen darf.
- Ein alter Knopf reagiert nicht.
- Ein Mitglied kann kein weiteres Ticket öffnen.
- Mitglieder können ihr Ticket nicht selbst schließen.
- Das gesendete Panel zeigt noch den alten Stand.
- Tickets reagiert überhaupt nicht.

### Problemlösungen

- **Beim Öffnen erscheint, dass die Kategorie gelöscht oder falsch eingerichtet ist.** Der Ticket-Kategorie fehlt eine vorhandene Discord-Kategorie. Kategorie im Dashboard öffnen, Discord-Kategorie neu auswählen und speichern.
- **Der Bot meldet, dass er keine Kanäle anlegen darf.** Der Bot braucht „Kanäle verwalten“ und muss die gewählte Discord-Kategorie sehen. In einer Discord-Kategorie sind höchstens 50 Kanäle möglich.
- **Ein alter Knopf reagiert nicht.** Sende das Panel neu. Offene Tickets bleiben erhalten.
- **Ein Mitglied kann kein weiteres Ticket öffnen.** Das Ticketlimit pro Person ist erreicht. Es steht unter „Basis und Rechte“ und beträgt zu Beginn drei offene Tickets.
- **Mitglieder können ihr Ticket nicht selbst schließen.** Zu Beginn darf nur das Team schließen. Die Schließrechte stehen unter „Basis und Rechte“.
- **Das gesendete Panel zeigt noch den alten Stand.** Speichern und Senden sind getrennt. Speichere die Änderung und sende oder aktualisiere danach das Panel.
- **Tickets reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Bis zu 25 Ticket-Arten pro Panel.
- Ein Formular hat höchstens fünf Felder.
- Bis zu 25 Textbausteine.
- Eigene Eröffnungsformulare je Kategorie benötigen Premium.

### Beispiele

- Ein Panel „Support“ mit den Arten Allgemein, Beschwerde und Bewerbung in derselben Discord-Kategorie.

## Tickets: Tickets

### Anleitung

Mitglieder öffnen über ein Panel ein Ticket, dein Team bearbeitet es in einem eigenen Kanal.

## Tickets: In fünf Schritten starten

### Anleitung

1. **Dashboard → Server → Tickets** öffnen und **Neues Panel** wählen.
2. Unter **Basis und Rechte** die Teamrollen festlegen.
3. Mindestens eine **Kategorie** erstellen, etwa „Support“ oder „Beschwerde“.
4. **Änderungen speichern** und einen Kanal auswählen.
5. **Panel senden**.

> [!TIP]
> Speichern und Senden sind getrennt. Ein bereits gesendetes Panel zeigt Änderungen erst, nachdem du es erneut sendest.

## Tickets: Was du einstellen kannst

### Anleitung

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

## Tickets: Automatische Erinnerungen

### Anleitung

Unter **Automationen** erinnert der Bot die Seite, die als Nächstes antworten muss:

- **Mitglied hat zuletzt geschrieben:** Nach der eingestellten Zeit wird das Team erinnert. Ist das Ticket übernommen, nur die zuständige Person.
- **Team hat zuletzt geschrieben:** Nach der eingestellten Zeit wird das Mitglied erinnert.

Jede neue Nachricht startet die Zeit neu. Pro Wartezeit kommt eine Erinnerung, geprüft wird einmal pro Minute. Außerhalb der Öffnungszeiten wird das Team nicht erinnert.

## Tickets: Bewertungen

### Anleitung

Nach dem Schließen kann die Person Sterne vergeben. Eine Karte mit Kategorie, Dauer und Sternen erscheint im eingestellten Kanal. Private Formularantworten bleiben im internen Kanal.

## Tickets: Ticket-KI

### Anleitung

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

## Tickets: Häufige Fragen

### Anleitung

**Ein alter Knopf reagiert nicht.** Sende das Panel neu. Bestehende Tickets bleiben erhalten.

**Der Bot kann keine Kanäle anlegen.** Er braucht **Kanäle verwalten** und muss die gewählte Kategorie sehen.

## Tickets: Felder und Grenzwerte

### Felder

- `categories`: eigener Aufbau, im Dashboard bearbeiten
- `channel`: vorhandener Kanal
- `embed_description`: Text mit höchstens 4000 Zeichen
- `embed_image_url`: öffentliche https-Adresse
- `embed_thumbnail_url`: öffentliche https-Adresse
- `embed_title`: Text mit höchstens 256 Zeichen
- `layout`: eigener Aufbau, im Dashboard bearbeiten
- `name`: Text mit höchstens 100 Zeichen
- `panel_type`: Auswahl aus button, dropdown
- `select_placeholder`: Text mit höchstens 150 Zeichen
- `settings`: eigener Aufbau, im Dashboard bearbeiten
- `ticket_created_message`: Text mit höchstens 1900 Zeichen
- `ticket_welcome_message`: Text mit höchstens 1900 Zeichen
- `ticket_welcome_title`: Text mit höchstens 256 Zeichen
