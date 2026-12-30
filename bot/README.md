<p align="center"><img src="../docs/assets/banner/bot.svg" alt="Discord-Bot" width="100%"></p>

# Discord-Bot

Der Bot verbindet Discord mit der Schnittstelle, die das Dashboard nutzt. Beides startet mit einer Datei.

## Aufbau

```text
bot/
├── university_bot.py    Start von Bot und Schnittstelle
├── api/                 FastAPI unter /api/v1
│   └── routes/          eine Datei je Bereich
├── cogs/
│   ├── commands/        Befehle und Funktionen
│   ├── events/          Reaktionen auf Discord-Ereignisse
│   ├── moderation/      Moderationsbefehle
│   ├── antinuke/        Schutz vor Übernahmen
│   └── automod/         Filter
├── core/                Bot-Klasse und Grundlagen
├── database/            Anbindung an Enzonic PostgreSQL
├── utils/               Speicher, Karten, Emojis, Übersetzungen
├── games/               Minispiele
├── assets/              Banner und Emojis
└── tests/               Prüfungen ohne Netzwerk
```

Warum einige Dateien noch alte Namen tragen, erklärt die [Architektur](../docs/architektur.md#warum-manche-dateien-noch-alte-namen-tragen).

## Lokal starten

```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -c ../requirements-release.lock -r requirements.txt
python university_bot.py
```

Lege vorher eine `.env` an. Diese Werte genügen für den Anfang:

| Variable | Bedeutung |
|---|---|
| `TOKEN` | Token deiner Test-Anwendung, nie der des laufenden Bots |
| `OWNER_IDS` | Deine Discord-ID |
| `DASHBOARD_API_KEY` | Zufälliger Schlüssel ab 32 Zeichen |
| `INTERNAL_ACTOR_SECRET` | Zweiter, eigener Schlüssel |

Der produktive Bot nutzt PostgreSQL bei Enzonic. Nur bei einer neuen Installation ohne PostgreSQL-Konfiguration speichert er lokal unter `db/`. Nach der Aktivierung von PostgreSQL verhindert der Bot einen automatischen Wechsel auf lokale Speicherung. Alle weiteren Namen stehen unter [Umgebungsvariablen](../docs/variablen.md).

Im [Discord Developer Portal](https://discord.com/developers/applications) müssen **Presence**, **Server Members** und **Message Content** eingeschaltet sein.

## Prüfen

```bash
python tests/run_all.py
```

```bash
python ../.github/scripts/boot_test.py
```

Der zweite Befehl lädt jedes Modul ohne Discord. Er findet Fehler, die sonst erst beim Start auffallen. Mehr dazu unter [Tests](tests/README.md).

## Eine Funktion hinzufügen

1. Speicher unter `utils/` anlegen, Daten in eine Datei unter `db/`.
2. Verhalten als Modul unter `cogs/` schreiben und in `cogs/__init__.py` eintragen.
3. Route unter `api/routes/` anlegen und in `api/server.py` einbinden.
4. Bereich und Berechtigung im Proxy der Website freigeben.
5. Texte auf Deutsch und Englisch ergänzen.
6. Tests und [Anleitung](../docs/README.md) schreiben.
7. Neue Dateien in `hosting/cpu_fix/prepare_release.py` **und** `hosting/cpu_fix/updater.py` eintragen. Sonst erreicht die Änderung den laufenden Bot nicht.

## Häufige Probleme

| Problem | Lösung |
|---|---|
| Bot startet nicht | Token und die drei Schalter im Developer Portal prüfen |
| Dashboard erreicht den Bot nicht | `DASHBOARD_API_KEY` und `INTERNAL_ACTOR_SECRET` auf beiden Seiten vergleichen |
| Musik fehlt | [Musikserver](../docs/INFYNIX_LAVALINK_SETUP.md) prüfen |
| Emojis erscheinen als Text | Upload abwarten, `CLOUDTIX_EMOJI_SYNC` darf nicht `false` sein |

Betrieb auf dem echten Server: [Bot auf Infynix](../docs/betrieb/bot-infynix.md).
