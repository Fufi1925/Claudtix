<p align="center"><img src="../assets/banner/schluessel.svg" alt="Schlüssel &amp; Migration" width="100%"></p>

# Schlüssel & Migration

CloudTIX trennt seine Geheimnisse nach Aufgabe. Wird eines bekannt, sind die anderen nicht betroffen.

## Einen Schlüssel erzeugen

```bash
openssl rand -hex 32
```

Jeder Schlüssel muss eigenständig, zufällig und mindestens 32 Zeichen lang sein. Kurze, wiederholte oder bekannte Platzhalter lehnt CloudTIX ab.

## Welche Schlüssel es gibt

| Name | Wo | Wofür |
|---|---|---|
| `DASHBOARD_API_KEY` | Bot + Website | Zugang der Website zur Bot-Schnittstelle |
| `INTERNAL_ACTOR_SECRET` | Bot + Website | Signatur jeder einzelnen Aktion |
| `NEXTAUTH_SECRET` | Website | Sitzungen |
| `VERIFICATION_OAUTH_SECRET` | Website | Ablauf der Verifizierung |
| `OAUTH_TOKEN_SECRET` | Bot | Gespeicherte Discord-Freigaben |
| `CUSTOM_BOT_ENCRYPTION_KEY` | Bot | Tokens eigener Bots |
| `BACKUP_SIGNING_KEY` | Bot | Echtheit der Sicherungen |
| `MAINTENANCE_CONFIRM_SECRET` | Bot | Bestätigte Wartungsaktionen |
| `OWNER_LOUCKUP_TOTP_SECRET` | Bot | Authenticator-Code der Owner (Base32) |
| `LOUCKUP_SECRET_KEY` | Louckup | Sitzungen und Tokens des Bereichs |

Fehlt ein Schlüssel, sperrt CloudTIX genau die Funktion, die ihn braucht.

## Einen Schlüssel wechseln

Bei Schlüsseln, die gespeicherte Daten verschlüsseln, muss der alte Wert vorübergehend lesbar bleiben:

1. Den alten Schlüssel sicher aufbewahren.
2. Den neuen Schlüssel setzen.
3. Den alten in die passende Liste eintragen. Erlaubt ist eine JSON-Liste mit höchstens vier Werten:
   `CUSTOM_BOT_LEGACY_KEYS`, `OAUTH_TOKEN_LEGACY_KEYS`, `LOUCKUP_LEGACY_KEYS` oder `BACKUP_LEGACY_KEYS`.
4. Prüfen, ob alte Daten lesbar sind. Neue werden nur noch mit dem neuen Schlüssel gespeichert.
5. Den alten Schlüssel erst entfernen, wenn alles neu verschlüsselt ist.

`DASHBOARD_API_KEY` und `INTERNAL_ACTOR_SECRET` gibt es doppelt. Ändere sie auf Infynix und Vercel gemeinsam, starte den Bot neu und rolle die Website neu aus.

## Wenn ein Schlüssel bekannt geworden ist

1. **Zuerst sperren oder ersetzen.** Ein gelöschter Schlüssel im Git-Verlauf ist weiter gültig.
2. Danach die Stelle bereinigen, an der er stand.
3. Prüfen, ob er benutzt wurde.

## Wer ist Owner?

`OWNER_IDS` nennt die echten Betreiber. `MAINTENANCE_OWNER_IDS` und `SELF_TEST_OWNER_IDS` sind engere Teilmengen davon. Team-Rollen im Dashboard machen niemanden zum Owner.

## Lokale Entwicklung ohne Schlüssel

Das geht nur mit `CLOUDTIX_ENV=development`, `ALLOW_KEYLESS_API=true` und einer Schnittstelle, die ausschließlich auf dem eigenen Rechner erreichbar ist.
