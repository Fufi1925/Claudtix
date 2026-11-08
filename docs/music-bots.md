# Zusätzliche Musikbots

Im Admin-Dashboard unter **Bot & Automationen → Musikbots** können Owner bis zu
**zehn zusätzliche Bot-Anwendungen** verwalten. Der Hauptbot zählt nicht zu
diesen zehn Plätzen. Die zusätzlichen Bots verwenden **`?`** als festen Präfix.
Der bisherige Hauptbot und seine übrigen Funktionen bleiben erhalten.

## Einrichten

1. Den Hauptbot auf diesen `main`-Stand aktualisieren. Beim bisherigen Infynix-
   Starter ist der Quellstand eingebettet: die mit dieser Version gebaute
   `start.py` nach `/home/container/start.py` hochladen/ersetzen und neu starten.
   `MAIN_FILE=start.py`, Python-Laufzeit, vorhandene Sicherheitsvariablen,
   `.security-start`, `.infynix-https` und Datenordner behalten. Keine neuen
   Schlüssel erzeugen und kein neues Projekt anlegen.
2. Im [Discord Developer Portal](https://discord.com/developers/applications)
   eine eigene Bot-Anwendung erstellen. Unter **Bot** den **Message Content
   Intent** einschalten und den Bot-Token kopieren. Zusätzliche Presence- oder
   Members-Intents fordert dieser Musikclient nicht an.
3. Im Admin-Tab den Token eintragen und **Hinzufügen** wählen. CloudTIX prüft
   die Bot-Identität über Discord und erstellt daraus den Einladungslink.
   Eine Application ID muss nicht separat eingegeben werden. Keine Tokens im
   Chat senden. Das Eingabefeld wird beim Absenden geleert.
4. **Bot einladen** anklicken und den gewünschten Discord-Server auswählen.
   Der Bot kann bereits vorher mit Discord verbunden sein und noch null Server
   anzeigen. Einladungs- und Kanalrechte bleiben erforderlich.
5. Einem Sprachkanal beitreten und beispielsweise eingeben:

   ```text
   ?play Firework
   ?play https://www.youtube.com/watch?v=…
   ?pause
   ?resume
   ?skip
   ?queue
   ?stop
   ?help
   ```

Die Bots verwenden den vorhandenen Lavalink-Server und dieselben Musikquellen
wie der Hauptbot. Auf dem Musikserver werden für diese Funktion keine neuen
Plugins und keine zweite `application.yml` benötigt. Spotify-Auflösung und
Quellenbeschränkungen entsprechen dem vorhandenen Musiksystem.

## Auswahl und Wiedergabe

- Befindet sich ein Musikbot bereits im Sprachkanal des Nutzers, übernimmt er.
  Andernfalls wird ein freier, verbundener und auf diesem Server eingeladener
  Zusatzbot ausgewählt. Ein belegter Bot wird nicht aus einem anderen Kanal
  verschoben. Bei fehlendem Sprachkanal oder ausgelastetem Pool antwortet nur
  ein Bot mit einem Hinweis.
- Die Auswahl wird vor dem ersten asynchronen Schritt reserviert. Auch wenn
  mehrere Gateway-Verbindungen denselben Befehl erhalten oder zwei Nutzer
  gleichzeitig starten, arbeitet genau der ausgewählte Bot an der Anfrage.
  Ein nachträglich bearbeitetes ?Musikkommando startet keine zweite Wiedergabe
  über den Hauptbot, auch wenn dessen Server-Präfix ebenfalls ? ist.
- Warteschlangen, Titelverläufe, Sprachverbindungen und Lavalink-Sitzungen sind
  je Bot getrennt. Pro Bot ist eine Sprachverbindung je Discord-Server möglich.
  Die bestehenden Zehn-Sekunden-Sperren für Song-Anfragen und manuelle
  Titelwechsel bleiben im jeweiligen Player wirksam.
- Die Bots laden nur Musik- und Hilfebefehle. Sie übernehmen keine Tickets,
  Moderationsmodule, Server-Panels, Dashboard-APIs oder Bot-Anmeldungen. Den im
  Server-Musikdashboard eingestellten Stammkanal/Autostart verwaltet weiterhin
  der Hauptbot; zusätzliche Bots starten über die Musikanfrage.
- Musikpanels können sich nach neuen Nachrichten aktualisieren. Nachrichten
  anderer Musikbots aus diesem Pool lösen keine gegenseitige Endlosschleife
  von Panel-Neuveröffentlichungen aus. Callback-IDs und erlaubte Anzeigen
  bleiben erhalten; fremde anwendungseigene Emoji-IDs bekommen für die
  Zusatzbots passende Unicode-Fallbacks. Der Hauptbot behält seine Emojis.
- Die globale Musikmodul-Einstellung, Blacklist-/Ignore-Prüfungen und tatsächliche
  Discord-Kanalrechte gelten weiterhin. Bot-Nachrichten werden nicht als neue
  Befehle verarbeitet. Hinweise und Panels verwenden die vorhandene Sprache.

Auch zusätzliche Musikbots verwenden die gemeinsame Sprach- und
Banner-Transportschicht. Der serverweite Premium-Schalter für Werbebanner
gilt sowohl für normale Nachrichten als auch für Interaktionsantworten.

## Betrieb und Schutz der Tokens

Die zehn Einträge sind ein **globales Admin-Limit**, kein Premium-Limit pro
Server. Jeder verbundene Bot kann auf den Servern genutzt werden, auf die er
rechtmäßig eingeladen wurde. Anstatt zehn vollständige CloudTIX-Instanzen zu
laden, laufen nur zusätzliche Discord-Musikclients im Hauptprozess. Jede
Identität besitzt eigene Lavalink-Knoten-IDs; die Wavelink-Pool-Einträge des
Hauptbots werden nicht überschrieben. Ein konfiguriertes Stream-Limit wird
über Clients im selben Prozess je physischer Lavalink-URL gemeinsam gezählt,
einschließlich reservierter Verbindungen. Das ersetzt keine hostübergreifende
Kapazitätskontrolle anderer Lavalink-Nutzer.

Tokens liegen verschlüsselt in der vorhandenen verwalteten Datenbank
`db/custom_bots.db`, Tabelle `music_bots`. Die vorhandene stabile
`CUSTOM_BOT_ENCRYPTION_KEY`-Identität wird wiederverwendet. Die API gibt weder
Tokens noch deren Chiffretexte zurück. Zugang erfordert den vorhandenen,
geprüften Dashboard-Owner-Zugriff; gewöhnliche Server- oder Teamrechte reichen
nicht. Der Frontend-Proxy bindet die Actor-ID an die Sitzung und begrenzt diese
Anfragen auf 2 KiB. Auch ungültige JSON-Eingaben spiegeln Tokens nicht zurück.

Normale Konfigurations-/Vorlagen-Exporte und -Importe übertragen diese
Zugangsdaten nicht. Die bereits geschützten vollständigen Datenbanksicherungen
können die verschlüsselte Tabelle für einen Neustart wiederherstellen.

Ein/Aus steuert die Verbindung. Entfernen beendet den Client und löscht den
aktiven gespeicherten Token. Zum Ersetzen eines zurückgesetzten Tokens zuerst
den alten Eintrag entfernen und anschließend mit dem neuen Token hinzufügen.
Der Eintrag erhält dabei eine neue Laufzeitgeneration. Die Bot-Anwendung im
Developer Portal wird dadurch nicht gelöscht.

Der Supervisor lädt gespeicherte Einträge nach einem Neustart. Eine lokale
Prozesssperre verhindert doppelte Supervisoren beim Übergang. Fehlgeschlagene
Starts werden frühestens nach fünf Minuten wiederholt; Discord-Wartezeiten
werden berücksichtigt. Eine solche Wartezeit bleibt auch beim Umschalten der
Einträge innerhalb derselben Laufzeit wirksam. Der Status unterscheidet unter
anderem ungültige Tokens, fehlenden Message Content Intent, Discord-Limits,
Verschlüsselungsprobleme und fehlende Verbindungen. Eine begrenzte Token-
Prüfung speichert noch keinen Token und nennt ausdrücklich den nötigen
manuellen Wiederholungsversuch.

## Prüfungen und Grenzen

`bot/tests/test_music_bots.py` prüft die echte verschlüsselte Speicherung,
konkurrierende Kapazitätsgrenzen, die Owner-Routen, Token-Validierung mit
synthetischen Discord-Antworten, die Auswahl paralleler Anfragen, getrennte
Musikclients und Lavalink-Knoten sowie den gezielten Shutdown.
`dashboard/tests/music-bots-access.test.cjs` führt den echten BFF-Handler mit
synthetischer Sitzung und künstlichem Backend aus. `tools/check_music_bots.cjs`
prüft die echte Oberfläche in Chromium mit ausschließlich synthetischen
API-Antworten, ohne Bilder oder HTML-Exporte.

Zusätzlich werden die bestehenden Tests für Musiksteuerung,
Wiedergabe-/Quellenfehler, Lavalink-Protokoll, Custom-Bot-Routing und Sicherungen
sowie der Infynix-Updater ausgeführt. Die konkreten Ergebnisse stehen im
Commit-Text. Es wurde kein echter zusätzlicher Bot-Token verwendet und keine
neue Discord-Sprachverbindung in Produktion gestartet. Der erste reale
Zusatzbot kann nach dem Serverupdate über den Admin-Tab eingerichtet werden.
