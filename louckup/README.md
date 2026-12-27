<p align="center"><img src="../docs/assets/banner/louckup.svg" alt="Louckup" width="100%"></p>

# Louckup

Louckup ist ein abgetrennter Bereich unter `/louckup` mit eigener Anmeldung, eigener Datenbank und eigenen Cookies. Er importiert keinen Code aus `bot/` oder `dashboard/`.

> [!IMPORTANT]
> Der Bereich ist **pausiert**. Ändere ihn nur nach Absprache.

| Adresse | Zweck |
|---|---|
| `/louckup` | Anmeldung |
| `/louckup/dashboard` | Nur für Owner |
| `/louckup/healthz` | Erreichbarkeit |

## Zugang

Die Discord-ID muss in `LOUCKUP_OWNER_IDS` stehen, sonst gelten die `OWNER_IDS`. Geprüft wird bei der Anmeldung und bei jedem Aufruf. Wer aus der Liste entfernt wird, verliert den Zugang sofort.

## Bereiche

| Reiter | Inhalt |
|---|---|
| Discord IDs | Öffentliches Profil und gemeinsame Server der eingetragenen Bots |
| IP | Ungefährer Ort und Netz einer Adresse |
| Self | Die eigenen gespeicherten Daten |
| Einstellungen | Bots eintragen, prüfen und entfernen |

## Einrichten

1. Eine **eigene** Discord-Anwendung anlegen.
2. Als Redirect `https://cloudtix.vercel.app/louckup/auth/callback` eintragen.
3. Diese Variablen beim Bot setzen:

| Variable | Bedeutung |
|---|---|
| `LOUCKUP_DISCORD_CLIENT_ID`, `LOUCKUP_DISCORD_CLIENT_SECRET` | Zugang der eigenen Anwendung |
| `LOUCKUP_SECRET_KEY` | Verschlüsselt Sitzungen und Tokens |
| `LOUCKUP_OWNER_IDS` | Zugelassene Personen |

## Schutz und Datenschutz

- Strenge Sicherheits-Kopfzeilen, kein Browser-Cache, begrenzte Anmeldeversuche.
- Tokens liegen verschlüsselt und erscheinen auf keiner Seite.
- E-Mail und Serverliste gibt es nur von Personen, die sich dort selbst angemeldet und zugestimmt haben.
- IP-Adressen werden nach 90 Tagen entfernt.
- Orte zu Adressen werden nicht gespeichert. Ein Ort ist ein Hinweis, kein Beweis.

## Prüfen

```bash
python louckup/tests/test_louckup_flow.py
```
