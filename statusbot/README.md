<p align="center"><img src="../docs/assets/banner/statusbot.svg" alt="Statusbot" width="100%"></p>

# Statusbot

Ein kleiner zweiter Bot, der CloudTIX überwacht. Er braucht einen eigenen Server, damit er auch dann melden kann, wenn der Hauptbot ausfällt.

> [!NOTE]
> Den Verlauf der Statusseite, das Panel und die Störungsmeldungen liefert der [Statusdienst auf Cloudflare](../hosting/cloudflare-status/README.md). Dieser Python-Bot wird nur für die Befehle `/status`, `/history` und `/maintenance` gebraucht.

<p align="center"><img src="../docs/assets/screens/status.webp" alt="Statusseite der Website" width="100%"></p>

## Was er meldet

| Zustand | Bedeutung |
|---|---|
| 🟢 Alle Systeme laufen | Website, Bot und Schnittstelle antworten |
| 🟡 Startet gerade | Der Bot fährt hoch, etwa nach einem Update |
| 🔴 Störung | Mehrere Prüfungen nacheinander sind fehlgeschlagen |

Eine einzelne fehlgeschlagene Prüfung löst keinen Alarm aus. Standard sind drei Fehlversuche im Abstand von 30 Sekunden.

## Befehle

| Befehl | Wirkung |
|---|---|
| `/status` | Prüft sofort und stellt das Panel neu nach unten |
| `/history hours:24` | Erreichbarkeit und Antwortzeit als Grafik, bis 168 Stunden |
| `/maintenance enabled:true reason:…` | Meldet Wartung und unterdrückt Alarme |

Alle Texte des Statusbots sind englisch.

## Verbindung zur Website

Die Seite [`/status`](https://cloudtix.vercel.app/status) liest ihre Daten von diesem Dienst. Dafür braucht Vercel `STATUS_BOT_URL` und `STATUS_BOT_TLS_CA_CERT`.

Für die reine Überwachung ist kein Discord-Token nötig.

## Einrichten

- [Anleitung für den zweiten Infynix-Server](../hosting/infynix-status/README.md)
- [Alle Variablen](ENV.md)
