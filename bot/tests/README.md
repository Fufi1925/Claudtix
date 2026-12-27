<p align="center"><img src="../../docs/assets/banner/tests.svg" alt="Tests" width="100%"></p>

# Tests

Die Tests laufen ohne Discord, ohne Token und ohne Netzwerk. Sie arbeiten in temporären Ordnern und berühren keine echten Daten.

## Ausführen

Aus dem Ordner `bot/`:

```bash
python tests/run_all.py
```

Eine einzelne Datei:

```bash
python tests/test_premium_staff_routes.py
```

Jede Datei endet bei einem Fehler mit einem Rückgabewert ungleich 0.

## Was geprüft wird

| Bereich | Beispiele |
|---|---|
| Sicherheit | `test_security_boundaries.py`, `test_premium_staff_routes.py` |
| Speichern | `test_partial_updates.py`, `test_storage.py`, `test_postgres_recovery.py` |
| Discord-Grenzen | `test_compose.py`, `test_v2_nesting.py`, `test_snowflake_ids.py` |
| Funktionen | `test_leveling.py`, `test_giveaways.py`, `test_absences.py` |
| Start | `test_cold_start.py`, `test_deployment_startup.py` |

## Fehler, die sich nicht wiederholen sollen

1. Eine Teiländerung überschreibt andere Einstellungen. Nutze `api.patch_utils.merge_partial()`.
2. Discord-IDs werden als Zahl behandelt und gerundet. IDs sind immer Text.
3. Vorschau und echte Nachricht nutzen verschiedenen Code und laufen auseinander.
4. Eine Antwort beschreibt andere Datentypen, als in der Datenbank stehen.
5. Gespeicherte Nutzereingaben verhindern den Start. Fehlerhafte Einträge einzeln überspringen.

## Neuen Test schreiben

- Eine Datei `test_<thema>.py`, die sich direkt starten lässt.
- Prüfe Verhalten, nicht den Wortlaut des Quelltexts.
- Verwende erfundene IDs und nie echte Zugangsdaten.

Einige ältere Dateien vergleichen noch Quelltext und schlagen fehl, wenn sich die Oberfläche geändert hat. Die verbindliche Auswahl steht in `.github/workflows/security.yml`.
