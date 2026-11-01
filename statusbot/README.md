# CloudTIX Status

Ein zweiter, sehr kleiner Bot. Er überwacht den Hauptbot und postet
Changelogs — auch dann, wenn der Hauptbot nicht mehr läuft.

## Zweiter Infynix-Server

Der einzelne GitHub-Starter und die Schritt-fuer-Schritt-Anleitung stehen unter
[hosting/infynix-status](../hosting/infynix-status/README.md). Er aktualisiert den
vollstaendigen Code aus kostenlos automatisch beim Start und speichert alle
Messungen lokal im Serververzeichnis, richtet HTTPS ohne Root ein und benoetigt
fuer die Aufzeichnung keinen Discord-Token oder externen Datenbankdienst.
Die folgenden Railway-Anweisungen bleiben als alternative Hostingvariante erhalten.

## Warum ein eigener Railway-Service

Das ist der Kern und kein Detail: **Ein Wächter im selben Container
kann nicht melden, dass der Container tot ist.**

Wenn Railway den Container neu startet, ein Deploy scheitert oder
`restartPolicyMaxRetries = 5` aufgebraucht ist, sterben *alle* Prozesse
darin — auch der Wächter, genau in dem Moment, in dem er melden soll.
Zwei Container sterben getrennt. Nur deshalb ist das ein eigener
Service und kein Cog im Hauptbot.

Gleiches Repo, gleiches Railway-Projekt, eigener Container.

## Einrichten

### 1. Service in Railway anlegen

1. Im Projekt → **New** → **GitHub Repo** → dasselbe Repo wählen
2. Beim neuen Service: **Settings** → **Build**
3. **Dockerfile Path** auf `statusbot/Dockerfile` setzen
4. Speichern

### 2. Variablen setzen

Beim **Status-Service** (nicht beim Hauptbot):

| Variable | Wert | Pflicht |
|---|---|---|
| `STATUS_BOT_TOKEN` | Token der zweiten Discord-Application | ja |
| `MAIN_BOT_URL` | Öffentliche URL des **Hauptbots**, `https://cloudtix.up.railway.app` | ja |
| `STATUS_CHANNEL_ID` | Kanal für die Live-Statusnachricht | ja |
| `HOME_GUILD_ID` | `1530378233579704370` (Standard) | nein |
| `DASHBOARD_API_KEY` | **derselbe** wie beim Hauptbot | für Statistiken, Lookup und Senden |
| `STATUS_POLL_SECONDS` | Standard `30` | nein |
| `STATUS_FAILURES_BEFORE_DOWN` | Standard `3` | nein |

> `MAIN_BOT_URL` muss die URL des **anderen** Service sein. Zeigt sie auf
> den Status-Bot selbst, prüft er sich selbst — und meldet nie eine
> Störung.

### 3. Bot einladen

Die zweite Application braucht auf dem Support-Server nur:
**Nachrichten senden**, **Links einbetten**, **Nachrichtenverlauf lesen**.

Mehr nicht — er liest nichts und verwaltet nichts.

## Was er tut

**Live-Statusnachricht.** Eine Components-V2-Nachricht im Status-Kanal,
die sich selbst aktualisiert. Sie wird *bearbeitet*, nicht neu gepostet,
damit der Kanal nicht zuläuft. Nach einem Neustart sucht er die alte
Nachricht und übernimmt sie.

**Drei Zustände:**

- 🟢 **Alle Systeme laufen** — erreichbar, mit Discord verbunden, Dashboard oben
- 🟡 **Startet gerade** — antwortet mit 503, wie während eines Updates
- 🔴 **Störung** — nach 3 Fehlversuchen in Folge (also ca. 1,5 Minuten)

Ein einzelner Fehlversuch ist keine Störung. Sonst gäbe es bei jedem
Update des Hauptbots einen Fehlalarm.

**Störung und Entwarnung.** Separate englische Components-V2-Karten mit
CloudTIX-Banner, eigenen Anwendungs-Emojis und Button zur Statusseite.
Sie zeigen den UTC-Zeitpunkt, bei Ausfällen die Anzahl fehlgeschlagener
Prüfungen und bei Rückkehr die Dauer seit Erkennung des Ausfalls.
Bot-Bereitschaft, Dashboard-Zustand und der HTTP-Status der letzten
Gesundheitsprüfung werden getrennt dargestellt. Eine noch laufende
Startphase wird ausdrücklich als solche angezeigt. Ursachen und
Reparaturzeiten werden nicht erfunden. Während Wartungen bleiben diese
Meldungen stumm. `STATUS_ALERT_ROLE_ID` gilt weiterhin; es wird nur die
konfigurierte Rolle beziehungsweise `everyone` erwähnt. Beim Neustart
werden nur Live-Panels übernommen und bereinigt; Vorfallmeldungen und
Changelogs bleiben erhalten.

**Changelogs senden.** Über den Endpunkt `POST /send`, mit demselben
`DASHBOARD_API_KEY`. Nur in den Support-Server — der Endpunkt hat keine
Rechteprüfung pro Server hinter sich und darf deshalb nicht zum
Universalwerkzeug werden.

## Befehle

Beide bewirken dasselbe: **jetzt prüfen und das Panel im Status-Kanal
neu aufbauen** — egal, in welchem Kanal du sie eintippst.

### `/status` — funktioniert immer

Braucht keine Freischaltung. Erscheint kurz nach dem Start im
Support-Server. Die Rückmeldung siehst nur du.

### `!status` — muss freigeschaltet werden

Zwei Schritte:

1. **Discord Developer Portal** → deine zweite App → **Bot** →
   **Message Content Intent** einschalten
2. Variable setzen: `STATUS_PREFIX="!"`

Ohne Schritt 1 **verweigert Discord den Login komplett** — nicht nur den
Befehl. Deshalb bleibt `!status` aus, solange `STATUS_PREFIX` leer ist:
Ein Bot, der wegen eines nicht gesetzten Schalters gar nicht startet,
wäre schlimmer als einer ohne Textbefehl.

Anderen Präfix willst du? `STATUS_PREFIX=">"` und der Befehl heißt
`>status`.

### Was dabei passiert

Das Panel wird **neu gepostet**, nicht bearbeitet. Wer nach dem Status
fragt, will ihn unten im Kanal sehen und nicht dreitausend Nachrichten
weiter oben. Das alte Panel wird gelöscht, damit keine Leichen liegen
bleiben.

Befehle von anderen Servern oder von Bots werden ignoriert.

## Sprache und neue Befehlsnamen

Alle vom Status-Bot erzeugten Benutzertexte sind fest Englisch: Live- und
Partner-Panels, Lookup, Fehlermeldungen, Verlauf samt Diagrammlegenden,
Wartungsmeldungen, Ausfall-/Entwarnungsmeldungen, Knöpfe und Präsenztext.
Befehle: `/status`, `/history hours:24` und
`/maintenance enabled:true reason:Database-migration` beziehungsweise
`/maintenance enabled:false`. Die bisherigen deutschen Befehlsnamen werden beim
nächsten Command-Sync ersetzt. Zeitangaben stehen als feste UTC-Zeit oder englische
Dauer im Nachrichtentext, damit Discord sie nicht clientabhängig übersetzt.
Servernamen, selbst eingegebene Wartungsgründe und zugelieferte Nachrichtentexte
werden als Nutzereingaben unverändert übernommen.

Ist der Main-Bot auf dem gesuchten Server nicht vorhanden, wird eine private
Components-V2-Karte angezeigt: „What a shame — CloudTIX isn't in this server yet.“
und eine Einladung als `>`-Zitat mit eigenen Custom-Emojis. **Invite CloudTIX**
öffnet die Discord-Einladung für die tatsächliche Main-Bot-Anwendung mit der
angefragten Server-ID vorausgewählt. Der API-Fehlercode `bot_not_in_guild`
unterscheidet diesen Fall von einem API-Ausfall oder fehlender Berechtigung.
Nur bei diesem bestätigten Fall wird die Einladung angeboten. Der Main-Bot muss
vor der Abfrage bereit sein; ein noch nicht gefüllter Server-Cache wird nicht als
fehlende Mitgliedschaft behandelt. Auch ungültige IDs und andere Lookup-Fehler
erscheinen als englische Components-V2-Karten.

## Neues Statuspanel

Eine CloudTIX-Karte mit dem vorhandenen animierten weißen Wolkenbanner,
Trennlinien und vier Bereichen:

1. **Server & Community:** Server, Mitglieder (Summe der Server-Mitgliedschaften),
   Shards und aufgezeichnete Befehlsaktionen.
2. **Performance:** echter Discord-Ping, CPU-Threads des Systems, RAM des
   Hauptbot-Prozesses und dessen Laufzeit.
3. **Dashboard:** angemeldete Konten, protokollierte Panel-Aktionen und
   Erreichbarkeit des Dashboards.
4. **Zeit & Verfügbarkeit:** letzte Prüfung als feste UTC-Zeitangabe, aktueller
   Zustand, Zustandsbeginn und die vorhandene Erreichbarkeitshistorie.

Der Template-Bot und seine simulierten Zahlen wurden vollständig entfernt.
Die Live-Nachricht wird weiterhin regelmäßig bearbeitet. `/status` baut sie wie
bisher neu unten im Status-Kanal auf. Verlauf, Wartung und Ausfallmeldungen bleiben
verfügbar, ebenso die Statuspanels auf freigeschalteten Partner-Servern.

### Knöpfe

- **Server Lookup:** öffnet ein Fenster für eine Discord-Server-ID. Die Antwort
  sieht ausschließlich die anfragende Person. Der Hauptbot prüft, ob diese Person
  auf dem abgefragten Server „Server verwalten“ besitzt oder globaler Betreiber
  ist. Sichtbar sind Servername/ID, Mitglieder-, Kanal- und Rollenzahl sowie die
  Anzahl gespeicherter Datensätze je Datenbanktabelle. Es werden keine Nachrichten,
  persönlichen Inhalte oder Zugangsdaten ausgegeben. Die Gesamtzahl enthält auch
  Tabellen, die über die ersten zwölf dargestellten Tabellen hinausgehen; gesperrte
  oder nicht lesbare Datenbanken werden als unvollständige Zählung kenntlich gemacht.
- **Status page:** öffnet `WEBSITE_URL/status`.

Der Lookup-Knopf wird persistent registriert, damit bereits veröffentlichte
Nachrichten nach einem Neustart weiter bedienbar sind.

### Messwerte und Verbindung

Der Status-Service liest `/api/v1/admin/status-report` mit dem vorhandenen
`DASHBOARD_API_KEY`. Dieser muss in beiden Services identisch gesetzt sein.
Fehlt der Schlüssel oder ist der Hauptbot nicht erreichbar, stehen fehlende Werte
auf **Nicht verfügbar**. Es werden keine Ersatzwerte oder veralteten Zahlen als
aktuell ausgegeben. Die unabhängige `/health`-Überwachung funktioniert weiter.
Ein eigener Endpunkt `/api/v1/admin/status-lookup/<guild-id>` prüft zusätzlich die
Berechtigung des anfragenden Discord-Nutzers. Beide Endpunkte sind durch den
bestehenden API-Schlüssel geschützt. Der Lookup liest bestehende Datenbanken nur
im Read-only-Modus, erstellt keine Dateien und hat ein begrenztes Zeitbudget.

## Emojis des Main-Bots

Das Docker-Image enthält dieselben Emoji-Dateien und Manifeste wie der Main-Bot.
Alle **aktiven** Symbole werden in die eigene Discord-Anwendung des Status-Bots
hochgeladen (aktuell 80). Stillgelegte Sammlungen werden wie beim Main-Bot ausgelassen.
Die Übernahme startet im Hintergrund beim Anmelden und blockiert weder Webserver
noch Statusüberwachung. Bereits vorhandene Emojis werden wiederverwendet; bei
Rate-Limits oder Verbindungsfehlern wird fortgesetzt. Es wird nichts gelöscht.

Der Status-Bot verwendet ausschließlich die IDs, die Discord für seine eigene
Anwendung bestätigt. Die alten fest eingetragenen fremden IDs werden nicht mehr
verwendet. Animierte Emojis behalten ihre Animation; Knöpfe erhalten echte
`PartialEmoji`-Objekte. Während fehlender Uploads stehen funktionierende
Unicode-Symbole bereit. Die Icons in Nachricht, Lookup und Knöpfen nutzen die
neutrale CloudTIX-Sammlung. IDs müssen nicht mehr von Hand eingetragen werden.

Optional unterbindet `CLOUDTIX_EMOJI_SYNC=false` neue Uploads; bereits vorhandene
eigene Symbole bleiben nutzbar. Standardmäßig ist die Übernahme aktiv.

## Wenn nichts passiert

- **Kein Token** → Der Service beendet sich ruhig statt in einer
  Neustart-Schleife zu landen. Steht so im Log.
- **`MAIN_BOT_URL` fehlt** → steht im Log, die Statusnachricht bleibt
  auf „Wird geprüft".
- **Kanal nicht sichtbar** → steht im Log. Meist ist der Bot nicht auf
  dem Server oder darf den Kanal nicht sehen.

## Tagesverlauf der öffentlichen Statusseite

Die Website `/status` zeigt Server, Website, API und Discord-Bot getrennt.
`/status.json` liefert dafür `components` mit aktuellem Zustand und Prüfzeit.
`/history.json?hours=720` beziehungsweise `hours=2160` enthält zusätzlich
UTC-Tageswerte je Komponente; bestehende `slots` bleiben kompatibel.

Der Statusdienst schreibt in dieselbe Datei unter `STATUS_DATA_DIR` eine neue
Tabelle `component_samples`. Bestehende Daten und Discord-Panels bleiben erhalten.
Er speichert Zustandswechsel sofort und unveränderte Zustände höchstens alle
`STATUS_SAMPLE_SECONDS` (Standard 300 Sekunden). Alte Beobachtungen verfallen
nach zwei solchen Intervallen; eine Überwachungslücke wird nicht als Uptime
gezählt. Tageswerte gewichten Zeit statt Anzahl der Stichproben. Prozentwerte
beziehen sich auf beobachtete Zeit; die Website zeigt zusätzlich Messabdeckung.
Die Aufbewahrung richtet sich nach `STATUS_HISTORY_KEEP_DAYS` (Standard 90).

`WEBSITE_URL` muss auf die öffentliche Website zeigen, aktuell
`https://cloudtix.vercel.app`. Der Web-Dienst wird über `/api/health` separat
geprüft. `MAIN_BOT_URL` zeigt auf den Bot-Server, `DASHBOARD_API_KEY` ermöglicht
die authentifizierte API-Prüfung. Es kommen keine neuen Secrets hinzu.

Zum Aktivieren des Verlaufs den unabhängigen Statusdienst mit diesem Stand
aktualisieren, dauerhaften Speicher an `STATUS_DATA_DIR` anbinden und in Vercel
`STATUS_BOT_URL` auf seine HTTPS-Adresse setzen. Ohne diesen Dienst bleibt die
aktuelle Direktprüfung verfügbar; unbekannte Tage bleiben grau und erhalten
keine erfundenen Verfügbarkeitsprozente. Frühere allgemeine Bot-Messwerte werden
nicht rückwirkend zu Website-, API- oder Discord-Einzelmessungen umgedeutet.
