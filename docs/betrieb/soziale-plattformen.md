<p align="center"><img src="../assets/banner/bot-hosting.svg" alt="Soziale Plattformen" width="100%"></p>

# Soziale Plattformen

Zugänge für das Modul [Benachrichtigungen](../funktionen/community.md#benachrichtigungen). Alle Werte gehören in die Umgebung des Bots auf Infynix. Danach den Bot neu starten.

| Variable | Wofür | Woher |
|---|---|---|
| `YOUTUBE_API_KEY` | Livestreams, Ankündigungen und Premieren erkennen | Google Cloud Console, **YouTube Data API v3** aktivieren, API-Schlüssel auf diese API beschränken |
| `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET` | Alle Twitch-Ereignisse | dev.twitch.tv, **Register Your Application**, Client-Typ vertraulich |
| `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` | Videos zustimmender Creator | developers.tiktok.com, **Login Kit** mit den Berechtigungen `user.info.basic` und `video.list`. TikTok prüft die Anwendung vor der Freigabe |

Adressen, die du bei den Plattformen einträgst:

| Plattform | Adresse |
|---|---|
| Twitch, OAuth Redirect | `https://cloudtix.vercel.app/api/social/twitch` |
| TikTok, Redirect URI | `https://cloudtix.vercel.app/api/social/tiktok` |

Ohne Zugang meldet CloudTIX nur YouTube-Videos und Shorts. Das Dashboard sagt bei jedem Ereignis, was fehlt.

## So arbeitet das Modul

- **Push zuerst:** YouTube (WebSub) und Twitch (EventSub) melden sich unter `/api/social/…`. Die Website reicht die Nachricht weiter, der Bot prüft die Signatur. Sie bedeutet nur „jetzt nachsehen“.
- **Abfragen als Absicherung:** YouTube alle 5 Minuten, mit Push alle 15. Twitch jede Minute für bis zu 100 Kanäle in einer Anfrage, mit Push alle 3. TikTok alle 15 Minuten.
- **Genau einmal:** Ereignis und Zustellungen werden in einem Schritt gespeichert. Nach einem Neustart geht es dort weiter. Was älter als 24 Stunden ist, wird nicht nachgemeldet.
- **Fehler:** wachsende Pausen bis zu einer Stunde. Bei ausgeschöpftem Kontingent pausiert nur die betroffene Plattform.
- **Schlüssel:** Push-Signaturen leitet der Bot aus `INTERNAL_ACTOR_SECRET` ab. TikTok-Tokens liegen verschlüsselt mit `OAUTH_TOKEN_SECRET`.
- **Eigene Bots:** Der Hauptbot fragt ab, der eigene Bot des Servers sendet.

Code: `bot/utils/social_platforms.py` (Plattformen), `social_store.py` (Speicher), `social_service.py` (Ablauf). Eine weitere Plattform ist eine weitere Klasse in `PLATFORMS`.

## Frühere YouTube-Abos

Beim ersten Start übernimmt der Bot alle Einträge aus `yt_subs` samt Kanal, Rolle und Schaltern. Die alten Zeilen bleiben als Rückweg erhalten. Livestreams brauchen jetzt `YOUTUBE_API_KEY`, weil der Bot die YouTube-Seite nicht mehr ausliest.
