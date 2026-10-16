# Eigene Bilder für Team-Updates

Im Dashboard **Team-Update** oben eine Aktion auswählen: Beförderung,
Rückstufung, Teamaustritt, Verwarnung oder Aufnahme. Unter **Text der
Ankündigung** gibt es zwei unabhängige Bildfelder:

- **Kleines Bild oben rechts**: Thumbnail neben dem Nachrichtentext.
- **Großes Bild unten**: Bild oder Banner unter dem Nachrichtentext.

Für jede Position **Datei hochladen** oder **Bildlink** auswählen.
Unterstützt sind PNG, JPEG, GIF und WebP mit höchstens **8 MiB pro Datei**.
Animationen bleiben erhalten. Links müssen direkt auf eine öffentlich
zugängliche HTTPS-Bilddatei zeigen, nicht auf eine Vorschauseite.
**Vorlage speichern** übernimmt Text und beide Bilder für die gewählte Aktion.
Die Bilder erscheinen in ihrer Kanalnachricht und der optionalen DM.
**Ohne Bild** oder **Bild entfernen** entfernt das jeweilige Bild beim Speichern.
Beim Wechsel zwischen Aktionen bleiben lokale Vorlagenentwürfe erhalten;
vor dem Verlassen der Seite speichern.

Die Vorschau zeigt den gespeicherten Beispieltext und die aktuellen Bildentwürfe.
Nicht erreichbare Bildlinks werden in der Vorschau kenntlich gemacht.
Der Bot benötigt für Uploads zusätzlich **Dateien anhängen** im Zielkanal;
Administrator deckt dieses Recht bereits ab. Fehlende Rechte werden als
Ankündigungsfehler gemeldet und machen die eigentliche Teamaktion nicht rückgängig.
Bereits versendete Nachrichten werden nicht nachträglich bearbeitet.

## Speicherung und Versand

`team_template_images` in `team_update.db` hält je Server, Aktion und Position
Quelle und Link beziehungsweise Originalbytes und deren SHA-256, MIME-Typ,
Dateiendung und Anzeigenamen. Die Tabelle wird beim Zugriff automatisch
angelegt. Bestehende Vorlagen bleiben unverändert und starten ohne eigene Bilder.
Beide Bilder und der Vorlagentext werden gemeinsam in einer Transaktion gespeichert.
Normale Einstellungsantworten enthalten nur Metadaten, keine Base64-Dateien.

Uploads verwenden die bestehende Bildprüfung aus `teamlist_media`: Dateigröße,
echtes Bildformat, Abmessungen und Frame-Anzahl werden geprüft. Dateinamen werden
nicht als Pfade verwendet und Uploads nicht ausgeführt. Das Backend lädt keine
externen Bildlinks herunter. Der Dashboard-Proxy begrenzt Team-Update-JSON auf
24 MiB für zwei als Base64 übertragene Dateien von jeweils 8 MiB.

Gespeicherte Vorschauen laufen über die bestehende Server-Zugriffskontrolle:
`GET /teamupdate/{guild}/templates/{action}/images/{slot}/{digest}`.
Antworten sind privat, nicht zwischengespeichert und mit `nosniff` versehen.
Discord bekommt für Uploads echte Dateianhänge mit `attachment://`-Referenzen
im Components-v2-Panel, keine geschützten Dashboard-URLs. Kanalnachricht und DM
verwenden jeweils eigene Dateiobjekte und schließen sie nach dem Senden.
Cloudys öffentliche Wissensdatei erklärt die neuen Bildoptionen ebenfalls.
