# Eigenes Bild oder GIF in der Teamliste

Im Server-Dashboard unter **Teamliste → Bild oder GIF am Ende**:

1. **Bild am Ende anzeigen** einschalten.
2. Als **Bildquelle** entweder **Eigene Datei** oder **Bildlink** wählen.
3. Über **Bild oder GIF auswählen** eine Datei auswählen oder einen direkten
   HTTPS-Link auf ein öffentlich erreichbares Bild/GIF eingeben.
4. Vorschau ansehen und **Speichern** bzw. **Jetzt aktualisieren** wählen.

Das Bild erscheint einmal unter der letzten Karte. Der Datei-Entwurf bleibt bis
zum Speichern lokal; **Verwerfen** setzt ihn zurück. Ein Wechsel auf das
**CloudTIX-Standardbanner** verwendet wieder das bisherige Wolkenbanner.
**Eigene Datei entfernen** löscht beim Speichern den Upload und wechselt zurück
zum Standardbanner. Über **Bild am Ende anzeigen** lässt sich das Bild ganz ausblenden.
Beim Wechsel zu einem Bildlink oder Standardbanner bleibt eine bereits gespeicherte
Datei zur späteren Auswahl erhalten, sofern sie nicht ausdrücklich entfernt wird.

## Dateien und Animation

Dateien dürfen höchstens **8 MiB** groß sein. Unterstützt werden **PNG, JPEG, GIF
und WebP**. Der Server prüft die tatsächlichen Bilddaten, die Übereinstimmung mit
dem angegebenen Format und die Lesbarkeit. Bilder sind auf 4096 × 4096 Pixel
Gesamtfläche (16.777.216 Pixel), maximal 8192 Pixel je Seite und maximal 500 Frames
begrenzt. Die Datei wird nicht neu kodiert; GIF-/WebP-Animationen bleiben in ihren
Originalbytes erhalten. Nicht unterstützte Dateien und beschädigte Bilder liefern
vor der Speicherung einen Fehler.

Für eigene Dateien benötigt der Bot im Discord-Kanal **Dateien anhängen**.
Administrator umfasst dieses Recht bereits. Bei Änderungen nutzt der Bot einen
passenden vorhandenen Anhang weiter. Ein erneuter Datei-Upload an Discord erfolgt
nur, wenn auf der betroffenen Nachricht noch kein Anhang mit diesem Bild-Hash liegt.
Bei Bildwechsel, Verschiebung auf eine neue letzte Seite und verlorenen Nachrichten
wird der passende Anhang wieder angelegt. Alte Anhänge werden beim Bearbeiten
entfernt. Die vorhandene Prüfung auf Bot-Verfasserschaft bleibt wirksam.

Die Vorschau zeigt eine neue Datei unmittelbar lokal an. Bereits gespeicherte
Dateien kommen über die angemeldete Dashboard-Sitzung. Für Discord wird die Datei
als echter Anhang mit `attachment://`-Verweis in der Components-v2-Bildgalerie
versendet; Discord muss keine geschützte Dashboard-URL abrufen.

## Links und Speicherung

Links müssen HTTPS verwenden, dürfen keine eingebetteten Zugangsdaten enthalten
und höchstens 2048 Zeichen lang sein. Der Bot lädt Links nicht auf seinen Server
herunter. Browser und Discord laden die Bildquelle direkt. Ein Link muss deshalb
öffentlich erreichbar sein und direkt auf Bilddaten zeigen. Kann die Vorschau ein
Bild nicht laden, zeigt sie einen Hinweis zur Prüfung der Datei bzw. URL.

`db/teamlist.db` bekommt additive Felder `image_source`, `image_url`, `image_key`
und eine Tabelle `teamlist_images`. Pro Server wird höchstens eine Upload-Datei
mit Originalbytes, Hash und Bildmetadaten gespeichert. Damit bleibt sie über
Neustarts auf dem bestehenden persistenten Volume verfügbar. Der Browser erhält
nur Metadaten und die Vorschau-Adresse; Dateiinhalte werden nicht bei jeder
Vorschau-Anfrage erneut übertragen. Bildschlüssel werden serverseitig berechnet
und nicht aus dem Browser übernommen.

Der Bildabruf ist nach Server und Bild-Hash begrenzt. Der Dashboard-Proxy prüft
weiterhin Anmeldung und Serverzugriff. Antworten verwenden den geprüften
Bild-MIME-Typ, `nosniff` und privaten Cache-Ausschluss. Uploads sind JSON mit einer
Data-URL; der Proxy begrenzt den gesamten Rumpf auf 12 MiB, der Bot die entpackten
Bildbytes auf 8 MiB. Es werden keine Dateipfade des Nutzers verwendet und keine
Dateien als Befehle ausgeführt. Teamliste endgültig entfernen löscht auch ihren
Upload. Bestehende Einrichtungen verwenden weiterhin automatisch das Standardbanner.

## Durchgeführte Prüfungen

- Python-Kompilierung der vier Backend-Dateien erfolgreich.
- TypeScript-Prüfung erfolgreich.
- Next.js-Produktionsbuild mit der vorhandenen Node-18-Toolchain erfolgreich;
  allgemeine bestehende Lint-Warnungen bleiben bestehen.
- `git diff --check` erfolgreich.
- Deutsch-/Englisch-Wörterbuch aus Autoren-Batch 044 erzeugt.
- Datei- und URL-Validierung, Serverbindung, Entwurf/Verwerfen, Bildabruf und
  Discord-Anhänge im Code durchgesehen.

Keine Testsuiten hinzugefügt oder ausgeführt. Keine Browser- oder Live-Discord-
Prüfung und keine Datei auf einem Produktivserver hochgeladen.
