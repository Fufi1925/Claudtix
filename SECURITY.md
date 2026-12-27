<p align="center"><img src="docs/assets/banner/sicherheit.svg" alt="Sicherheit" width="100%"></p>

# Security & Architecture Notes

> **Eine Lücke gefunden?** Bitte nicht öffentlich melden. Der richtige Weg steht in [.github/SECURITY.md](.github/SECURITY.md).

Diese Seite erklärt, wie Anmeldung, Rechte und Schutzschichten in CloudTIX zusammenspielen.

<p align="center"><img src="docs/assets/grafik/anfrage.svg" alt="Speichern, Proxy prüft, Signieren, Bot prüft erneut" width="100%"></p>

## Wer darf was?

| Frage | Prüfung | Ort |
|---|---|---|
| Ist jemand angemeldet? | Sitzung über Discord | `dashboard/middleware.ts` |
| Darf die Person diesen Server verwalten? | Discord-Rechte, frisch abgefragt oder kurz zwischengespeichert | `dashboard/lib/guild-auth.ts` |
| Hat sie eine Team-Rolle? | Rollen und einzelne Berechtigungen | `bot/utils/dashboard_roles.py` |
| Ist die Person Owner? | `OWNER_IDS` | Website und Bot |
| Darf die Website den Bot ansprechen? | API-Schlüssel und Signatur | `bot/api/trusted_actor.py` |

## Der Proxy

Der Browser erreicht den Bot nur über `/api/bot/…`. Der Proxy

- lehnt mehrdeutige Adressen ab, bevor er Rechte prüft (`dashboard/lib/bff-path.ts`),
- prüft Sitzung, Dashboard-Sperren und Berechtigung für jede einzelne Anfrage,
- setzt die handelnde Person immer aus der Sitzung, nie aus dem Browser,
- hängt den API-Schlüssel erst auf dem Server an.

Alles mit `NEXT_PUBLIC_` ist im Browser lesbar. Schlüssel dürfen deshalb nie so heißen.

## Der Bot prüft noch einmal

Jede Änderung trägt eine Signatur über Nutzer, Methode, Pfad und Inhalt. Sie gilt 30 Sekunden und nur einmal. Ein gestohlener API-Schlüssel allein genügt für Änderungen nicht.

Besonders sensible Bereiche prüft der Bot zusätzlich selbst. Die Premium-Verwaltung verlangt zum Beispiel die Berechtigung `premium.manage` ohne Serverbegrenzung.

## Admin-Bereich

- Ein Reiter ohne eingetragene Berechtigung ist unsichtbar.
- Ein versteckter Reiter ersetzt keine Prüfung. Proxy und Bot entscheiden selbst.
- Komplette Sicherungen, der Owner-Lookup und Wartungsaktionen brauchen einen frischen Code aus der Authenticator-App.

## Firewall

`bot/utils/firewall.py` sitzt vor den Routen und wird im Admin-Bereich gesteuert. Neue Regeln beobachten zuerst nur. Jede Sperre hat Grund und Zeitpunkt und lässt sich zurücknehmen. Wer gesperrt ist, sieht nicht, welche Regel gegriffen hat.

## Verifizierung

Domain, Browserprüfung und Besucheradresse sind an die konfigurierte Website gebunden. Auf Vercel zählt nur die von Vercel gesetzte Adresse, keine frei wählbaren Kopfzeilen. Mehr dazu unter [Verifizierung](docs/funktionen/verifizierung.md).

## Getrennte Bereiche

- **Eigene Bots** laufen in eigenen Prozessen, sehen nur ihren Server und erhalten keine Dashboard- oder Backup-Schlüssel.
- **[Louckup](louckup/README.md)** hat eigene Anmeldung, Datenbank und Cookies.
- **Tokens** fremder Bots liegen verschlüsselt in der Datenbank.

## Automatische Prüfungen

Bei jedem Pull Request auf `main` laufen Sicherheitstests, Build, Container-Prüfung und die Suche nach bekannten Schwachstellen in Paketen (`.github/workflows/security.yml`).

Für `CVE-2026-137940` in Pillow gibt es noch keine korrigierte Version (Stand 27.12.2026). Die betroffene Funktion `ImageMath` nutzt CloudTIX nicht, und die Prüfung schlägt an, falls sie im Code auftaucht.

## Bekannte offene Punkte

1. Die Website sendet noch keine `Content-Security-Policy` und keine weiteren Schutz-Kopfzeilen.
2. Die automatische Prüfung läuft bei Pull Requests, nicht bei direkten Pushes auf `main`.

Schwachstellen veröffentlichen wir erst, wenn sie behoben und ausgerollt sind.

Schlüssel anlegen und wechseln: [Schlüssel & Migration](docs/betrieb/schluessel.md).
