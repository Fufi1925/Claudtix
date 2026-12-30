<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Honeypot

## Honeypot

### Beschreibung

Wähle den Köderkanal und lege fest, wie der Bot auf Nachrichten darin reagiert.

### Funktionsweise

Der Honeypot ist ein Köderkanal. Wer dort schreibt, ist meist ein übernommenes Konto. Der Bot bannt das Konto, entfernt seine Nachrichten und hebt den Bann direkt wieder auf.

Honeypot verwendet den Standardkanal D0NT-S3NT-H3R3; Discord kann den Namen in Kleinbuchstaben darstellen. Bekannte alte Standardnamen werden nach dem Bot-Start bei passenden Rechten umbenannt, eigene Kanalnamen bleiben erhalten. Der neue Name ändert die Schutzlogik nicht und garantiert keine Unkenntlichkeit. Bei Honeypot-Aktionen versucht CloudTIX eine eigene Schutz-DM mit animierter Karte und nach erfolgreicher Entbannung einem möglichen Rückkehr-Link. Ein Link umgeht keinen noch aktiven Bann.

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

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Honeypot öffnen und einschalten.
2. Einen eigenen Kanal wählen oder den Kanal „d0nt-s3nt-h3r3“ anlegen lassen.
3. Speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Honeypot

### Häufige Fehler

- Jemand wurde aus Versehen entfernt.
- Honeypot reagiert überhaupt nicht.

### Problemlösungen

- **Jemand wurde aus Versehen entfernt.** Der Bann wird automatisch wieder aufgehoben. Die Person kann über einen neuen Einladungslink zurückkommen.
- **Honeypot reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Der Bot braucht „Mitglieder bannen“ und „Nachrichten verwalten“.

### Beispiele

- Sicherheit → Honeypot öffnen und einschalten.

## Honeypot: Honeypot

### Anleitung

Der Honeypot ist ein Kanal, in den kein Mensch schreiben soll. Wer es doch tut, ist meist ein übernommenes Konto.

1. **Dashboard → Honeypot** einschalten.
2. Der Bot legt den Kanal `d0nt-s3nt-h3r3` an oder verwendet deinen.
3. Wer dort schreibt, wird gebannt, seine Nachrichten werden entfernt und der Bann wird gleich wieder aufgehoben.

Betroffene erhalten vorher eine Erklärung und, wenn möglich, einen Rückkehr-Link.
