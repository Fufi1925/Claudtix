# Dashboard-Nutzer: Verzeichnis und Detailseiten

## Bedienung

Der Admin-Tab **Dashboard-Nutzer** hat ein neues schwarzes Design mit der
persönlichen Admin-Akzentfarbe (standardmäßig Weiß, optional Orange).
Der schwarze Hintergrund mit Punkten und die bestehende Admin-Navigation
bleiben erhalten. Vier kompakte Kennzahlen zeigen die erfassten Anmeldungen,
Teamkonten, Owner und Dashboard-Sperren. Es gibt keine neuen Diagramme.

Die Suche findet Namen, Discord-IDs, Rollen und bekannte Verwaltungsserver.
Ein kleines Filter-Pop-up bietet Kontostatus, Zeitraum der letzten Anmeldung
und die optionale Einbeziehung von Discord-Administratoren ohne Dashboard-
Anmeldung. Sortiert werden kann nach letzter/erster Anmeldung, Anmeldezähler,
Name und Teamrang. Es werden zwanzig Konten pro Seite dargestellt. Die
Filter werden als `du...`-Parameter in der lokalen URL gehalten und bleiben
beim Zurückkehren aus einem Nutzerprofil erhalten. Die Liste aktualisiert
sich minütlich und kann manuell neu geladen werden. Fehler werden angezeigt,
statt veraltete Konten weiter als aktuelle Ergebnisse auszugeben.

Ein Klick auf einen Namen oder **Mehr** öffnet die eigene, nicht indexierbare
Seite `/dashboard/admin/users/<Discord-ID>`. Eine gültige ID ohne bisherigen
Anmeldedatensatz kann auch über die Suche und den dann angebotenen
Direktlink geöffnet werden. Die bisherigen Maßnahmen für solche Konten
bleiben damit erreichbar. Es gibt keine ausklappbare Nutzerkarte mehr.

Die vorhandene globale KI-Freigabenverwaltung bleibt für Owner erreichbar,
steht aber nun hinter einem kompakten zusätzlichen Bereich und wird erst
beim Öffnen geladen.

## Nutzerprofil

- **Überblick:** Profilbild, Name, ID mit Kopierfunktion, Discord-Direktlink,
  Anmeldezähler, erste/letzte erfasste Anmeldung, letztes Anmeldeziel,
  gespeicherte Geräte-Einträge, Rollen, Rechte, Sperrgrund/-beginn/-ende,
  letzter Kontowiderruf und letzter globaler Sitzungswiderruf.
- **Zeitverlauf:** Alle noch gespeicherten Anmeldungen sowie die Zeitpunkte
  aktueller Rollenzuweisungen und des letzten bekannten Sperr-/Widerrufs-
  stands. Filter für Text, Ereignistyp und Zeitraum, zwanzig Ereignisse pro
  Seite, genaue Uhrzeit, optional ISO-UTC- und Unix-Zeitstempel. Die
  persönliche Konto-Zeitzone wird verwendet; als Standard gilt Europe/Berlin.
  Der CSV-Knopf exportiert die aktuell gefilterten gespeicherten Ereignisse.
  Textfelder werden für CSV maskiert, inklusive Schutz gegen Formeln.
- **Rollen & Rechte:** Aktuelle Dashboard-Rollen mit Rang, Schlüssel,
  Vergabezeit, vergebendem Konto, Serverbindung und Notiz sowie die wirksamen
  Berechtigungen. Der vorhandene Team-Bereich bleibt für Änderungen verlinkt.
- **Serverzugriff:** Bekannte grundsätzlich erreichbare Server aus
  Dashboard-Rollen und Discord-Rechten. Eine Dashboard-Sperre hebt diese
  Berechnung nicht auf, verhindert aber weiterhin den tatsächlichen Zugang.
  Gemeinsame Bot-Mitgliedschaften können wie bisher getrennt nachgeladen
  werden; ihr Cache kann unvollständig sein.

**Wo angemeldet** bedeutet hier das lokale Anmeldeziel und eine grobe
Browser-/Gerätebezeichnung. Es gibt keine Standort-, Länder- oder IP-Erfassung.
Die Historie beschreibt vergangene Anmeldungen und keine aktuell offenen
Browser-Sitzungen. Gleiche Browserbezeichnungen können mehrere physische
Geräte umfassen; es wird kein Browser-Fingerprint gespeichert.

## Neue und bestehende Maßnahmen

Die Detailseite bietet das gezielte Abmelden aller bisherigen Sitzungen
eines Kontos auf allen Geräten. Eine neue Anmeldung bleibt möglich. Dafür
wird der bestehende Sitzungswiderruf verwendet, der von Middleware und
Server-Sitzungen mit bis zu fünfzehn Sekunden Cachezeit geprüft wird.

Dashboard-Sperren, Entsperren und das Löschen der Anmeldedaten sind weiterhin
verfügbar. Jede Maßnahme zeigt ein eigenes Bestätigungs-Pop-up mit dem
konkreten Konto. Beim Sperren sind Grund und Dauer einstellbar; das Entfernen
von Dashboard-Rollen ist eine ausdrücklich wählbare Zusatzoption und nun
standardmäßig ausgeschaltet. Die voreingestellte Sperrdauer ist ein Tag.

Das Löschen entfernt Anmeldezähler und Gerätehistorie, erhält aber Rollen,
Dashboard-Sperren und bereits gesetzte Sitzungswiderrufe. Datenbankfehler
werden nicht als erfolgreiche Löschung ausgegeben. Neue Sitzungswiderrufe
und Verlaufslöschungen werden im vorhandenen Feature-Audit protokolliert.
Die Pop-ups verwenden eine Portal-Ebene außerhalb der Karten, Tastaturfokus,
Fokusbegrenzung, Escape und Rückkehr zum Auslöser. Während einer Maßnahme
ist erneutes Absenden gesperrt.

## Datenquelle und Aufbewahrung

Es wird die vorhandene Tabelle `account_sessions` erweitert:
`session_issued_at_ms` hält den Zeitpunkt aus der bestätigten NextAuth-
Sitzung; `entry_path` enthält das lokale Anmeldeziel ohne Query oder Fragment.
Die Migration ergänzt Spalten und Indizes. Ein Schreiblock serialisiert sie
mit der Hintergrundbereinigung. Der rohe User-Agent wird weiterhin nur
vorübergehend ausgewertet und als leeres Feld gespeichert.

Neue Logins werden serverseitig beim erfolgreichen Discord-OAuth-Abschluss
mit den erforderlichen Freigaben erfasst. Das Ziel wird aus der bereits
validierten lokalen Rückkehradresse bestimmt und auf einen zulässigen Pfad
begrenzt. `recordLogin` erhält dieses Ziel auch für den bisherigen
zusammenfassenden Datensatz. Die Bestätigungsseite behält ihre vorhandene
Buchhaltung als Rückfallebene. Der Proxy leitet dafür nur den echten
Sitzungszeitpunkt weiter und übernimmt keine Zeit-/Identitätsangaben aus
einem Browser-Header oder Anfragekörper. Er erfindet dabei kein fehlendes
Anmeldeziel.

Ein eindeutiger Index pro Konto und Sitzung verhindert doppelte Einträge,
wenn die Bestätigungsseite erneut geladen wird. Für alte Aufrufe ohne
Sitzungszeitpunkt bleibt die bisherige kurze Geräte-Deduplizierung bestehen.
Die Erfassung hat einen kurzen Timeout und blockiert den Login nicht bei
einem Ausfall der Buchhaltung. Deshalb ist die Anzeige eine Übersicht
**erfasster** Ereignisse und keine Garantie für jeden jemals erfolgten Login.

Maximal zweihundert Anmelde-Einträge pro Konto werden für höchstens neunzig
Tage gehalten. Bereinigung erfolgt bei Zugriff und über den minütlichen
bestehenden Wartungsworker. Erste/letzte Anmeldezeit und der Gesamtzähler
bleiben als separate Zusammenfassung gespeichert. Der persönliche
Sicherheitsbereich zeigt wie bisher die jüngsten zwanzig Einträge. Der
Kontodatenexport enthält nun alle aufbewahrten Einträge; die bestehende
Kontolöschung entfernt den gesamten Verlauf.

Früher bereits durch die Zwanzigergrenze entfernte Ereignisse und nicht
erfasste Ziele werden nicht rekonstruiert. Ältere Einträge ohne Ziel zeigen
**Anmeldeziel nicht erfasst**. Eine Änderung der Geräteklasse ist ein Hinweis
aus der Browsermeldung und kein Beweis für einen fremden Zugriff. Frühere,
nicht gespeicherte Moderationsänderungen werden nicht als vollständige
Historie dargestellt.

## Zugriffsschutz

Die eigene Profilseite folgt derselben Schwelle wie der Dashboard-Nutzer-
Tab: globale Admins/Owner oder `team.assign`. Tester-Rollen bleiben an ihren
bestehenden begrenzten Admin-Bereich gebunden. Die vollständige Detail-API
verlangt ebenfalls `team.assign`; einfache Listenlesezugriffe behalten
`team.view`. Der Akteur stammt weiterhin ausschließlich aus der gültigen
Sitzung, nicht aus Browserdaten. Widerrufene Sitzungen werden abgewiesen,
schreibende Access-Anfragen müssen von der konfigurierten Website stammen.

Die neue Abmeldefunktion prüft Berechtigung und Rang zusätzlich im Backend.
Entsperren und Löschen des Verlaufs respektieren nun ebenfalls die
Zielhierarchie. Nicht-Owner können keine gleich- oder höherrangigen fremden
Konten verwalten. Selbst- und Owner-Sperren bleiben untersagt. Es werden
keine OAuth-Snapshots des zusätzlich geschützten Owner-Lookups in diesen
Bereich übernommen.

Die Datenschutzerklärung beschreibt Umfang, Aufbewahrung, Admin-Zugriff
und Export. Es werden keine Passwörter, Tokens, IP-Adressen, Standorte,
privaten Nachrichten oder eine Surf-Historie neu erfasst.

## Durchgeführte Prüfungen

Der Produktionsbuild mit Typprüfung ist erfolgreich und enthält die neue
Route `/dashboard/admin/users/[userId]`. Zusätzlich separate TypeScript-
Prüfung, Python-Syntaxprüfung der sechs geänderten Backenddateien, Prettier-
Formatierung der neuen Nutzeransichten und `git diff --check`. Statisch
geprüft wurden Sitzungserfassung und Deduplizierung, zulässige Zielpfade,
Owner-/Rang-/Origin-Prüfungen, widerrufene Sitzungen, Feld-Allowlist der
Historie, Portal und Tastatursteuerung, CSV-Maskierung, profilbezogene
Abbrüche, Schemaergänzung, Aufbewahrung, Export und Löschung sowie die
responsiven Spaltenbreiten. Die zusammenfassenden Anmeldedaten eines
Profils werden direkt nach der ID gelesen; sie hängen nicht mehr von der
Position in einer begrenzten Nutzerliste ab.

Tester-Archiv mit `python tools/freeze_history.py` von 751 auf 752 Einträge
ergänzt. Alle bisherigen Einträge und vollständigen Texte sind unverändert
erhalten. Keine Browser-, Funktions-, Datenbank- oder Live-Tests ausgeführt;
keine echten Anmeldungen, Abmeldungen, Sperren oder Datenlöschungen ausgelöst.
Die Migration und Bereinigung wurden hier nicht auf einer laufenden
Datenbank ausgeführt. Bestehende img- und Hook-Hinweise anderer Komponenten
bleiben im Build erhalten.
