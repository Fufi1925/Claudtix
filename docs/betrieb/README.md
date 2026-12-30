<p align="center"><img src="../assets/banner/betrieb.svg" alt="Betrieb" width="100%"></p>

# Betrieb

Die Kurzfassung für alle, die CloudTIX ausrollen oder einen Fehler suchen.

<p align="center"><img src="../assets/grafik/ausrollen.svg" alt="Pull Request, main, Vercel, Infynix-Paket und Neustart" width="100%"></p>

## Eine neue Version ausrollen

1. Änderung über einen Pull Request nach `main` bringen. Warte, bis `python`, `dashboard` und `container` grün sind.
2. **Website:** Das Deployment in Vercel von Hand starten. Automatisches Ausrollen ist in `dashboard/vercel.json` abgeschaltet.
3. **Bot:** GitHub baut nach dem Merge ein neues [Infynix-Paket](https://github.com/Fufi1925/Claudtix/releases), sobald sich passende Dateien geändert haben. Ersetze die Startdatei wie unter [Bot auf Infynix](bot-infynix.md) beschrieben und starte neu.
4. Ergebnis prüfen.

> [!IMPORTANT]
> Ein Neustart mit der alten `start.py` holt keine neue Version. Jede Startdatei enthält genau einen geprüften Stand.

## Prüfen, ob alles läuft

| Adresse | Bedeutung |
|---|---|
| `/api/health` | Die Website antwortet |
| `/api/health?backend=1` | Website, Bot und API-Anmeldung funktionieren |
| [`/status`](https://cloudtix.vercel.app/status) | Öffentliche Statusseite |

## Fehler eingrenzen

| Was du siehst | Woran es meist liegt |
|---|---|
| Website lädt, Dashboard zeigt „Verbindung wird wiederhergestellt“ | Bot startet neu oder Enzonic ist kurz nicht erreichbar |
| Anmeldung scheitert | Redirect fehlt im Discord Developer Portal oder `NEXTAUTH_URL` stimmt nicht |
| Dashboard meldet 503 direkt nach einem Schlüsselwechsel | `DASHBOARD_API_KEY` oder `INTERNAL_ACTOR_SECRET` sind auf Vercel und Infynix verschieden |
| Neue Funktion fehlt im Dashboard oder zeigt einen Update-Hinweis | Der Bot läuft noch mit einer älteren `start.py` |
| Verifizierung meldet eine unpassende Domain | `cloudtix.vercel.app` fehlt im Turnstile-Widget bei Cloudflare |
| Kein Ton, aber der Bot ist im Sprachkanal | Siehe [Musikserver](../INFYNIX_LAVALINK_SETUP.md) |

## Alle Themen

- [Website auf Vercel](website-vercel.md)
- [Bot auf Infynix](bot-infynix.md)
- [Datenbank](datenbank.md)
- [Musikserver](../INFYNIX_LAVALINK_SETUP.md)
- [Statusdienst auf Cloudflare](../../hosting/cloudflare-status/README.md)
- [Template-Bot](template-bot.md)
- [Schlüssel & Migration](schluessel.md)
- [Umgebungsvariablen](../variablen.md)
