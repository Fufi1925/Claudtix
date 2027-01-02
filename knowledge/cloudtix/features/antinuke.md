<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Anti-Nuke

## Anti-Nuke

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Lege fest, wann CloudTIX gefährliche Änderungen auf dem Server stoppt.

### Funktionsweise

Anti-Nuke erfährt von Discord, wer Kanäle, Rollen, Mitglieder, Webhooks oder den Server verändert. Tut eine Person mehr als erlaubt, wird sie gestoppt und die Änderungen werden rückgängig gemacht. Ausnahmen gelten je Person und Bereich.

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
- Mitglieder bannen
- Mitglieder kicken
- Mitglieder im Timeout
- Nachrichten verwalten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Anti-Nuke öffnen.
2. Stufe wählen, empfohlen ist Ausgewogen.
3. Maßnahme wählen: Bannen, Kicken, Teamrollen entziehen oder Nur melden.
4. Festlegen, wohin Meldungen gehen.
5. Rechte prüfen und „Schutz starten“ drücken.
6. Bei Bedarf unter „Was geschützt ist“ einzelne Grenzen ändern.

### Bedienung

Zugehörige Befehle: `antinuke`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Anti-Nuke

### Häufige Fehler

- Der Bot stoppt einen Angriff nicht.
- Ein vertrautes Teammitglied wurde gestoppt.
- Ich kann Anti-Nuke nicht ausschalten.
- Anti-Nuke reagiert überhaupt nicht.

### Problemlösungen

- **Der Bot stoppt einen Angriff nicht.** Die Bot-Rolle muss über den Rollen der angreifenden Person stehen. Nötig sind „Audit-Log anzeigen“ und das Recht für die Maßnahme. Gegen den Serverinhaber kann kein Bot vorgehen.
- **Ein vertrautes Teammitglied wurde gestoppt.** Nimm die Person für den betroffenen Bereich aus oder erhöhe die Grenze. Das kann nur der Serverinhaber oder eine Vertrauensperson.
- **Ich kann Anti-Nuke nicht ausschalten.** Abschwächen dürfen nur der Serverinhaber und Vertrauenspersonen. Sonst könnte ein gehacktes Teamkonto den Schutz zuerst abschalten.
- **Anti-Nuke reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Grenzen: 0 bis 100 Änderungen in 1 bis 3600 Sekunden.
- Nachrichten in gelöschten Kanälen und gekickte Mitglieder lassen sich nicht wiederherstellen.
- Kein Schutz ist vollständig.

### Beispiele

- „Bis 2 in 1 Minute“ bei gelöschten Kanälen: Die dritte Löschung löst den Schutz aus, alle drei Kanäle kommen zurück.

## Anti-Nuke: Anti-Nuke

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Anti-Nuke stoppt Personen und Bots, die deinen Server zerstören wollen, und stellt Kanäle und Rollen wieder her.

1. **Dashboard → Anti-Nuke** öffnen. Empfohlene Stufe und Maßnahme sind schon ausgewählt.
2. Festlegen, wohin Meldungen gehen.
3. Rechte prüfen und **Schutz starten**.

| Stufe | Wann Anti-Nuke eingreift |
|---|---|
| Streng | Ab der ersten Änderung |
| Ausgewogen | Nach wenigen Änderungen in kurzer Zeit, zum Beispiel beim dritten gelöschten Kanal in einer Minute |
| Locker | Bei doppelt so vielen Änderungen |

- **Bereiche:** Jeden der 14 Bereiche schaltest du einzeln und legst fest, wie viele Änderungen in welcher Zeit erlaubt sind. Themen, Farben und Slowmode zählen nie.
- **Verteilte Angriffe:** Wer in mehreren Bereichen knapp unter der Grenze bleibt, wird trotzdem gestoppt.
- **Maßnahme:** Bannen, Kicken, Teamrollen entziehen oder nur melden. Beim Erwähnen von @everyone ist es immer eine Stunde Timeout.
- **Wiederherstellen:** Kanäle, Rollen samt Mitgliedern, Rechte, Banns und Servername kommen zurück. Nachrichten in gelöschten Kanälen und gekickte Mitglieder nicht.
- **Meldungen:** Ein Angriff ist eine Nachricht. Ohne gewählten Kanal nimmt CloudTIX einen privaten Teamkanal oder legt einen an, nie einen öffentlichen.
- **Ausnahmen** gelten für einzelne Personen oder Bots und nur in den gewählten Bereichen.

Den Schutz verstärken darf jeder mit Zugriff auf das Dashboard. Abschwächen, Ausschalten und Ausnahmen anlegen dürfen nur der Serverbesitz und **Vertrauenspersonen**. Diese legt allein der Serverbesitz fest.

> [!IMPORTANT]
> Die Rolle des Bots muss über allen Rollen stehen, vor denen er schützen soll. Nötig sind „Audit-Log anzeigen“ und das Recht für die gewählte Maßnahme.

Server von früher behalten ihre Einstellungen. Ohne eigene Schwellen gilt dort **Streng**, wie bisher.

| Befehl | Wirkung |
|---|---|
| `antinuke`, `antinuke enable`, `antinuke disable` | Zustand zeigen, ein- und ausschalten |
| `whitelist @Person`, `unwhitelist @Person` | Ausnahme anlegen oder entfernen |
| `whitelisted`, `whitelistreset` | Ausnahmen zeigen oder alle entfernen |
| `extraowner set @Person`, `extraowner reset @Person` | Vertrauenspersonen verwalten |

Regeln, Rechte und Prüfungen stehen in `antinuke_service.py`, gespeichert wird nur über `antinuke_store.py`.

## Anti-Nuke: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `areas`: eigener Aufbau, im Dashboard bearbeiten
- `clean_channels`: Schalter an oder aus
- `confirm_weaker`: Schalter an oder aus
- `enabled`: Schalter an oder aus
- `exceptions`: eigener Aufbau, im Dashboard bearbeiten
- `level`: Auswahl aus strict, balanced, relaxed
- `offer_rebuild`: Schalter an oder aus
- `owner_dm`: Schalter an oder aus
- `report_channel`: eigener Aufbau, im Dashboard bearbeiten
- `report_everything`: Schalter an oder aus
- `reports`: Schalter an oder aus
- `response`: Auswahl aus ban, kick, strip, observe
- `restore`: Schalter an oder aus
- `trusted_people`: eigener Aufbau, im Dashboard bearbeiten
