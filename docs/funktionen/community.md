<p align="center"><img src="../assets/banner/community.svg" alt="Community" width="100%"></p>

# Community

Funktionen, die deinen Server lebendig machen.

## Server-Statistiken

Gesperrte Sprachkanäle zeigen Zahlen deines Servers als Namen, zum Beispiel `👤 Nutzer: 428`.

1. **Dashboard → Server-Statistiken** öffnen und Zahlen wählen.
2. Ort wählen: neue Kategorie, vorhandene Kategorie oder ohne.
3. **Statistiken anlegen**. Die Kanäle stehen sofort in Discord.

Weitere Zahlen kommen mit einem Tipp dazu. Der Schalter in der Zeile entfernt den Kanal wieder.

### Eigene Statistiken

Zähle Mitglieder mit einer Rolle, alle im Sprachkanal, Neue der letzten 24 Stunden, Emojis oder Sticker.

| | Kostenlos | Premium |
|---|---|---|
| Eigene Statistiken | 3 | 13 |
| Mitglieder, Bots, Boosts | ja | ja |
| Online, Rollen, Kanäle | nein | ja |
| Eigener Name für fertige Statistiken | nein | ja |

- **Filter:** mehrere Rollen, ausgenommene Rollen, nur Menschen, nur Bots oder beide.
- **Platzhalter im Namen:** `{count}`, `{percent}`, `{total}` und `{server}`. Ohne Platzhalter steht die Zahl am Ende.
- **Vorhandener Kanal:** Statt eines neuen kannst du einen leeren Sprachkanal nutzen. Niemand kann ihm dann beitreten. Löschst du die Statistik, bekommt er Namen und Rechte zurück.
- **Premium endet:** Nichts wird gelöscht. Die ersten drei in deiner Reihenfolge laufen weiter, die übrigen zeigen einen Strich, bis wieder ein Platz frei ist.

### Erweiterte Einstellungen

| Einstellung | Wirkung |
|---|---|
| **Kategorie** | Alle Statistikkanäle ziehen beim Speichern einmal um. Je Kategorie erlaubt Discord 50 Kanäle. |
| **Aktualisieren** | So schnell wie möglich oder in festen Abständen. Discord erlaubt je Kanal zwei neue Namen in zehn Minuten. |
| **Zahlenformat** | `12345`, `12.345` oder `12,3 Tsd.` |
| **Wenn jemand einen Kanal löscht** | Neu anlegen oder die Statistik ausschalten |
| **Kanäle selbst reparieren** | Stellt Zugriff und Beitrittssperre nach geänderten Rechten wieder her |
| **Reihenfolge in Discord übernehmen** | Beim Sortieren im Dashboard ziehen die Kanäle mit |

### Wenn etwas nicht stimmt

- **Strich statt Zahl:** Die Statistik pausiert. Der Grund steht in der Zeile.
- **Alte Zahl:** Die Zeile nennt, wann die neue folgt.
- **Kanal gesperrt:** Der Bot braucht **Kanäle verwalten** und **Verbinden**, für die Beitrittssperre auch **Mitglieder verschieben**. Danach **Jetzt prüfen** drücken.
- Kanalnamen zeigen nur normale Emojis, keine Custom-Emojis.

Regeln und Grenzen stehen nur in `bot/utils/server_stats_service.py`. Dashboard, KI-Verbindung und Hintergrunddienst verwenden dieselben Funktionen.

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

## Auto-Rollen

Neue Mitglieder und neue Bots bekommen ihre Rollen von selbst.

1. **Dashboard → Auto-Rollen** öffnen und wählen, wer eine Rolle bekommt.
2. Bis zu drei Rollen für Mitglieder und drei für Bots aussuchen. Rollen, die der Bot nicht vergeben kann, fehlen in der Auswahl.
3. **Auto-Rollen starten.** Beide Gruppen lassen sich einzeln ausschalten.

| Erweiterte Einstellung | Wirkung |
|---|---|
| Rollen vergeben | Sofort oder nach bis zu 24 Stunden. Ein Neustart des Bots ändert daran nichts |
| Auf die Regel-Zustimmung warten | Rollen erst, wenn das Mitglied die Serverregeln in Discord angenommen hat |
| Mindestalter des Kontos | Jüngere Konten bekommen keine Rolle. Gilt nicht für Bots |
| Ausgeschlossene Nutzer | Bekommen auch beim erneuten Beitritt nichts |
| Protokoll | Meldet vergebene Rollen und Fehler mit Grund. Viele Beitritte werden zu einer Meldung |
| Automatisch erneut versuchen | Bei Störungen von Discord bis zu dreimal |

- Listen mit mehr als drei Rollen aus der Zeit vor dem Umbau arbeiten weiter. Du kannst sie kürzen, aber nicht verlängern.
- Befehle mit Präfix: `autorole`, `autorole humans add`, `autorole bots add`, `autorole reset`.

## Reaktions-Rollen

Mitglieder geben sich ihre Rollen selbst, per Button, Auswahlmenü oder Reaktion.

1. **Dashboard → Reaktions-Rollen** öffnen und die Art wählen.
2. Rollen hinzufügen. Bei Reaktionen hat jede Rolle ein eigenes Emoji.
3. Kanal wählen, Text anpassen und rechts ausprobieren. **Panel senden.**

Reaktionen gehen auch auf einer Nachricht, die es schon gibt: **Vorhandene Nachricht** wählen und sie aus der Liste nehmen oder ihren Link einfügen.

| Erweiterte Einstellung | Wirkung |
|---|---|
| Mehrere Rollen | Aus: Eine neue Rolle ersetzt die bisherige |
| Höchstens | So viele Rollen aus dem Panel darf jemand haben |
| Rolle wieder abgeben | Aus: Die Rolle bleibt, auch ohne Reaktion oder nach einem zweiten Klick |
| Voraussetzung und Ausschluss | Wer das Panel benutzen darf |
| Aussehen | Farbe, Bilder, Fußzeile oder nur Text |

- Ein Menü im Kanal fügt Rollen hinzu. Danach siehst nur du deine Auswahl und kannst dort Rollen abwählen.
- Wurde die Nachricht gelöscht, steht das am Panel. **Neu senden** stellt sie wieder her.
- **Nachrichten prüfen** setzt fehlende Reaktionen wieder.
- Bis zu 25 Panels je Server, mit 25 Rollen je Panel und 20 bei Reaktionen.
- Frühere Reaktions-Rollen und Rollenmenüs wurden übernommen.
- Befehle mit Präfix: `createrr`, `dmrr`.

> [!IMPORTANT]
> Für beide Module braucht der Bot **Rollen verwalten**, und seine Rolle muss über den vergebenen Rollen stehen. Damit eine Einzelauswahl auch die alte Reaktion entfernt, braucht er **Nachrichten verwalten**.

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
