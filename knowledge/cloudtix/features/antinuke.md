<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Anti-Nuke

## Anti-Nuke

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Lege fest, wann CloudTIX gefährliche Änderungen auf dem Server stoppt.

### Funktionsweise

Anti-Nuke überwacht Banns, Kicks, gelöschte Kanäle und Rollen, fremde Bots, Webhooks und weitere Änderungen. Überschreitet jemand die Schwelle, greift der Bot ein. Vertraute Personen und Bots lassen sich je Bereich ausnehmen.

Anti-Nuke bietet Schutz vor gefährlichen Serveränderungen. Prüfe den Hauptschalter, die einzelnen Schutzmodule und die Whitelist. Vertraue nur den benötigten Personen. Prüfe die angebotenen Aktionen und Grenzen sorgfältig und speichere bewusst. Aktiver Schutz garantiert keine vollständige Sicherheit.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten
- Rollen verwalten
- Kanäle verwalten
- Nachrichten verwalten
- Audit-Log einsehen

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Anti-Nuke öffnen.
2. Prüfen, ob die angezeigten Discord-Rechte vollständig sind.
3. Schutz einschalten und die einzelnen Bereiche prüfen.
4. Vertraute Personen nur für die Aktionen ausnehmen, die sie wirklich brauchen.
5. Bei Bedarf unter „Erweitert“ eigene Schwellen setzen.

### Bedienung

Zugehörige Befehle: `antinuke`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Anti-Nuke

### Häufige Fehler

- Der Bot stoppt einen Angriff nicht.
- Ein vertrautes Teammitglied wurde bestraft.
- Anti-Nuke reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot stoppt einen Angriff nicht.** Die Bot-Rolle muss über den Rollen der angreifenden Person stehen. Nötig sind außerdem „Mitglieder bannen“ und „Audit-Log einsehen“. Gegen den Serverinhaber kann kein Bot vorgehen.
- **Ein vertrautes Teammitglied wurde bestraft.** Nimm die Person für die betroffene Aktion aus oder erhöhe die Schwelle des Bereichs.
- **Anti-Nuke reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Eigene Schwellen: 0 bis 100 Aktionen in 1 bis 3600 Sekunden. Bei 0 greift der Schutz sofort.
- Eigene Schwellen brauchen kein Premium.
- Kein Schutz ist vollständig.

### Beispiele

- „2 Aktionen in 30 Sekunden“ bei gelöschten Kanälen: Die dritte Löschung löst den Schutz aus.

## Anti-Nuke: Anti-Nuke

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Anti-Nuke reagiert, wenn jemand in kurzer Zeit Schaden anrichtet: Banns, Kicks, gelöschte Kanäle oder Rollen, fremde Bots, Webhooks und mehr.

- Vertraute Personen und Bots nimmst du je Bereich aus.
- Unter **Erweitert** legst du eigene Schwellen fest, zum Beispiel „2 Aktionen in 30 Sekunden“. Die nächste Aktion löst den Schutz aus.
- Erlaubt sind 0 bis 100 Aktionen in 1 bis 3600 Sekunden. Bei 0 greift der Schutz sofort.
- Eigene Schwellen brauchen kein Premium.

> [!IMPORTANT]
> Die Rolle des Bots muss über allen Rollen stehen, vor denen er schützen soll.
