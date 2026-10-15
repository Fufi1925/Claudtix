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

## Tatsächlich durchgeführte Prüfungen

- Python-Kompilierung aller geänderten Python-Dateien.
- `git diff --check`.
- Abgleich der umschlossenen Methodensignaturen mit dem vorhandenen discord.py 2.7.1.
- Vollständige Erzeugung aller GIFs mit ffmpeg und visuelle Sichtung eines extrahierten
  Honeypot-Bannerframes; Format-/Frame-Metadaten mit ffprobe gelesen.

Es wurden keine Testsuiten, simulierten Discord-Aktionen oder Live-Banns/Kicks
ausgeführt. Tatsächliche DM-Zustellung, Einladungsrechte und Darstellung im
Discord-Client sind noch nicht live bestätigt.
