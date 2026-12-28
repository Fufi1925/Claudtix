<p align="center"><img src="assets/banner/admin.svg" alt="Admin-Bereich" width="100%"></p>

# Admin-Bereich

Der Admin-Bereich liegt unter `/dashboard/admin`. Was du siehst, hängt von deiner Rolle ab.

## Rollen

| Wer | Darf |
|---|---|
| **Owner** (`OWNER_IDS`) | Alles, auch Sicherungen, Lookup und Bot-Verwaltung |
| **Team-Rollen** | Nur ihre Berechtigungen, zum Beispiel Premium oder Berichte |
| **Tester** | Tester-Reiter, Premium und frühe Funktionen |

Niemand kann eine Rolle vergeben, die gleich hoch oder höher ist als die eigene.

## Navigation

| Gruppe | Reiter |
|---|---|
| Eingang | Server-Anfragen, Bewerbungen, Ideen, Freigaben, Tester |
| Betrieb | Systemzustand, System, Nutzung, Berichte, Protokoll, Sicherungen |
| Server | Alle Server, Homepage-Server, Einstellungen und Kanäle eines Servers, Rundruf, Vorlagen, Speedrun, Design-Freigabe |
| Nutzer | Mitglieder, Warnungen, Nutzer suchen, Lookup, Dashboard-Nutzer |
| Team & Zugriff | Team, Ranglisten, Owner, Zugriff, Dashboard-Einstellungen |
| Bot | Bot-Einstellungen, Funktionen, Ping-Reaktionen, eigene Bots, Musikbots |
| Schutz & Daten | Firewall, Sicherheitschecks, vertraute Bots, Bot-Sperren, Datenlöschung, Cookie-Hinweis |
| Premium & KI | Premium, Coins, Claudex, Ticket-KI, Beta |

Zahlen neben einer Gruppe zählen offene Vorgänge. Der Stecknadel-Knopf an einem Reiter heftet ihn oben an.

**Suche:** `Strg K` oder `/` öffnet sie auf jeder Seite. Sie findet Reiter, Server und Discord-IDs.

**Discord-IDs:** Ein Klick auf eine ID zeigt, wer oder was dahintersteckt. Das Symbol daneben kopiert sie.

**Ungespeichertes:** Verlässt du einen Reiter mit offenen Änderungen, bleibt er stehen und zeigt die Speicherleiste.

Lookup und das Herunterladen oder Zurückspielen von Sicherungen verlangen zusätzlich einen Authenticator-Code.

## Authenticator einrichten

1. Ein zufälliges Base32-Geheimnis mit 20 Byte erzeugen.
2. Beim Bot als `OWNER_LOUCKUP_TOTP_SECRET` eintragen, nicht auf Vercel.
3. Dasselbe Geheimnis in der Authenticator-App hinterlegen (SHA1, sechs Ziffern, 30 Sekunden).

Eine Freigabe gilt zehn Minuten. Nach fünf falschen Codes ist der Zugang fünf Minuten gesperrt.

## Owner-Befehle in Discord

| Befehl | Wirkung |
|---|---|
| `>synall` | Gleicht Slash-Befehle auf allen Servern ab |
| `>voice-all-unlock` | Gibt dir Zugriff auf die Sprachkanäle dieses Servers |
| `>mute -bot` | Hebt die Stummschaltung des Bots im Sprachkanal auf |
| `>clear-shift SERVER-ID` | Löscht nach Bestätigung alle Schichtdaten eines Servers, nur per Direktnachricht |
| `>test-all` | Führt die internen Tests aus und sendet einen Bericht |

Die letzten beiden sind auf ausgewählte Owner begrenzt. Discord-Rechte und Rangfolge gelten weiterhin.

## Tester

Unter **Admin → Tester** stehen die letzten fünf Änderungen, das vollständige Archiv und Formulare für Fehler und Ideen. Tester sehen ihre eigenen Meldungen, Owner alle.

Das Archiv entsteht aus den Commit-Texten. Vor jedem Commit wird es ergänzt:

```bash
python tools/freeze_history.py
```

## Channel Logs

Vorlagen für Ankündigungen liegen unter **Eigene Nachricht → Channel Logs**, sichtbar auf dem Support-Server und einem zweiten Server aus `CLOUDTIX_CHANNEL_LOG_GUILD_ID`. Gesendet wird nur, wenn du es auslöst.
