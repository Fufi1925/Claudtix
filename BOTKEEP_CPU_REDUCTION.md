# CloudTIX: weniger Leerlaufarbeit und verwertbare Logs

Der Nutzer bestätigt als Abbruchgrund bei Botkeep **CPU Limit**. Der konkrete
Grenzwert und dessen Messfenster sind nicht bekannt. Diese Änderung senkt
unnötige Arbeit; sie hebt keine Anbietergrenzen auf.

## Verhalten

- Logereignisse prüfen Kategorie, Ignorierlisten, Zielkanal und Senderechte vor
  Darstellung und Audit-Abfrage. Moderationsaktionen bleiben erhalten. Ein
  funktionierender separater Beitritts-/Austrittskanal behält die Klassifikation
  von Kicks auch bei defektem Moderationskanal.
- Fehlender Kanal, fehlende Senderechte und wiederholte Discord-HTTP-Fehler
  werden bei unverändertem Fehler einmal pro laufender Instanz gemeldet. Ein
  anderer Fehler oder eine Wiederholung nach erfolgreicher Reparatur wird neu
  gemeldet. Die Diagnose nennt Server/Kanal und Fehlercode; weitere Versuche
  laufen weiter. Die Erfassung ist auf 2048 Probleme je Diagnosebereich begrenzt;
  verdrängte Einträge dürfen später erneut gemeldet werden. Kein globaler
  Fehlerfilter verschluckt unbekannte Bugs.
- Abwesenheitswartung unterdrückt wiederholte identische Diagnosen und prüft
  weiterhin im bisherigen Takt. Ohne überfällige Reservierung/alte Panelaliasse
  gibt es keine UPDATE-/DELETE-Leertransaktion. Bei Arbeit werden die Bedingungen
  innerhalb der Schreibtransaktion erneut geprüft.
- Der Support-Warteraum ermittelt in einer frischen gemeinsamen Abfrage, welche
  Server Fälle oder eigene Supportkanäle haben. Für leere Server entfallen drei
  Einzelabfragen alle zehn Sekunden. Geschlossene Fälle, Banneraktualisierungen,
  verwaiste Kanäle, wartende Mitglieder und unmittelbare Discord-Aktionen bleiben
  berücksichtigt. Eine Einstellungsänderung verwirft den Wartungssnapshot.
- Discord-Logarchive bleiben atomar geschriebene, exportierbare JSON-Listen mit
  allen Einträgen im bisherigen Aufbewahrungslimit; kompakte Serialisierung
  spart Einrückungsarbeit und Speicherplatz.
- Nur öffentliche Zahlen/Markendaten der Discord-Linkvorschau werden auf Vercel
  für 60 Sekunden geteilt, getrennt nach Backend-URL. Sitzungen, Berechtigungen,
  Serverkonfigurationen und private API-Abfragen bleiben frisch. Animationen
  und Features bleiben erhalten.

## Betrieb

Der Bot verwendet weiterhin den vorhandenen Launcher. In Botkeep den Git-Branch
`kostenlos` aktualisieren und anschließend die vorhandene Instanz einmal neu
starten. Kein zweiter Botprozess und kein wiederholter Installationslauf:

```sh
bash hosting/wispbyte/start.sh --start
```

`--check`, `--check-storage` und `--install` sind Prüf-/Einrichtungsschritte und
ersetzen keinen dauerhaften Botstart. Den zugewiesenen Port **40811** und die
vorhandenen Secrets, Speicherpfade und Datenbanken beibehalten. Für diese Änderung
braucht es keine neuen Pakete, Secrets oder Datenmigrationen. Keine künstliche
CPU-Quote per Prozesspause oder künstliches Hochhalten eines beendeten Prüfmodus.

Vercel wird gezielt aus dem neuen Commit auf `kostenlos` veröffentlicht.
Der öffentliche Aufruf `/health` des bestehenden Botkeep-Backends war während
der Arbeit HTTP 200, bereit/responsiv mit 127 Servern. Das bestätigt nicht,
dass Botkeep bereits den neuen Commit nutzt. Für die Botkeep-Paneleinstellungen
besteht in dieser Sitzung kein Steuerzugriff; Pull/Neustart dort sind separat
vom Git-Push und vom Vercel-Deploy zu bestätigen.

## Prüfungen und Messgrenzen

Die maschinenlesbaren Ergebnisse stehen in
`analysis/free_hosting/cpu-logging-fix.json`.

Im gleichen lokalen Szenario mit jeweils 45 Sekunden Aufwärmzeit und 45 Sekunden
Leerlaufmessung sank die Container-CPU von **9,29 % auf 2,83 % eines Kerns**.
Beide Läufe beantworteten 120/120 API-Anfragen erfolgreich und beendeten sich
mit Exit 0 ohne OOM. Der Speicherverbrauch blieb ungefähr gleich (246 MiB).
Die API-p95-Latenz war in diesem Vergleich nicht besser (3,60 s / 4,11 s).
Das sind Einzelmessungen, keine Botkeep-Grenzwerte. Im separaten Ereignistest
sanken 1000 Audit-Aufrufe/Warnungen auf 0 Audit-Aufrufe und 1 Warnung; die gemessene
Listener-CPU betrug 0,0825 s / 0,00111 s. Der Next-Test bestätigte 2 öffentliche
Seiten mit 1 Backendabfrage und rund 32 ms für die zweite lokale Seite.

122 Node-Tests sowie zehn ausgewählte Python-Testprogramme bestanden. Die
Loggingtests wurden nach den letzten Änderungen erneut geprüft. Der vollständige
lokale Next-Produktionsbuild und der HTTPS-BFF-Test bestanden ebenfalls.

Geprüft werden echte Logging-Listener mit simuliertem Discord: Warnflut,
Filterung vor Audit-/Renderarbeit, funktionierende Zustellung samt Archiv,
Moderationsereignisse, sofortige Wiederaufnahme nach Reparatur und begrenzter
Diagnosespeicher. Abwesenheiten prüfen unter anderem verwaiste Reservierungen,
Aliasbereinigung und einen Leerlauf ohne Schreibtransaktion. Supporttests
prüfen auch neue Wartende, Einstellungsänderungen, geschlossene Fälle und
verwaiste eigene Kanäle.

Der reproduzierbare Vergleich `hosting/tests/logging_probe.py` verwendet die
echten Listener vor/nach der Änderung mit 1000 Rollenereignissen und gelöschtem
Logziel. Audit-Netzwerk und Warnungsausgabe sind simuliert; daraus folgt keine
pauschale Prozentersparnis für den gesamten Bot.

Die Stackprüfung startet alle 172 Funktionen mit lokalem TLS-PostgreSQL,
130 synthetischen Servern und 6500 gecachten Mitgliedern. Discordanmeldung und
externe Dienste sind simuliert. Container-CPU schließt Startprogramm, Bot, API
und Diagnoseaufrufe ein, nicht den separaten PostgreSQL-Container. Das ist weder
eine Messung des Botkeep-Abrechnungsfensters noch eine Garantie für 130 aktive
Discordserver. Vorher/Nachher erhalten gleiche Aufwärmzeit und CPU-Zuteilung.

Der echte Next-Produktionsbuild mit lokalem HTTPS-Testbackend prüft den geteilten
Vorschaucache sowie getrennte signierte Sitzungen, 401/403, private ETags,
Ausfall/Wiederaufnahme, kanonischen OAuth-Callback und unveränderte GIF-Dateien.
Es erfolgte dabei keine echte Discord-OAuth-Anmeldung.

Einige erste lokale Last-/Buildversuche scheiterten an vollem Speicher der
Arbeitsumgebung bzw. einer noch nicht in die Testkopie aufgenommenen neuen
Quelldatei. Nach Bereinigung regenerierbarer Build-Caches wurden die Prüfungen
erneut ausgeführt; fehlgeschlagene Versuche gelten nicht als bestandene Tests.
