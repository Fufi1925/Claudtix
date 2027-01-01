<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Jail

## Jail

### Beschreibung

Beschränke den Serverzugriff einzelner Mitglieder vorübergehend.

### Funktionsweise

Wer ins Jail kommt, verliert alle Rollen und sieht nur noch den Jail-Kanal. CloudTIX sichert die Rollen vorher und gibt sie bei der Freilassung, nach Ablauf der Zeit oder nach dem Entfernen der Jail-Rolle in Discord zurück.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Kanal ansehen
- Nachrichten senden
- Links einbetten

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Mehr → Jail öffnen.
2. „Automatisch einrichten“ wählen oder Jail-Rolle und Jail-Kanal selbst auswählen.
3. Optional Mod-Rolle und Protokoll-Kanal wählen und speichern.
4. „Mitglied ins Jail“ wählen, Dauer und Grund angeben.

### Bedienung

Zugehörige Befehle: `jail`, `jailhistory`, `unjail`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Jail

### Häufige Fehler

- Eingesperrte sehen noch andere Kanäle.
- Die Rolle wird nicht vergeben oder entfernt.
- Jail reagiert überhaupt nicht.

### Problemlösungen

- **Eingesperrte sehen noch andere Kanäle.** Die Jail-Rolle muss in jedem Kanal gesperrt sein. „Kanäle sperren“ erledigt das. Neue Kanäle sperrt der Bot selbst. Unter „Bereitschaft“ stehen Kanäle, die noch sichtbar sind.
- **Die Rolle wird nicht vergeben oder entfernt.** Öffne in Discord Servereinstellungen → Rollen und ziehe die Bot-Rolle über die Rolle, die der Bot vergeben soll. Prüfe außerdem, ob der Bot „Rollen verwalten“ hat. Rollen, die zu einer Integration gehören, kann niemand vergeben.
- **Jail reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

Im Quellstand ist keine besondere Grenze dokumentiert.

### Beispiele

- >jail @Mitglied 2h Grund
- >unjail @Mitglied
- >jailhistory @Mitglied

## Jail: Jail

### Anleitung

Wer im Jail ist, hat nur noch die Jail-Rolle und sieht nur noch den Jail-Kanal. CloudTIX sichert alle Rollen und gibt sie bei der Freilassung zurück.

1. **Dashboard → Jail** öffnen und **Automatisch einrichten** wählen. CloudTIX legt Rolle und Kanal an und sperrt alle anderen Kanäle.
2. Unter **Bereitschaft** prüfen, ob alles grün ist.
3. **Mitglied ins Jail** wählen, Dauer und Grund angeben.

| Befehl | Wirkung |
|---|---|
| `jail @Mitglied 2h Spam` | Zwei Stunden Jail. Möglich sind `m`, `h`, `d`, `w` und Kombinationen wie `1d12h`. Ohne Dauer gilt Jail bis zur Freilassung. |
| `unjail @Mitglied` | Lässt frei und gibt alle Rollen zurück |
| `jailhistory @Mitglied` | Zeigt frühere Einträge |

Erlaubt ist das mit „Rollen verwalten“ oder der gewählten Mod-Rolle.

**Freilassung:** Sie passiert nach Ablauf der Zeit, mit **Freilassen** im Dashboard oder unter der Discord-Nachricht, mit `unjail` oder wenn jemand die Jail-Rolle in Discord entfernt. Lehnt Discord die Rückgabe ab, bleiben die gesicherten Rollen gespeichert und CloudTIX versucht es erneut.

**Gut zu wissen**

- Ein zweites `jail` ändert nur Dauer und Grund.
- Wer den Server verlässt und zurückkommt, ist wieder im Jail.
- Rollen, die jemand währenddessen vergibt, kommen erst bei der Freilassung an.
- Rollen von Integrationen wie Server Booster kann kein Bot entfernen. CloudTIX sperrt dem Mitglied dann die Kanäle, die diese Rolle öffnet.
- Kanäle, in die ein Mitglied persönlich eingeladen ist, zum Beispiel sein Ticket, bleiben offen.
- Wird jemand im Jail gebannt, vergibt CloudTIX die gesicherten Rollen nicht mehr.
- Beendete Einträge löscht CloudTIX nach 180 Tagen.

> [!IMPORTANT]
> Die Bot-Rolle muss über der Jail-Rolle und über allen Rollen der Mitglieder stehen.
