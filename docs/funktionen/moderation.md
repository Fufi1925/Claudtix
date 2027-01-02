<p align="center"><img src="../assets/banner/moderation.svg" alt="Schutz &amp; Moderation" width="100%"></p>

# Schutz & Moderation

CloudTIX schützt deinen Server vor Übernahmen, Spam und unerwünschten Bots und informiert Betroffene verständlich.

## Anti-Nuke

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

Für Entwickler: Ereignisse kommen als Audit-Log-Einträge von Discord und laufen durch `bot/utils/antinuke_engine.py`. Regeln, Rechte und Prüfungen stehen in `antinuke_service.py`, gespeichert wird nur über `antinuke_store.py`.

## Automod

AutoMod prüft neue und bearbeitete Nachrichten. Treffen mehrere Regeln zu, entscheidet die strengste, und es folgt nur eine Maßnahme.

1. **Dashboard → AutoMod** öffnen und Regeln wählen. Die Empfehlung ist ausgewählt.
2. Maßnahme, ausgenommene Rollen und Protokollkanal festlegen.
3. Rechte prüfen und **AutoMod starten**.

| Regel | Findet |
|---|---|
| Spam | Zu viele Nachrichten in kurzer Zeit |
| Wiederholungen | Dieselbe Nachricht mehrmals, auch in verschiedenen Kanälen |
| Fremde Einladungen | Einladungen zu anderen Servern, der eigene ist erlaubt |
| Massen-Erwähnungen | Viele Personen oder Rollen in einer Nachricht |
| Links | Websites außer Discord, Spotify, GIFs und deiner Liste |
| Emoji-Flut, Großbuchstaben | Nachrichten voller Emojis oder Großbuchstaben |
| Eigene Wortregeln | Bis zu 10 Regeln mit je 50 Wörtern oder Sätzen |

- **Maßnahmen:** nur protokollieren, löschen, verwarnen, Timeout bis 28 Tage, kicken oder bannen.
- **Ausgenommen** sind der Serverbesitz und alle, die Nachrichten verwalten dürfen. Das Team kannst du einschließen. Kategorien und Threads zählen mit.
- **Protokoll:** Viele Verstöße hintereinander werden zu einer Meldung. Nachrichtentexte speichert CloudTIX nie.
- **Filter von Discord** blockiert anstößige Wörter, bevor sie jemand sieht. Der Bot braucht dafür „Server verwalten“.
- **Kein doppeltes Eingreifen:** @everyone übernimmt Anti-Nuke, wenn es diesen Bereich schützt. Den Köderkanal übernimmt der Honeypot.

Für Entwickler: Erkennung in `bot/utils/automod_engine.py`, Prüfungen in `automod_service.py`, Speicher in `automod_store.py`. Prüfung für beide Seiten: `CHECK_ONLY=protection node tools/check_user_dashboard.cjs`.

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
