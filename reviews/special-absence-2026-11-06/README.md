# Sonderabmeldungen

Kostenloser Zusatz unter Dashboard → Server → Abmeldungen → Sonderabmeldungen einstellen.
Ab der gewählten Tagesgrenze einschließlich wird eine Anfrage statt einer aktiven
Abmeldung gespeichert. Freigabekanal und bis zu fünf Freigaberollen einstellen.
Die normale Dauerabfrage wird dafür eingeschaltet. Optional: eigene Anfragen
entscheiden, verpflichtender Ablehnungsgrund, eigener Titel und Einleitung.

Nur aktuelle Mitglieder mit einer der eingestellten Rollen können entscheiden;
kein stiller Owner-/Admin-Bypass. Ohne Sonderfreigabe keine Abwesenheitsrolle,
Schichtpause oder normale Abmeldemeldung. Bei Genehmigung beginnt die volle
beantragte Dauer; bestehende Rollen-/Schichtautomatik wird verwendet.

Anfragekarte und Status-DM werden nach der Entscheidung bearbeitet, Buttons
deaktiviert. Eine kurze Antwort mit Nutzer-Ping verweist einmalig auf die DM.
Bei Ablehnung entsteht kein aktiver Eintrag. Rückkehr/Ablauf aktualisieren die
bestehende Statuskarte ohne weiteren Entscheidungsping. Genehmigte Sonderfälle
werden vor normalen Abmeldungen gelistet und im normalen Kanal über dem Panel
angekündigt. Bei ausgeschaltetem öffentlichem Chat-Log bleibt der Grund dort privat.
Gründe sind im Freigabekanal sichtbar; Discord-Kanalrechte entsprechend wählen.

Neustarts, gleichzeitige Entscheidungen und geänderte Rollen werden berücksichtigt.
Unbestätigte Erstsendungen werden nicht automatisch dupliziert. Bekannte Nachrichten
werden erneut bearbeitet; fehlende Rechte und unklare Zustellungen erscheinen im
Dashboard. Neue Freigabekanäle gelten für neue Anfragen, aktuelle Rollen auch für
bestehende. Datenschutzauskunft und Löschung erfassen Antragsteller/Entscheider.

Prüfung: 130 Python-/Hosting-Tests und 13 Untertests, separater Datenschutztest
mit null Fehlern, TypeScript ohne Fehler, sechs Dashboard-Zugriffstests sowie echte
Browserbedienung mit synthetischer API auf Deutsch/Englisch. Keine Screenshots,
keine HTML-Exporte. Kein Live-Discord-Test und kein Infynix-Neustart.

Auslieferung: main pushen, Dashboard produktiv bauen und passende eingebettete
Main-Startdatei bereitstellen. Bestehende Variablen bleiben ausreichend; Musikserver
unverändert. Neue Startdatei hochladen und Main-Bot neu starten, dann konfigurieren.
