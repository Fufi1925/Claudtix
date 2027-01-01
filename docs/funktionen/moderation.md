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

## Bot-Ban

Globale Admins können einen schädlichen Bot unter **Admin → Bot & Automationen → Bot Ban** überall sperren. CloudTIX bannt ihn auf allen gemeinsamen Servern und entfernt seine erreichbaren Nachrichten.

## Nachrichten an Betroffene

Bei Bann, Kick, Timeout, Verwarnung und deren Aufhebung verschickt der Bot eine Karte mit Server, Grund, Moderator und Dauer. Die Sprache wählt jede Person selbst.

Sind Direktnachrichten geschlossen, wird die Aktion trotzdem ausgeführt.

Jede Nachricht hat ein animiertes Banner in der Sprache des Mitglieds. Rot steht für Bann und Honeypot, Orange für Kick und Verwarnung, Blau für Stummschaltung und Grün für alles, was aufgehoben oder gelöscht wurde. Die Banner liegen auf der Website. Ist sie nicht erreichbar, schickt der Bot sein lokales Ersatzbild mit. Neu erzeugen: `node tools/build_moderation_banners.cjs`.

## Protokolle

Unter **Sicherheit → Logs** legst du je Bereich einen Kanal fest: Nachrichten, Beitritt und Austritt, Moderation, Sprachkanäle, Kanäle, Rollen, Emojis, Reaktionen und Server. Erfasst werden auch Aktionen, die jemand direkt in Discord ausführt.

## Jail und mehr

- **Jail** isoliert ein Mitglied, statt es zu entfernen, siehe unten.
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
