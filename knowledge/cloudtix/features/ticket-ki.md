<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Ticket-KI

## Ticket-KI

### Beschreibung

Die Ticket-KI beantwortet Fragen mit dem Wissen, das der Server ihr gibt.

### Funktionsweise

Die Ticket-KI beantwortet Fragen mit dem Wissen, das der Server ihr gibt. Findet sie nichts Passendes, sagt sie das und verweist an das Team. Sie hört auf, sobald jemand das Ticket übernimmt.

Im Ticket-KI-Tab verwaltest du die freigegebene Wissensbank und die Antwortregeln des ausgewählten Servers. Dieser Bereich benötigt Server-Premium. Hinterlege Wissen, prüfe Antworten und aktiviere die gewünschten Ticket-Kategorien. Das automatische Antworten auf den Öffnungsgrund ist ein eigener freiwilliger Schalter. Der persönliche Cloudy-Chat verändert diese Wissensbank nicht.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.
- Benötigt Premium für den Server.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Mitglieder im Timeout

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Support & Team → Tickets öffnen und oben den Tab „Ticket-KI“ wählen.
2. Wissen eintragen, eine Textdatei hochladen oder den Server einlesen lassen und den Entwurf prüfen.
3. Im Testchat Fragen stellen.
4. Den Assistenten und die gewünschten Ticket-Kategorien einschalten und speichern.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Support & Team → Tickets → Ticket-KI

### Häufige Fehler

- Die Ticket-KI antwortet nicht.
- Die KI sagt, sie habe keine verlässliche Information.
- Ticket-KI reagiert überhaupt nicht.

### Problemlösungen

- **Die Ticket-KI antwortet nicht.** Prüfe der Reihe nach: Premium aktiv, Assistent eingeschaltet, Kategorie eingeschaltet, Wissen vorhanden, Ticket noch nicht übernommen.
- **Die KI sagt, sie habe keine verlässliche Information.** Im Serverwissen fehlt die Antwort. Ergänze sie über „Wissen merken“.
- **Ticket-KI reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- 200 Einträge, 100 KB Text, Dateien bis 5 MB.

### Beispiele

- Support & Team → Tickets öffnen und oben den Tab „Ticket-KI“ wählen.
