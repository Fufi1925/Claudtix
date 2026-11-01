# Neue öffentliche Statusseite

## Nutzerziel und Darstellung

`/status` verwendet die Schwarz-Weiß-Gestaltung der neuen Homepage, große
Typografie und kompakte Karten. Vier Bereiche erscheinen getrennt: Bot-Server,
Website, API und Discord-Bot. Die Übersicht verbindet sie von links nach rechts;
auf dem Handy passt sie sich in zwei Zeilen an. Je Bereich gibt es einen
Tagesbalken pro UTC-Tag, Zeiträume von 7/30/90 Tagen, Verfügbarkeitsprozente,
Messabdeckung und auswählbare Tagesdetails. Hover, Antippen und Tastatur mit
Pfeilen/Home/End sowie zusätzliche Tagesschalter funktionieren.

Die Seite lädt aktuellen Status und Verlauf parallel, aktualisiert alle 30
Sekunden und pausiert neue Prüfungen im versteckten Browser-Tab. Überlappende
Anfragen werden zusammengeführt; überholte Antworten nach Zeitraumwechsel
werden abgebrochen. Status älter als 120 Sekunden wird unbekannt. Ein Fehler
bei der aktuellen Prüfung macht vorherige Daten nicht zu einer Entwarnung.

## Herkunft und Grenzen der Daten

Die Live-Seite lieferte vor der Änderung `source: direct`, der Verlauf war leer.
Deshalb werden keine historischen Prozente erzeugt. Aktuelle Direktprüfungen
trennen Website-Antwort, Bot-Server-Erreichbarkeit, API-Authentifizierung und
Discord-Bereitschaft. Eine erfolgreiche Website-Anfrage ist keine unabhängige
Außenüberwachung. Diese Herkunft ist auf der Seite gekennzeichnet.

Der unabhängige Statusdienst erhält getrennte Komponenten-Beobachtungen und
UTC-Tageswerte. `component_samples` wird zusätzlich in der vorhandenen
Statusdatenbank angelegt; bestehende Daten und die bisherigen `slots` bleiben
erhalten. Unveränderte Zustände höchstens alle 300 Sekunden, Zustandswechsel
sofort. Beobachtungen verfallen nach zwei Messintervallen; Überwachungslücken
zählen nicht als Uptime. Prozentwerte sind zeitgewichtet statt nach Anzahl der
Stichproben berechnet. Heute endet an der letzten Auswertung; Aufbewahrung
richtet sich nach STATUS_HISTORY_KEEP_DAYS. Alte Gesamtmessungen werden nicht
zu historischen Website-/API-/Discord-Einzelmessungen umgedeutet.

Der Dienst muss separat mit diesem Stand betrieben und seine HTTPS-Adresse als
STATUS_BOT_URL in Vercel verbunden werden, bevor ein unabhängiger Verlauf live
entstehen kann. Diese Adresse wurde beim Nutzer angefragt. Der Website-Deploy
verändert keine Produktionsschlüssel und behauptet keinen bereits laufenden
Statusdienst. Anleitung: statusbot/README.md, Abschnitt Tagesverlauf.

## Tatsächlich geprüfte Grenzen

- TypeScript ohne Fehler und React/Next-Core-Web-Vitals-Lint ohne Fehler.
- Lokaler Produktionsbuild erfolgreich; keine neuen npm- oder Python-Abhängigkeiten.
- Drei relevante Node-Testdateien erfolgreich: bisherige Status-Fallbacks,
  Health-Proxy und neue Komponenten-/Tagesauswertung. Keine Secret-Werte
  oder internen Transportfehler in öffentlichen Antworten.
- Vier neue Python-Tests erfolgreich: zeitgewichtete Ausfälle, echte Messlücke,
  UTC-Mitternacht, Wartung/unbekannt, begrenzte Heartbeats und keine künstliche
  Übernahme alter Verläufe. Bestehende Statusbot- und History-Suite: 0 Fehler.
  Dafür isolierte Python-Umgebung mit Statusbot-Abhängigkeiten und Kopien der
  tatsächlichen stdlib-Helfer; keine Hauptbot-Konfiguration oder Secrets geladen.
- Veraltete Python-UI-Textvergleiche wurden entfernt; die Verdrahtungsprüfungen
  bleiben erhalten. Fehlerzustände und Prozentberechnung werden durch echte
  Datenwerte in Node- und Browserprüfungen abgedeckt.
- Chromium bei 320x740, 390x844, 430x932, 768x1024 und 1440x1000;
  Deutsch und Englisch. Vier Bereiche, 7/30/90 Tage, Prozentwerte, Tagesdetails,
  Home/End/Pfeiltasten und Tagesschalter erfolgreich. Keine JavaScript-Fehler
  und kein horizontales Überlaufen.
- Browser → echter Next-Statusproxy → isolierter unabhängiger HTTP-Monitor →
  Browser geprüft. Bekannte Ausfälle, Einschränkungen und Messlücken getrennt;
  Ausfall/Wartung/veraltete Messungen, Monitor-Ausfall mit Direkt-Fallback und
  vollständig fehlgeschlagene Browserprüfung erfolgreich kontrolliert.
- git diff --check erfolgreich. Screenshots und Protokoll liegen lokal unter
  output/status-page. Tatsächliche Live-Veröffentlichung wird gesondert im
  dortigen Deployment-Protokoll dokumentiert.
