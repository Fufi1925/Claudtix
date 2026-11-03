# Team-Statistik und reine Statistik-Sprachkanäle

`/team-stats team-rolle:@Team kanal:#statistik` erstellt ein öffentliches
Components-V2-Panel im ausgewählten Textkanal. Teamrolle und Kanal sind Pflicht;
@everyone kann nicht als Teamrolle verwendet werden. Zum Einrichten ist
„Server verwalten“ nötig; konfigurierte Bot-Owner dürfen ebenfalls einrichten.
Server-Premium ist für diesen Befehl nicht erforderlich. Das Server-Stats-Modul
muss aktiv sein. Alle Mitglieder mit Zugriff auf den Zielkanal können es sehen.

Die Zahlen gelten für menschliche Mitglieder mit der ausgewählten Rolle:
Online umfasst Online und Nicht stören; Offline umfasst Offline/Unsichtbar;
AFK entspricht Discord Abwesend/Idle. Alle drei Gruppen ergeben zusammen die
Teamgröße. Bei fehlendem Presence-Intent oder unvollständiger Mitgliederliste
werden keine scheinbar vollständigen Offline-Zahlen ausgegeben. Die Uhrzeit
folgt Europe/Berlin; Texte folgen der Serversprache.

Das Panel verwendet die vorhandenen Custom-Emojis, native Trennlinien und das
gemeinsame CloudTIX-Werbebanner, das den neuen Premium-Schalter berücksichtigt.
Nach etwa einer Stunde wird dieselbe Nachricht bearbeitet. Kanal, Rolle,
Nachrichten-ID und letzter Aktualisierungszeitpunkt werden in der bestehenden
Server-Stats-Datenbank gespeichert und überstehen normale Neustarts.
Gelöschte Panels werden niemals automatisch neu gesendet. Fehlende Rechte
lösen einen späteren Wiederholungsversuch aus; eine erneute bewusste Ausführung
des Befehls kann ein gelöschtes Panel neu erstellen. Für dieselbe Rolle im
selben Kanal aktualisiert der Befehl das vorhandene Panel. Höchstens 20 Panels
pro Server sind möglich.

Statistik-Sprachkanäle bleiben reine Anzeigen. CloudTIX korrigiert die
Verbinden-Freigaben von @everyone, Rollen und einzelnen Mitgliedern ausschließlich
auf den gespeicherten Zählerkanälen. Kategorien, Sichtbarkeit, Kanalpositionen
und normale Sprachkanäle bleiben erhalten. Der Bot behält seinen eigenen
Verbinden-Zugriff, weil Discord diesen zum Umbenennen benötigt; er soll dort
keine Sprachverbindung halten. Da Administratoren Discord-Kanalrechte umgehen,
werden tatsächliche Beitritte automatisch getrennt, auch bei Administratoren
und Bots. Dafür benötigt CloudTIX „Mitglieder verschieben“; bei fehlender
Berechtigung zeigt das Dashboard einen Hinweis. Bereits verbundene Mitglieder
werden beim regulären Abgleich ebenfalls getrennt.
