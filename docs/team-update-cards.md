# Team-Update-Karten

Die fünf bestehenden Aktionen Uprank, Downrank, Team-Ausschluss, Verwarnung und
Teambeitritt verwenden eigene Discord-Karten mit Mitglied, ausführender Person,
passenden Rollen bzw. Verwarnungszahl, Grund, Unterschriften und Datum. Die Karte
endet standardmäßig mit einer Trennlinie und demselben animierten CloudTIX-Banner
wie Supportfall-Nachrichten im Support-Warteraum. Eine zusätzliche „Powered by“-Textzeile
gibt es nicht. Discord-Zeitstempel verwenden
die Zeitzone des betrachtenden Nutzers. Bei einem Team-Ausschluss ohne einzeln
angegebene alte Rolle zeigt die Karte die entfernten Teamrollen.

Die festen deutschen und englischen Kanal- und DM-Texte stehen getrennt in
`bot/utils/team_update_copy.py`. Setup bestimmt die Serversprache. Die native
Components-V2-Darstellung steht in `bot/utils/team_update_cards.py`; die Website
rendert ihre eigene Vorschau in `team-update-message-preview.tsx`.

Das Dashboard zeigt Kanalnachricht und DM nebeneinander, auf kleinen Geräten
untereinander. Vorschauen verwenden den aktuellen Entwurf, einschließlich Text,
Emojis, Farbe und Bildern; Speichern bleibt ausdrücklich erforderlich. Die neuen
Platzhalter `{user_username}`, `{actor_name}` und `{actor_details}` ergänzen die
bestehenden Platzhalter. Eingesetzte Werte werden nicht nochmals als Vorlage
ausgewertet. Eine leere DM-Vorlage verhindert die DM für diese Aktion.

Bekannte alte Standardfelder erhalten beim Lesen das neue Design und folgen
Sprachwechseln. Eigene Titel, Texte, Farben, Aktivierung und Bilder bleiben
bestehen. Anders benannte manuell ausgewählte Emojis zählen als eigene Vorlage;
die optionalen Cloudy-Motive werden nicht automatisch als Standard eingesetzt.
Nur die betroffene Person darf bei aktivierter Ping-Einstellung benachrichtigt
werden; Rollen-, @everyone- und DM-Pings bleiben unterdrückt.

Unter den allgemeinen Team-Update-Einstellungen schalten Premium-Server das
Banner für Kanalnachrichten und private Nachrichten gemeinsam aus oder wieder
ein. Die Vorschauen reagieren sofort; die Einstellung wird direkt gespeichert.
Ohne aktives Server-Premium bleibt das Banner sichtbar und der Schalter gesperrt.
Die API prüft die Berechtigung unabhängig vom Dashboard. Ein gespeichertes „aus“
unterdrückt das Banner nach Ablauf oder Entfernung von Premium nicht mehr.
Eigene Nachrichtenbilder und Vorschaubilder sind davon unabhängig. Der Bot benötigt
im Ankündigungskanal die Berechtigung „Dateien anhängen“ für das Banner.

Prüfungen: `test_team_update_design.py`,
`dashboard/tests/team-update-preview.test.cjs` sowie der echte Browsercheck
`CLOUDTIX_BROWSER_TOOLS=… node tools/test_team_update_design.cjs`. Der Browsercheck
verwendet isolierte Beispieldaten und führt keine echten Discord-Aktionen aus.
