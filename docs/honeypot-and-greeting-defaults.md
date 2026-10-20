# Honeypot-Namen und englische Standardbegrüßungen

## Honeypot

Neue automatische Honeypot-Kanäle werden mit dem gewünschten Namen
`D0NT-S3NT-H3R3` angelegt. Discord kann ASCII-Buchstaben bei Textkanalnamen
in Kleinbuchstaben umwandeln; beide Schreibweisen werden als derselbe neue
Standard erkannt, damit keine wiederholten Umbenennungen entstehen.

Nach jedem Bot-Start, sobald Discord bereit ist, sucht CloudTIX auf seinen
Servern nach den alten Standardschreibweisen `dont-sent-here`, `dont-send-here`,
`dont-write-here`, `don't-send-here` und `don't-write-here`. Diese Kanäle werden
umbenannt. Das umfasst deaktivierte und verwaiste alte Standardkanäle. Andere,
individuell benannte Kanäle werden nicht umbenannt. Die Migration legt keine
Kanäle an und aktiviert keinen abgeschalteten Honeypot.

Kanal-ID, Nachrichten, Counter, Position und Berechtigungen bleiben erhalten.
Bei fehlendem **Kanäle verwalten** oder einem Discord-Fehler wird protokolliert
und spätestens beim nächsten zehnminütigen Durchlauf erneut versucht. Auch
beim späteren Aktivieren wird ein vorhandener Kanal unter altem oder neuem
Standardnamen wiederverwendet und bei Bedarf umbenannt.

Der Name ändert die Erkennungs- und Moderationslogik nicht. Er ist keine Garantie,
dass ein automatisierter Angreifer den Kanal nicht erkennt.

## Begrüßung und Abschied

Die Standardsprache ist Englisch. Die zentrale Serversprache im Setup stellt
Standardtexte und Banner gemeinsam auf Englisch oder Deutsch um. Eigene Texte
und Bilder bleiben erhalten. Englische Standardtexte:

- `Welcome {user} to **{server_name}**! Make yourself at home.`
- `**{user_nick}** has left **{server_name}**. Thanks for being part of us.`

Die Platzhalter werden weiterhin mit dem echten Mitglied und Server gefüllt.
Die Dashboard-Vorlagen sind ebenfalls auf Englisch. Bekannte unveränderte alte
deutsche Standardtexte und vollständige Standard-Embed-Paare werden beim Lesen
in die englische Fassung überführt. Eigene Formulierungen bleiben unverändert;
es gibt keine pauschale Übersetzung aller gespeicherten Nachrichten.

Ohne eigenes Hintergrundbild verwendet der Bot zwei neue animierte Banner:

- **Welcome — Make yourself at home.**
- **Goodbye — Thanks for being part of us.**

Beide enthalten das weiße CloudTIX-Wolkenlogo und den CloudTIX-Schriftzug.
Der bewegte Hintergrund stammt aus der vorhandenen Datei
`banner_cloudtix_nur_wolken_weiss.gif`. Die neuen Vordergründe wurden mit ImageGen
entworfen; `bash tools/build_greeting_banners.sh` komponiert daraus die echten,
unendlich wiederholten GIFs. Pro Banner: 1000 × 320 Pixel, 81 Frames, 5,4 Sekunden.
Bot und Dashboard bekommen identische Kopien. Es werden zur Laufzeit weder externe
Banner-URLs geladen noch Bilder für jeden Standardgruß neu berechnet.

Die bestehenden Bild-Schalter bleiben wirksam. Ein ausdrücklich eingestellter
eigener Hintergrund verwendet weiterhin die persönliche PNG-Karte; deren
Standardbeschriftungen sind jetzt ebenfalls Englisch.

Echte Beitritte, die Dashboard-Vorschau und der vorhandene `greet test`-Befehl
verwenden denselben Components-v2-Payload und dasselbe Banner. Auch Text oberhalb
eines individuellen Embeds steht innerhalb der Components-v2-Karte, damit Discord
die Nachricht nicht wegen gleichzeitigem `content` ablehnt. Die Dashboard-
Vorschau wird auf der Discord-Event-Loop gesendet. Die lokale Editor-Vorschau zeigt
die GIFs direkt und eine statische Variante bei reduzierter Bewegung.

Bestehende historische Begrüßungs- und Abschiedsnachrichten werden nicht neu
gepostet. Neue Ereignisse und Vorschauen verwenden nach dem Deployment die neuen
Standards. Bereits konfigurierte eigene Texte und Bilder müssen dafür nicht
überschrieben werden.


## Vorausgewählte Components-v2-Karte

Begrüßung und Abschied wählen jetzt standardmäßig **Components v2** im Editor.
Überschrift, der oben gezeigte englische Text, das passende animierte Banner
und die Farbe `#000000` sind vorausgefüllt. **CloudTIX Standard** steht als erste
Vorlage zur Verfügung. Intern bleibt der bereits vorhandene Typ `embed`
erhalten; gesendet wird weiterhin eine echte Components-v2-Nachricht.

Die Farbe wird auch im Bot als `0x000000` übergeben. Der Nullwert fällt nicht
auf die frühere blaue oder graue Standardfarbe zurück. Ein Standardbanner im
Bildfeld wird beim Senden durch den lokalen GIF-Anhang ersetzt und deshalb
nicht zusätzlich ein zweites Mal angezeigt. Der vorhandene Bild-Schalter
bleibt wirksam.

Beim Bot-Start und beim Laden der Einstellungen werden alte, unveränderte
Standardkonfigurationen einmalig auf die neue Karte aktualisiert. Individuelle
Texte, eigene Bilder, andere Farben und spätere bewusste Auswahländerungen
bleiben erhalten. Eine separate Revisionstabelle in den beiden vorhandenen
Datenbanken verhindert wiederholte Rücksetzungen. Die ursprünglichen sechs
Spalten der Welcome-Tabelle werden nicht erweitert.

### Profilbild oben rechts

Die Standardkarten für Welcome und Goodbye enthalten als Thumbnail
`{user_avatar}`. Discord zeigt damit das Profilbild des jeweiligen beitretenden
oder austretenden Mitglieds rechts neben dem ersten Textblock. Ohne eigenes
Avatarbild wird Discords Standardprofilbild verwendet. Die Editor-Vorschau nutzt
das Profilbild der angemeldeten Person und andernfalls einen gültigen
Discord-Standardavatar.

Revision 2 ergänzt einmalig das fehlende Thumbnail in unveränderten Karten des
vorherigen CloudTIX-Standards. Individuelle Thumbnails und spätere bewusste
Anpassungen bleiben erhalten. Speichern schreibt die aktuelle Revision, damit
ein nachträglich entferntes Profilbild nicht bei jedem Laden wieder erscheint.
