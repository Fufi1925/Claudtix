<p align="center"><img src="../assets/banner/community.svg" alt="Community" width="100%"></p>

# Community

Funktionen, die deinen Server lebendig machen.

## Server-Statistiken

Sprachkanäle zeigen Mitglieder, Online-Zahlen und mehr als Namen.

- **Kategorie:** Wähle unter **Server Stats** eine vorhandene Discord-Kategorie und speichere. Neue Zähler entstehen dort, vorhandene ziehen einmalig um. Je Kategorie erlaubt Discord 50 Kanäle.
- Neue Zähler in einer privaten Kategorie sehen nur Mitglieder, die auch die Kategorie sehen. Umgezogene Kanäle behalten ihre Sichtbarkeit.
- **Eigener Text und Emoji** sowie **eigene Rollen-Zähler** (bis zu 20) benötigen Premium.
- Kanalnamen können nur normale Emojis zeigen, keine Discord-Custom-Emojis.
- Discord erlaubt nur wenige Umbenennungen. Neue Zahlen erscheinen deshalb manchmal verzögert.
- Du kannst die Kanäle frei verschieben. Der Bot ändert nur den Namen.

Der Bot braucht **Kanäle verwalten** und **Verbinden**.

## Partnerschaften

Verbinde deinen Server mit einem anderen:

1. Beide Server schalten **Partnerschaften** ein und hinterlegen einen Einladungslink.
2. Eine Seite stellt unter **Anfragen** die Anfrage.
3. Die andere Seite nimmt an, die erste bestätigt noch einmal.

Jede Seite kann eine Partnerschaft jederzeit beenden. Verwalten darf sie nur, wer in Discord **Server verwalten** besitzt.

## Minispiele

`/chess` · `/rps` · `/tic-tac-toe` · `/wordle` · `/memory-game` · `/battleship` · `/connectfour`

Weitere Spiele wie 2048, Zahlenpuzzle und Lights Out startest du mit Präfix.

## Level, Gewinnspiele und mehr

| Funktion | Kurz erklärt |
|---|---|
| **Level** | Erfahrungspunkte, Ranglisten und Belohnungsrollen |
| **Gewinnspiele** | Teilnahme per Knopf, Bedingungen, mehrere Gewinner |
| **Einladungen** | Rangliste, wer wie viele Mitglieder eingeladen hat |
| **Join to Create** | Eigene Sprachkanäle beim Betreten eines Startkanals |
| **Bewerbungen** | Formulare mit Prüfung im Dashboard |

## Booster

CloudTIX bedankt sich bei jedem, der deinen Server boostet.

1. **Dashboard → Booster** öffnen und einen Kanal wählen.
2. Text anpassen. Die Vorschau rechts zeigt sofort, wie die Nachricht in Discord aussieht.
3. Auf Wunsch **Belohnungs-Rollen** wählen. Auch Mitglieder, die schon boosten, bekommen sie.
4. **Testnachricht senden**, dann speichern.

- Jeder Boost wird einmal gemeldet. Mehrere Boosts derselben Person erkennt CloudTIX an der Systemnachricht von Discord. Dafür muss in den Servereinstellungen die Nachricht bei Boosts eingeschaltet sein.
- Endet ein Boost, nimmt CloudTIX die Belohnungs-Rollen zurück. Unter **Erweiterte Einstellungen** schaltest du das aus.
- Der Verlauf beginnt mit der Aktualisierung des Bots und reicht 180 Tage zurück.

> [!IMPORTANT]
> Für Rollen braucht der Bot **Rollen verwalten**, und seine Rolle muss über den Belohnungs-Rollen stehen.

## Einladungs-Log

CloudTIX vergleicht bei jedem Beitritt die Einladungen und meldet, wer eingeladen hat.

1. **Dashboard → Einladungs-Log** öffnen, unter **Nachricht** einen Kanal wählen und speichern.
2. Unter **Übersicht** stehen Beitritte, erkannte Einladungen und die Rangliste.

| Anzeige | Bedeutung |
|---|---|
| Einladung erkannt | Genau eine Einladung wurde benutzt |
| Server-URL | Beitritt über die persönliche Adresse des Servers |
| Nicht zugeordnet | Mehrere Einladungen gleichzeitig oder Beitritt kurz nach einem Neustart. CloudTIX rät nicht. |

- **Netto** zählt Mitglieder ohne Ausgetretene, Wiederholungen und markierte Konten.
- Wer vor der Aktualisierung des Bots beigetreten ist, wird beim Verlassen nicht abgezogen.
- **Erweiterte Einstellungen:** Austritte melden, Bots ausblenden, Mindestalter für Konten.

> [!IMPORTANT]
> Der Bot braucht **Server verwalten**, sonst zeigt Discord ihm keine Einladungen.

## Vanity-Rollen

Mitglieder mit deinem Einladungslink im Discord-Status bekommen automatisch eine Rolle.

1. **Dashboard → Vanity-Rollen** öffnen und den Link eintragen, zum Beispiel `.gg/dein-server`.
2. Eine Rolle wählen. Rechts siehst du sofort, welcher Status zählt.
3. **Regel anlegen.** Wer den Text schon trägt, bekommt die Rolle gleich.

| Situation | Was CloudTIX tut |
|---|---|
| Mitglied ist offline oder unsichtbar | Nichts. Discord zeigt dann keinen Status, die Rolle bleibt |
| Text fehlt | Rolle nach einer Minute entziehen. Die Wartezeit ist einstellbar |
| Dein Team nimmt die Rolle von Hand weg | Sie bleibt weg, bis der Text einmal fehlte. Auf Wunsch kommt sie zurück |
| Mitglied hatte die Rolle schon vorher | Sie wird nie entzogen |
| Neustart oder Verbindungsabbruch | Abgleich ohne Meldung, solange sich nichts geändert hat |

- **Auch ohne Link zählen:** Das Wort allein genügt. Regeln aus der Zeit vor dem Umbau arbeiten weiter so.
- **Erweiterte Einstellungen:** Wartezeit, Ausnahmen, eigene Protokollnachrichten mit Vorschau und Test. Viele Änderungen auf einmal werden zu einer Protokollzeile.
- Bis zu 20 Regeln je Server. Der Verlauf reicht 30 Tage zurück.
- Befehle mit Präfix: `vanity`, `vanity add`, `vanity remove`, `vanity sync`.

> [!IMPORTANT]
> Der Bot braucht **Rollen verwalten**, und seine Rolle muss über der vergebenen Rolle stehen.

## Benachrichtigungen

CloudTIX meldet neue Videos und Livestreams von YouTube, Twitch und TikTok.

1. **Dashboard → Benachrichtigungen** öffnen und eine Plattform wählen.
2. Link oder Namen des Kanals eintragen und einen Discord-Kanal wählen.
3. **Hinzufügen.** Was schon online ist, wird nicht gemeldet.

| Plattform | Ereignisse | Voraussetzung |
|---|---|---|
| YouTube | Videos, Shorts | Keine |
| YouTube | Livestreams, Ankündigungen, Premieren | Zugang zur YouTube-Schnittstelle |
| Twitch | Stream beginnt und endet, Titel und Kategorie, Videos, Clips | Twitch-Anwendung |
| TikTok | Videos | TikTok-Anwendung und Zustimmung des Creators |
| TikTok | Livestreams | Nicht möglich, TikTok bietet keine offizielle Schnittstelle |

Die Zugänge richtet der Betreiber ein, siehe [Soziale Plattformen](../betrieb/soziale-plattformen.md). Fehlt einer, steht das im Dashboard beim Ereignis.

- **TikTok:** Erstelle einen Link und schicke ihn dem Creator. Er gilt einmal und 24 Stunden.
- **Erweitert:** Texte je Ereignis, Farbe, Bilder, Buttons, Filter, Mindestabstand und eigene Kanäle. Die Vorschau zeigt jede Änderung.
- **Zuletzt gesendet** nennt auch, warum etwas nicht ankam. Fehlgeschlagene Meldungen lassen sich erneut senden.
- Ohne Zugang zur YouTube-Schnittstelle kann ein Livestream als Video erscheinen.
- Bis zu 10 Creator je Server. Der Verlauf reicht 30 Tage zurück.
- Befehle mit Präfix: `setnotif add`, `setnotif list`, `setnotif remove`.

## Banner der Nachrichten

Booster und Einladungs-Log bieten dieselbe Auswahl:

| Auswahl | Ergebnis |
|---|---|
| **CloudTIX-Banner** | Offizieller Banner, Standard bei neuer Einrichtung |
| **Eigener Banner** | Dein Bild: PNG, JPEG, GIF oder WebP bis 3 MB, mindestens 300 × 60 Pixel |
| **Kein Banner** | Nur deine Nachricht |

Nachrichten, die schon vorher eingerichtet waren, bleiben ohne Banner. **Auf Standard zurücksetzen** löscht dein Bild. Ist der Banner unter **Server-Premium** ausgeschaltet, erscheint der CloudTIX-Banner auch hier nicht.

## Coins

Wer sich im Dashboard anmeldet, kann alle 24 Stunden **10 Coins** einsammeln. Das geht direkt unter **Deine Server** mit **10 Coins abholen**. Daneben steht deine Tagesserie: Sie läuft weiter, solange zwischen zwei Abholungen höchstens 48 Stunden liegen.

| Einlösen für | Coins |
|---|---:|
| 1 Tag Premium | 110 |
| 3 Tage Premium | 260 |
| 7 Tage Premium | 520 |
| 30 Tage Premium | 2.000 |

Eingelöst wird für einen eigenen Server mit CloudTIX. In der Bestenliste erscheinst du nur, wenn du das einschaltest.
