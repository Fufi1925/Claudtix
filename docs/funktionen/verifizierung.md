<p align="center"><img src="../assets/banner/verifizierung.svg" alt="Verifizierung" width="100%"></p>

# Verifizierung

Neue Mitglieder melden sich mit Discord an und erhalten erst danach ihre Rolle.

<p align="center"><img src="../assets/grafik/verifizierung.svg" alt="Button, Discord-Login, Zusatzprüfungen, Blacklist und Rolle" width="100%"></p>

## Einrichten

1. **Dashboard → Verifizierung** öffnen und die Rollen auswählen.
2. Banner und Text anpassen. Du kannst ein Bild oder GIF hochladen, verlinken oder das CloudTIX-Banner verwenden.
3. Unter **Sicherheit** die gewünschten Zusatzprüfungen einschalten.
4. Speichern und die Verify-Nachricht senden.

Die Rolle des Bots muss über den vergebenen Rollen stehen.

## Zusatzprüfungen

| Prüfung | Was geschieht | Vom Betreiber benötigt |
|---|---|---|
| Matheaufgabe | Eine kleine Addition | – |
| Bild-CAPTCHA | Fünf Zeichen abtippen | – |
| Browser-Prüfung | Cloudflare Turnstile | Turnstile-Schlüssel |
| Anti-VPN | Verbindung wird bei ProxyCheck geprüft | ProxyCheck-Schlüssel |
| Kontoalter | Mindestalter des Discord-Kontos | – |
| Server-Blacklist | Mitgliedschaft auf gesperrten Servern | – |

Alle Zusatzprüfungen sind zu Beginn ausgeschaltet. Fällt ein Prüfdienst aus, wird keine Rolle vergeben.

Moderatoren können Mitglieder weiterhin von Hand verifizieren.

## Für Betreiber

| Variable | Zweck |
|---|---|
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Browser-Prüfung |
| `PROXYCHECK_API_KEY` | VPN- und Proxy-Erkennung |
| `VERIFY_TRUSTED_IP_HEADER` | Nur für selbst gehostete Websites, nicht für Vercel |

Bei Cloudflare muss unter **Turnstile → Widget → Hostname Management** `cloudtix.vercel.app` freigegeben sein.

| Code | Bedeutung |
|---|---|
| `110200`, `400021` | Die Domain ist nicht freigegeben |
| `110100`, `110110`, `400020`, `400070` | Falsches oder deaktiviertes Widget |
| `200500` | Das Widget konnte nicht geladen werden |

Setze in Produktion niemals Turnstile-Testschlüssel ein.

## User Pull

User Pull holt verifizierte Mitglieder später auf einen Server zurück. Das ist eine eigene Premium-Funktion mit eigener Zustimmung der Mitglieder.
