<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Schichtsystem

## Schichtsystem

### Beschreibung

Verwalte Dienstzeiten und Pausen und sieh dir die Wochenberichte an.

### Funktionsweise

Teammitglieder starten und beenden ihre Schicht per Knopf oder Befehl. Pausen, Statistik und Wochenübersicht sind enthalten.

Team-Alltag → Schichtsystem: Kanal, Teamrollen, Titel und Sprache einstellen. Nachrichtentext, Farbe, direkte Bild-/GIF-URL und On-/Off-Shift-Buttontexte sind anpassbar. Speichern und Schichtpanel veröffentlichen. Mitglieder starten und beenden per Button oder /shift on bzw. /shift off. Die Übersicht und /shift list zeigen laufende Schichten inklusive Pausenstatus. Das öffentliche Schichtpanel ist Components v2 mit allen Buttons im Kasten und passenden Custom-Emojis: Schicht starten/beenden, Pause starten/beenden, Meine Statistiken, Wochenübersicht, Schichthistorie, Teamübersicht, Aktualisieren und Meine Schichten als Dashboard-Link. Die Teamübersicht ist privat und blätterbar. Bestehende gespeicherte Panels werden nach dem Bot-Start an derselben Nachricht aktualisiert; Speichern übernimmt Änderungen sofort. Meine Statistiken öffnet ein privates Components-V2-Panel mit statusabhängigen Start-/Ende-/Pausenbuttons, Wochenübersicht und Historie. Zusätzliche Befehle: /shift stats, /shift week, /shift history, /shift pause, /shift resume. Normale Nutzer öffnen im persönlichen Dashboard Meine Schichten unter /dashboard/shifts; sie benötigen keine Serververwaltungsrechte. Statistiken zeigen aktive Gesamt-/Wochenzeit, abgeschlossene Schichten, aktuelle Schicht, Pausen und paginierte Historie. Wochen laufen Montag bis Sonntag in Europe/Berlin; vergangene Wochen werden automatisch und nach Neustarts nachholbar archiviert. Pausen zählen nicht als Dienstzeit. Nur Administratoren, Server-Verwalter und freigegebene Teamleitungen dürfen andere Mitglieder und Teamstatistiken sehen. Schichten und Pausen bleiben nach Bot-Neustart erhalten. Pro Server ist ein Panel aktiv; ein anderer Zielkanal ersetzt das vorherige aktive Panel. Neu: Unter Planung & Team gibt es Wochenplan mit buchbaren Schichtplätzen, Schichttausch mit optionaler unabhängiger Leitungsfreigabe, Übergaben beim Dienstende, Wochenziele pro Rolle mit genehmigten Abwesenheiten und Probezeitbewertungen. Die höchste passende Rolle bestimmt das Ziel. /teamplan view öffnet eine private Buchungsauswahl, /teamplan end beendet mit Übergabe, /teamplan goal zeigt den Fortschritt. Eine Reservierung startet keine Dienstzeit.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Schichtsystem öffnen.
2. Kanal und Teamrollen wählen.
3. Optional ein Schichtprotokoll festlegen.
4. Speichern und das Schichtpanel veröffentlichen.

### Bedienung

Zugehörige Befehle: `activity cancel`, `activity end`, `activity list`, `activity report`, `activity start`, `shift history`, `shift list`, `shift off`, `shift on`, `shift panel`, `shift pause`, `shift resume`, `shift stats`, `shift week`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Schichtsystem

### Häufige Fehler

- Jemand kann keine Schicht starten.
- Eine Schicht wurde automatisch beendet.
- Schichtsystem reagiert überhaupt nicht.

### Problemlösungen

- **Jemand kann keine Schicht starten.** Die Person braucht eine der eingestellten Teamrollen.
- **Eine Schicht wurde automatisch beendet.** Das passiert, wenn jemand die Teamrolle oder den Server verliert.
- **Schichtsystem reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- /shift panel
- /shift on
- /shift off
- /shift list

## Schichtsystem: Schichten

### Anleitung

| Befehl | Wirkung |
|---|---|
| `/shift panel` | Panel mit allen Knöpfen veröffentlichen |
| `/shift on` und `/shift off` | Eigene Schicht beginnen oder beenden |
| `/shift list` | Aktive Schichten anzeigen |

Im Panel gibt es außerdem Pausen, eigene Statistik, Wochenübersicht und Historie. Schichten überstehen einen Neustart des Bots. Verliert jemand die Teamrolle oder den Server, endet die Schicht automatisch.

Unter **Support & Team → Schichtsystem** legst du ein eigenes **Schichtprotokoll** fest. Im Dashboard planst du Termine, Tausch, Übergaben und Ziele.
