<p align="center"><img src="../assets/banner/moderation.svg" alt="Schutz &amp; Moderation" width="100%"></p>

# Schutz & Moderation

CloudTIX schützt deinen Server vor Übernahmen, Spam und unerwünschten Bots und informiert Betroffene verständlich.

## Anti-Nuke

Anti-Nuke reagiert, wenn jemand in kurzer Zeit Schaden anrichtet: Banns, Kicks, gelöschte Kanäle oder Rollen, fremde Bots, Webhooks und mehr.

- Vertraute Personen und Bots nimmst du je Bereich aus.
- Unter **Erweitert** legst du eigene Schwellen fest, zum Beispiel „2 Aktionen in 30 Sekunden“. Die nächste Aktion löst den Schutz aus.
- Erlaubt sind 0 bis 100 Aktionen in 1 bis 3600 Sekunden. Bei 0 greift der Schutz sofort.
- Eigene Schwellen brauchen kein Premium.

> [!IMPORTANT]
> Die Rolle des Bots muss über allen Rollen stehen, vor denen er schützen soll.

## Automod

Filter gegen Spam, Großschreibung, Links, Einladungen, Massen-Erwähnungen und Emoji-Fluten. Jeder Filter hat eigene Einstellungen und Ausnahmen.

## Honeypot

Der Honeypot ist ein Kanal, in den kein Mensch schreiben soll. Wer es doch tut, ist meist ein übernommenes Konto.

1. **Dashboard → Honeypot** einschalten.
2. Der Bot legt den Kanal `d0nt-s3nt-h3r3` an oder verwendet deinen.
3. Wer dort schreibt, wird gebannt, seine Nachrichten werden entfernt und der Bann wird gleich wieder aufgehoben.

Betroffene erhalten vorher eine Erklärung und, wenn möglich, einen Rückkehr-Link.

## Bot-Ban

Globale Admins können einen schädlichen Bot unter **Admin → Bot & Automationen → Bot Ban** überall sperren. CloudTIX bannt ihn auf allen gemeinsamen Servern und entfernt seine erreichbaren Nachrichten.

## Nachrichten an Betroffene

Bei Bann, Kick, Timeout, Verwarnung und deren Aufhebung verschickt der Bot eine Karte mit Server, Grund, Moderator und Dauer. Die Sprache wählt jede Person selbst.

Sind Direktnachrichten geschlossen, wird die Aktion trotzdem ausgeführt.

Jede Nachricht hat ein animiertes Banner in der Sprache des Mitglieds. Rot steht für Bann und Honeypot, Orange für Kick und Verwarnung, Blau für Stummschaltung und Grün für alles, was aufgehoben oder gelöscht wurde. Die Banner liegen auf der Website. Ist sie nicht erreichbar, schickt der Bot sein lokales Ersatzbild mit. Neu erzeugen: `node tools/build_moderation_banners.cjs`.

## Protokolle

Unter **Sicherheit → Logs** legst du je Bereich einen Kanal fest: Nachrichten, Beitritt und Austritt, Moderation, Sprachkanäle, Kanäle, Rollen, Emojis, Reaktionen und Server. Erfasst werden auch Aktionen, die jemand direkt in Discord ausführt.

## Notfall, Jail und mehr

- **Notfall** sperrt den Server in einem Schritt und nimmt die Sperre später zurück.
- **Jail** isoliert ein Mitglied, statt es zu entfernen, siehe unten.
- **Nachtmodus** schließt Kanäle zu festen Zeiten.
- **Einsprüche** nimmt Beschwerden gegen Strafen entgegen.

## Jail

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

## Benötigte Rechte

Mitglieder bannen, kicken und im Timeout, Nachrichten verwalten, Kanäle und Rollen verwalten sowie das Audit-Log ansehen.
