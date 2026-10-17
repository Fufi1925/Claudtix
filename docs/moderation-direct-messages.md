# Moderations-DMs mit animierten CloudTIX-Karten

## Verhalten

Nach dem Deployment sendet der Hauptbot persönliche Components-v2-Karten für:

- Bann und Kick: Versandversuch **vor** dem Entfernen; danach wird dieselbe
  Karte auf das bestätigte Ergebnis oder einen fehlgeschlagenen Versuch geändert.
- Timeout/Mute und manuelles Unmute: DM nach erfolgreichem Discord-Aufruf.
- Unban: DM nach erfolgreicher Entbannung, nach Möglichkeit mit Rückkehr-Link.
- Verwarnung: Grund, Moderator und tatsächlicher Verwarnungsstand bei gespeicherten
  Discord-/Dashboard-Verwarnungen. AutoMod-Verwarnungen haben keinen erfundenen Zähler.
- Einzelne gelöschte Dashboard-Verwarnung und Zurücksetzen aller Verwarnungen:
  eigene Karten mit verbleibendem Stand.
- Honeypot: eigene Schutzkarte vor dem Softban; nach dem tatsächlichen Entbannen
  wird dieselbe Karte mit einer Rückkehrbestätigung aktualisiert. Misslingt das
  Entbannen, steht dort ausdrücklich, dass der Bann noch aktiv ist.

Alle Karten enthalten Servername und Server-ID, Aktionsüberschrift, Grund,
Moderator beziehungsweise CloudTIX als Ausführer und Datum. Timeouts zeigen die
verbleibende Dauer sowie absoluten und relativen Endzeitpunkt. Banns ohne
automatische Ablaufplanung werden als „Until unbanned“ beziehungsweise „Bis zur
Entbannung“ bezeichnet. Eine tatsächliche Nachrichtenbereinigung wird mit ihrem
Zeitfenster aufgeführt. Es werden keine zukünftigen Entbannungen versprochen.

Die Sprache kommt aus `db/dm_preferences.db`, standardmäßig Englisch. Über die
bestehende DM-Sprachauswahl oder eine DM mit `Language` lässt sie sich auf Deutsch
umstellen. Bottexte, Buttons und Banner folgen derselben Auswahl. Freie Gründe
von Moderatoren und Servernamen bleiben erhalten; bekannte automatische Gründe
von AutoMod und Anti-Nuke sind zweisprachig. Erwähnungen sind deaktiviert und
dynamische Werte werden gegen Markdown-/Mention-Einschleusungen geschützt.

## Gemeinsame Anbindung

`utils/moderation_notices.py` wird in `setup_hook` nach dem DM- und Emoji-System
installiert. Es umschließt ausschließlich die Methoden **dieser HTTPClient-Instanz**
für `ban`, `kick`, `unban` und Timeout-Änderungen in `edit_member`. Dadurch werden
auch die vorhandenen Owner-, AutoMod- und Anti-Nuke-Aufrufwege erreicht, ohne
globale Discord-Klassen oder fremde Anwendungen zu verändern. Andere Änderungen
in `edit_member` werden direkt weitergereicht.

`notice_context` übergibt den ursprünglichen Grund und echten Moderator aus den
normalen Befehlen und dem Admin-Dashboard. Alte zusätzliche Text-DMs wurden dort
entfernt. Warnungen verwenden die gemeinsame Kartenfunktion ausdrücklich.
Dashboard-Moderationsaktionen und Warnungs-DMs werden auf der Bot-Event-Loop
ausgeführt, da die API ihre eigene Loop hat.

Die Benachrichtigungen verändern weder Berechtigungsprüfungen noch Strafen.
Geschlossene DMs, fehlende Benutzerauflösung, Banner- oder Discord-Fehler verhindern
die Moderationsaktion nicht. Versand ist auf sechs Sekunden, Benutzerauflösung
und Einladungsauflösung auf jeweils drei und Kartenkorrekturen auf vier Sekunden
begrenzt. Die erste Sprachauswahl wird unabhängig nachgereicht, damit ihr Versand
den Bann/Kick nicht aufhält. Rückmeldungen über abgelehnte Aktionen sind ebenfalls
ein bestmöglicher Versandversuch: eine fehlgeschlagene DM-Korrektur wird protokolliert.

Bot-Accounts werden nicht per DM benachrichtigt. Manuelle Aktionen anderer Bots
oder menschlicher Moderatoren in der Discord-Oberfläche werden von diesem System
nicht abgefangen. Ein natürlich abgelaufener Timeout erzeugt keinen neuen
Discord-Aufruf und daher keine zusätzliche Ablauf-DM.

## Honeypot und Rückkehr-Link

Die Karte erklärt den Honeypot, die Nachrichtenbereinigung und das Absichern
eines möglicherweise übernommenen Accounts. Für die Rückkehr wird bevorzugt die
Vanity-URL oder eine bestehende geeignete öffentliche Einladung verwendet.
Andernfalls erstellt der Bot bei vorhandenen Einladungsrechten eine wiederverwendbare
Einladung mit sieben Tagen Laufzeit in einem für `@everyone` sichtbaren Kanal.
Private Teamkanäle werden nicht als Einladungsziel verwendet. Fehlen die Rechte
oder geeignete Kanäle, verweist die Karte an das Serverteam. Ein Link umgeht
keinen Bann. Zwischen Bann und sofortigem Entbannen wird keine DM-Korrektur
abgewartet; erst danach folgt die Ergebnisaktualisierung.

## Neun eigene Banner in zwei Sprachen

`bot/assets/moderation/` enthält 18 unterschiedliche unendlich wiederholte GIFs:
jeweils Deutsch und Englisch für jede der neun Aktionen. Alle verwenden den
vorhandenen animierten Wolkenhintergrund, ein CloudTIX-Logo, einen Vordergrundkasten,
lokalisierte Schrift und passende Aktionssymbole. Die Symbole stammen aus dem
mit ImageGen erstellten und mitgelieferten `action-artwork.png`. Eine einzelne
gelöschte Verwarnung hat ein eigenes Banner gegenüber dem vollständigen Zurücksetzen.

Die GIFs werden als lokale Discord-Anhänge versendet, ohne Website/CDN-Abhängigkeit.
Der vorhandene Docker-Build kopiert die Assets bereits mit dem Bot. Neue Secrets,
Application-Emojis oder Laufzeit-Bildgenerierung sind dafür nicht nötig: sämtliche
Nachrichten verwenden die bereits synchronisierten Custom-Emojis des Hauptbots.

Neu aufbauen: `python tools/build_moderation_banners.py` mit installiertem ffmpeg
und DejaVu Sans Bold. Pro Datei: 1000 × 320 Pixel, 65 Frames, etwa 5,41 Sekunden.
Keine vorhandenen historischen DMs werden nachträglich umgebaut.

## Alle Karten per DM ansehen

Die Discord-ID `1303627964734246944` kann dem Hauptbot privat `all-dms` schreiben.
Groß-/Kleinschreibung und Leerzeichen am Rand sind dabei unerheblich. Der Bot
sendet einen Hinweis und danach die neun neuen Moderationskarten einschließlich
animierter Banner in der gespeicherten DM-Sprache. Jede Karte ist deutlich als
Vorschau markiert. Beispieldaten zeigen unter anderem einen zehnminütigen Timeout,
Verwarnungsstände und den Honeypot-Abschluss. Für Rückkehr-Buttons wird nur der
bereits konfigurierte öffentliche Support-Link verwendet.

Der Aufruf bannt oder kickt niemanden, ändert keine Verwarnungen und erstellt
keine Servereinladung. Er liest keine privaten Daten eines Beispielservers.
Zwischen den Karten liegt eine Sekunde Pause; parallele Aufrufe sind gesperrt
und neue Durchläufe frühestens nach 30 Sekunden möglich. Andere IDs bekommen
keinen Zugriff. In Serverkanälen ist dieser DM-Aufruf nicht aktiv. Die zentrale
DM-Verarbeitung reserviert den Befehl auch gegenüber weiteren Chat-Listenern,
damit keine zusätzliche KI-Antwort oder andere DM-Automatik ausgelöst wird.

## Prüfungen der ursprünglichen DM-Erweiterung

- Python-Kompilierung aller geänderten Python-Dateien.
- `git diff --check`.
- Abgleich der umschlossenen Methodensignaturen mit dem vorhandenen discord.py 2.7.1.
- Vollständige Erzeugung aller GIFs mit ffmpeg und visuelle Sichtung eines extrahierten
  Honeypot-Bannerframes; Format-/Frame-Metadaten mit ffprobe gelesen.

Es wurden keine Testsuiten, simulierten Discord-Aktionen oder Live-Banns/Kicks
ausgeführt. Tatsächliche DM-Zustellung, Einladungsrechte und Darstellung im
Discord-Client sind noch nicht live bestätigt.

## Moderationsaktionen im Server-Logging

Im Dashboard unter **Logging → Moderation** die Kategorie einschalten, einen
Logkanal auswählen und speichern. Derselbe Bereich, die bisherigen
Ignore-Einstellungen und die automatische Löschfrist werden weiterverwendet.
Es gibt keine zusätzliche Moderations-Logkanaleinstellung.

Erfasst werden:

- Kick, Bann und Entbannung, einschließlich bestätigter Bot-Aktionen gegen
  nicht gecachte Nutzer und andere Bots;
- Timeout setzen/ändern und Timeout entfernen (Mute/Unmute);
- serverseitiges Voice-Mute/Unmute und Deafen/Undeafen, auch ohne Kanalwechsel;
  das eigene Mikrofon-/Kopfhörer-Stummschalten eines Nutzers zählt nicht als
  Moderationsaktion;
- Verwarnungen, einzelne Warnungsentfernungen und das tatsächliche Löschen
  aller Verwarnungen über die vorhandenen Botbefehle beziehungsweise das
  Dashboard;
- die bisherigen Nickname- und Rollenlogs bleiben bestehen, Rollenzuweisungen
  gehören weiterhin in die Kategorie Rollen.

Die Einträge verwenden bestehende Components-v2-Karten und Custom Emojis.
Nutzer/ID, Moderator/ID, Grund und Zeitpunkt werden angezeigt; bei einem Timeout
zusätzlich seine Laufzeit und das Ende, bei Voice-Aktionen der Kanal, soweit
bekannt, und bei Verwarnungen der verbleibende Stand. Textwerte werden escaped,
Erwähnungen beim Logversand sind gesperrt. Die Kopie bleibt wie das bisherige
Serverlogging auf Englisch; Dashboard-Beschreibungen sind Deutsch/Englisch.

### Quellen und Zuordnung

Eigene Bann-/Kick-/Unban-/Member-Edit-Aufrufe erzeugen ihr Logereignis unmittelbar
nach erfolgreicher Discord-HTTP-Bestätigung. Sie warten nicht auf eine DM,
und fehlgeschlagene Aufrufe erzeugen keinen Erfolgslog. Auch Pfade ohne DM,
Honeypot-Softbans, Automoderation und Dashboard-Aufrufe benutzen diese gemeinsame
Grenze. Ein Softban besteht im Log aus tatsächlichem Bann und tatsächlicher
Entbannung; seine bisherige einzelne DM bleibt unverändert. Vorschau-DMs führen
keine Moderationsmaßnahme aus und erzeugen deshalb keine Moderationslogs.

Zusätzlich werden Discord-Audit-Ereignisse und Member-/Voice-Änderungen
berücksichtigt. Rohe Austrittsereignisse können auch Kicks ohne Mitgliedercache
zuordnen. Für Aktionen außerhalb von CloudTIX benötigt der Bot **Audit-Log
einsehen**, damit er Moderator, Grund und insbesondere einen manuellen Kick
sicher erkennt. Ohne dieses Recht wird ein normaler Austritt nicht als Kick
erfunden. Beobachtbare Banns, Entbannungen, Timeout- und Voice-Änderungen können
ohne bekannte Auditdaten mit unbekanntem Moderator/Grund protokolliert werden.
Ein automatischer Timeout-Ablauf wird nur erfasst, wenn Discord eine entsprechende
Statusänderung meldet; es wird dafür kein zusätzlicher Ablauf-Timer gestartet.

Audit-Abfragen prüfen Aktion, Ziel und Alter (höchstens 20 Sekunden für die
gezielte Moderationszuordnung), bei Timeouts/Voice zusätzlich die geänderten
Werte. Es gibt begrenzte Wiederholungen für verspätete Audit-Einträge und ein
Vier-Sekunden-Gesamtbudget je gezielter Abfrage. Die gemeinsame Kick-/Bann-
Zuordnung eines Austritts nutzt höchstens zwei Abfragen und drei Sekunden; rohe
und gecachte Ereignisse teilen sich dabei denselben laufenden Auftrag. Der generische bisherige Auditcache
verwendet ebenfalls keine mehr als 30 Sekunden alten Einträge als aktuelle
Zuordnung. Gelöschte oder nicht verfügbare Moderatorenkonten verursachen keine
abgebrochenen Logeinträge.

### Doppelte Ereignisse und Archiv

Audit-IDs werden für zehn Minuten im Arbeitsspeicher dedupliziert. Verschiedene
Quellen derselben Nutzeraktion werden nach Aktion und Zustandswert in einem
Zehn-Sekunden-Fenster paarweise abgeglichen. Gleichartige neue Maßnahmen derselben
Quelle werden dadurch nicht pauschal verworfen. Ein menschlicher Audit-Akteur
wird nicht mit einer nahe gelegenen Bot-HTTP-Aktion zusammengelegt. Bei eigenen
Audit-Einträgen erhält der lokale Befehlsmoderator einen kurzen Vorsprung vor
Discords ausführendem Botkonto. Caches sind begrenzt; diese Zuordnung ist kein
persistentes Exactly-once-Protokoll über Prozessneustarts oder beliebig lange
Discord-Verzögerungen. Bestätigte Kicks/Banns werden im Moderationskanal erfasst
und nicht zusätzlich als allgemeiner Austritt gepostet, soweit die Zuordnung
möglich ist. Bekannte Rollen-Snapshots erhalten Ignore-Rollen auch nach dem
Entfernen des Mitglieds; bei vollständig unbekannten externen Nutzern kann der
Bot frühere Rollen nicht rekonstruieren.

Die bisherigen JSON-Logdateien bleiben die Historie. Komponenten-Detailfelder
und Fußzeile werden jetzt mit exportiert; zuvor speicherte der Adapter nur Titel
und Beschreibung. Schreiben derselben Server-/Kategoriedatei ist serialisiert,
sodass gleichzeitige Ereignisse nicht dieselbe temporäre Datei überschreiben.
Der Log-Konfigurationscache wird vor seiner ersten Nutzung vollständig geladen.
Konfigurations- und Cache-Aufträge werden beim Entladen des Cogs beendet.
Fehlende Senderechte oder Dateisystemfehler werden protokolliert; es gibt keinen
neuen Outbox-/Wiederholungsdienst für fehlgeschlagene Logzustellungen. Bestehende
historische JSON-Dateien werden nicht nachträglich verändert.

### Prüfungen der Log-Erweiterung

Python-Syntax/Lint, JSON und Dashboard-TypeScript wurden erfolgreich statisch
geprüft; die Dashboard-Übersetzung wurde neu generiert. Es wurden keine automatisierten Tests oder echten Discord-Moderationen
ausgeführt. Zustellung in einen Live-Logkanal, Audit-Berechtigungen und
mehrfach eintreffende echte Gateway-/HTTP-Ereignisse sind nicht live bestätigt.
