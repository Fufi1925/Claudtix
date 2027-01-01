<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Honeypot

## Honeypot

### Beschreibung

Stelle eine Falle für Spam-Bots auf und bestimme, was mit ihnen passiert.

### Funktionsweise

Der Honeypot ist ein Köderkanal, in den niemand schreiben soll. Wer es doch tut, ist meist ein Spam-Bot oder ein gestohlenes Konto. Standard ist Softban: bannen, Nachrichten löschen, sofort entbannen. Möglich sind auch Nur beobachten, Timeout, Kick und Bann.

Der Honeypot ist ein Kanal, in den niemand schreiben soll. Wer es doch tut, ist meist ein Spam-Bot oder ein gestohlenes Konto. Beim ersten Öffnen genügt „Honeypot einschalten“: CloudTIX legt den Kanal ganz oben an und sendet die Warnung. Unter „Maßnahme“ wählst du Nur beobachten, Timeout, Kick, Softban oder Bann. Unter „Nachricht“ schreibst du einen eigenen Warntext mit Vorschau. Unter „Ausnahmen“ schützt du dein Team, Rollen und einzelne Mitglieder. Unter „Kanäle“ stehen Köderkanal, Protokollkanal, erwähnte Rolle und Zurücksetzen. Die Übersicht zeigt Probleme, Zahlen und die Vorfälle der letzten 30 Tage.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Kanäle verwalten
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Honeypot öffnen.
2. „Neuer Kanal ganz oben“ lassen oder einen unbenutzten Kanal wählen.
3. Maßnahme wählen und „Honeypot einschalten“ drücken.
4. Unter „Ausnahmen“ prüfen, ob dein Team geschützt ist.
5. Optional unter „Kanäle“ einen Protokollkanal wählen.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Honeypot

### Häufige Fehler

- Es passiert nichts, wenn jemand schreibt.
- Der gewählte Kanal wird abgelehnt.
- Jemand wurde aus Versehen entfernt.
- Honeypot reagiert überhaupt nicht.

### Problemlösungen

- **Es passiert nichts, wenn jemand schreibt.** Die Übersicht nennt den Grund, zum Beispiel ein fehlendes Recht oder eine Rolle über der Bot-Rolle. Ausgenommene Rollen, Mitglieder, dein Team und der Inhaber werden nie bestraft.
- **Der gewählte Kanal wird abgelehnt.** In dem Kanal wurde in den letzten 14 Tagen geschrieben oder Discord nutzt ihn für Systemnachrichten. Nimm einen unbenutzten Kanal.
- **Jemand wurde aus Versehen entfernt.** Beim Softban ist der Bann schon aufgehoben, ein neuer Einladungslink genügt. Nimm die Person danach unter „Ausnahmen“ auf.
- **Honeypot reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Je nach Maßnahme braucht der Bot „Mitglieder bannen“, „Mitglieder kicken“ oder „Mitglieder im Timeout“.
- Vorfälle bleiben 30 Tage sichtbar.

### Beispiele

- Sicherheit → Honeypot öffnen.

## Honeypot: Honeypot

### Anleitung

Der Honeypot ist ein Kanal, in den niemand schreiben soll. Wer es doch tut, ist meist ein Spam-Bot oder ein gestohlenes Konto.

1. **Dashboard → Honeypot** öffnen. Ein neuer Kanal ganz oben und Softban sind schon ausgewählt.
2. **Honeypot einschalten** wählen. Der Bot legt den Kanal `d0nt-s3nt-h3r3` an und sendet die Warnung in der Serversprache.
3. Auf der Übersicht steht, ob die Falle arbeitet. Fehlt etwas, führt **Beheben** zur passenden Einstellung.

| Bereich | Inhalt |
|---|---|
| Übersicht | Weg eines Vorfalls, Probleme, Zahlen und Vorfälle der letzten 30 Tage |
| Maßnahme | Nur beobachten, Timeout, Kick, Softban oder Bann |
| Nachricht | Eigene Überschrift und eigener Text mit Vorschau. Leere Felder zeigen den Standardtext |
| Ausnahmen | Dein Team, Rollen und einzelne Mitglieder |
| Kanäle | Köderkanal, Protokollkanal, erwähnte Rolle und Zurücksetzen |

- **Softban** bannt, löscht die letzten Nachrichten und entbannt sofort. Wer gehackt wurde, kann zurückkommen.
- **Nur beobachten** bestraft niemanden und eignet sich zum Ausprobieren.
- **Nie bestraft** werden Inhaber, Bots und Ausnahmen. Der Schutz für dein Team ist eingeschaltet und gilt für alle mit einem Moderationsrecht.
- **Kanal mit Gesprächen:** Wurde dort in den letzten 14 Tagen geschrieben, fragt das Dashboard nach. System- und Regelkanäle sind gesperrt.
- **Abgelehnte Maßnahmen** erscheinen nur im Dashboard. In Discord bleibt es still.
- **Zurücksetzen** lässt Köderkanal und Zahlen stehen.

Betroffene erhalten eine Erklärung und beim Softban, wenn möglich, einen Rückkehr-Link. Unter **Maßnahme** schaltest du das ab.

Die Summen aller Server stehen öffentlich unter [`/honeypot/stats`](https://cloudtix.vercel.app/honeypot/stats), ohne Server und Konten.

## Honeypot: Felder und Grenzwerte

### Felder

- `action`: Auswahl aus softban, kick, timeout, ban, observe
- `channel_id`: eigener Aufbau, im Dashboard bearbeiten
- `confirm_active_channel`: Schalter an oder aus
- `delete_days`: Zahl von 0 bis 7
- `enabled`: Schalter an oder aus
- `exempt_members`: eigener Aufbau, im Dashboard bearbeiten
- `exempt_roles`: eigener Aufbau, im Dashboard bearbeiten
- `log_channel_id`: eigener Aufbau, im Dashboard bearbeiten
- `message_text`: eigener Aufbau, im Dashboard bearbeiten
- `message_title`: eigener Aufbau, im Dashboard bearbeiten
- `notify_member`: Schalter an oder aus
- `notify_role_id`: eigener Aufbau, im Dashboard bearbeiten
- `protect_staff`: Schalter an oder aus
- `timeout_minutes`: Zahl von 1 bis 40320
