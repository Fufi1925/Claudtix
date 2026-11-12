# Sicherheit nach Discord OAuth2

Im Server-Dashboard unter **Verifizierung → Sicherheit** lassen sich die
Prüfungen unabhängig aktivieren und speichern. Standardmäßig bleiben die neuen
Schalter aus. Ein bereits konfiguriertes Mindestalter bleibt erhalten.

| Einstellung | Tatsächliche Prüfung |
|---|---|
| Matheaufgabe | Zufällige Addition; die Antwort wird ausschließlich im Backend verglichen. |
| Bild-CAPTCHA | Fünf zufällige Zeichen als PNG; serverseitiger, nicht zwischen Groß-/Kleinschreibung unterscheidender Vergleich. |
| Browser-Prüfung | Cloudflare Turnstile mit serverseitigem Siteverify, Prüfung von Hostname, Action und sitzungsgebundenem cData. |
| Anti-VPN / Anti-Proxy | ProxyCheck prüft die vertrauenswürdig übermittelte öffentliche IP; ein positiver Treffer blockiert. |
| Anti-Alt / Kontoalter | Erstellungsdatum des Discord-Kontos gegen das Mindestalter in Tagen. Das ist keine zuverlässige Erkennung sämtlicher Zweitaccounts. |

## Ablauf

1. Das Mitglied klickt den normalen Verify-Link und autorisiert Discord.
2. Bei aktivierten Web-Prüfungen öffnet sich `/verify/<guildId>/security`.
   Die Seite zeigt ausschließlich die aktivierten Aufgaben. Bei Anti-VPN ohne
   andere Aufgaben startet der Button die automatische Verbindungsprüfung.
3. Nach erfolgreichem Absenden prüft der Bot alle Antworten und Dienst-Ergebnisse.
   Ein fehlender, abgelaufener oder negativer Nachweis vergibt keine Rollen.
4. Bei aktiver Server-Blacklist wird die Mitgliedschaftsliste nach den Aufgaben
   nochmals mit der Refresh-Freigabe von Discord abgerufen. Danach gelten wie
   bisher Mitgliedschaft, Blacklist, Mindestalter, Rollen-Hierarchie und die
   laufende Blacklist-Nachprüfung.
5. Erst danach werden die Rollen vergeben und die normale Ergebnisseite gezeigt.

Ohne aktivierte Web-Prüfungen läuft OAuth wie bisher direkt in die bestehenden
Blacklist- und Kontoalter-Prüfungen. Manuelle Verifizierung durch berechtigte
Moderatoren bleibt eine bewusste administrative Ausnahme. Alte automatische
Discord-Button-/CAPTCHA-Ansichten können den Web-Ablauf nicht umgehen.

## Betreiber-Konfiguration

Mathe und Bild-CAPTCHA benötigen keine neuen Schlüssel. Für die anderen Dienste
müssen vor dem Einschalten folgende Variablen vorhanden sein:

| Variable | Service | Verwendung |
|---|---|---|
| `TURNSTILE_SITE_KEY` | Hauptbot | Öffentlicher Sitekey eines Cloudflare-Turnstile-Widgets für die Website-Domain. |
| `TURNSTILE_SECRET_KEY` | Hauptbot | Geheimer Siteverify-Schlüssel. Wird nie an den Browser ausgegeben. |
| `PROXYCHECK_API_KEY` | Hauptbot | ProxyCheck-Zugang für VPN-/Proxy-Erkennung. |
| `VERIFY_TRUSTED_IP_HEADER` | Nur selbst gehostete Website | Expliziter Header eines vertrauenswürdigen Proxys. Auf Vercel nicht erforderlich; dort gilt der von Vercel überschriebene `x-vercel-forwarded-for`. Am Bot wird kein IP-Header benötigt. |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | Hauptbot und Dashboard | Bereits für OAuth erforderlich; auch für den frischen Blacklist-Abruf nach Web-Aufgaben. |
| `OAUTH_TOKEN_SECRET` oder `DASHBOARD_API_KEY` | Hauptbot | Vorhandener Verschlüsselungsschlüssel für die kurzlebige OAuth-Freigabe. |

**IP-Vertrauensgrenze:** Der Origin darf den konfigurierten IP-Header nicht
unverändert von direkten Clients übernehmen. Ein vertrauenswürdiger Proxy muss
ihn überschreiben und der Origin entsprechend geschützt sein. Headerketten mit
mehreren IPs, unbekannte/private IPs und fehlende Adressen werden nicht geraten
oder ungeprüft akzeptiert. Der konkrete Header hängt vom Hosting-Proxy ab und
wird deshalb nicht automatisch aus `X-Forwarded-For` gewählt.

Auf Vercel verwendet Verify dieselbe IP-Vertrauensgrenze wie Firewall und
Besucherkarte. Alte Werte wie `cf-connecting-ip` überschreiben dort nicht den
Vercel-Header. Außerhalb Vercels bleibt ein explizit konfigurierter, vom eigenen
Proxy überschriebener Header erforderlich; andere Forwarded-Header werden
nicht geraten. Die Website überträgt die geprüfte IP im authentifizierten und
körpergebunden signierten Dienstaufruf an den Bot. Eine fehlende öffentliche
Adresse verhindert eine Anti-VPN-Sitzung mit `security_ip_unavailable`.
IPv6-Schreibweisen werden vor der Sitzungsbindung normalisiert.

Die API meldet die Einrichtung im Dashboard. Fehlende Dienst-Schlüssel verhindern
das Einschalten des jeweiligen Schalters. Ein späterer Ausfall, ein ausgeschöpftes
Provider-Limit oder eine ungültige Antwort blockiert die Prüfung weiterhin und
vergibt keine Rollen. Alle Website-/Dashboard-URLs müssen dieselbe öffentliche
Domain verwenden, die im Turnstile-Widget freigegeben ist.

## Domainwechsel und Cloudflare-Verbindungsfehler

Verify-Buttons, Verify-DMs, Banner-/Datenschutzlinks des Verify-Moduls und
Turnstile verwenden die OAuth-Website aus `NEXTAUTH_URL` vor einer getrennten
`DASHBOARD_URL`. Die Website überträgt zusätzlich ihre konfigurierte Origin im
signierten OAuth-Abschluss. Die erwartete Origin wird in der verschlüsselten
Challenge-Nutzlast festgehalten; Hostname, Action und cData werden weiterhin auf
dem Bot geprüft. Browser-JSON, Host-Header und generische Forwarded-Header können
diesen Wert nicht bestimmen. Ein Origin-Wechsel während der Sitzung erfordert
einen Neustart. Alias-Aufrufe von `/api/verify/start` wechseln vor dem Setzen des
State-Cookies zur kanonischen Website, damit Discord das Cookie am Callback-Host
wieder vorfindet.

Im bestehenden **Cloudflare → Turnstile → Widget → Settings → Hostname Management**
muss `cloudtix.vercel.app` als Hostname freigegeben sein, ohne `https://`, Port oder
Pfad. Die Freigabe ist eine Cloudflare-Kontoeinstellung und wird durch einen
Git-Push nicht verändert. Bestehende Site-/Secret-Schlüssel behalten; keine
Testschlüssel in Produktion einsetzen. Ein Backend-Tunnel ist eine separate
Transportverbindung und ersetzt diese Hostname-Freigabe nicht.

Die Oberfläche unterscheidet jetzt:

- `110200` / `400021`: nicht freigegebene beziehungsweise unpassende Domain.
- `110100` / `110110` / `400020` / `400070`: falsches oder deaktiviertes Widget.
- `200500`: Turnstile-Frame konnte nicht geladen werden; Verbindung prüfen und
  die Browserprüfung gezielt neu laden.

Transiente Widget-Fehler können ohne Neustart der gesamten Seite erneut geprüft
werden. Nur wenn schon das Cloudflare-Skript fehlt, lädt der Retry die Seite
neu. Alte Widget-Callbacks entsperren ein neues Widget nicht; Ablauf und ein
Absendeversuch entfernen den alten Browsernachweis. Provider-/Domainfehler,
fehlende IP, VPN-Treffer oder eine geänderte Sicherheitsregel geben keine Rollen
frei. Die Fehler- und Ergebnisseiten sind deutsch/englisch.

Offizielle Referenzen:
[Cloudflare Hostname Management](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/),
[Cloudflare Fehlercodes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/),
[Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)
und [Vercel Request Headers](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for).

## Prüfung und Auslieferung

`bot/tests/test_verification_security.py` nutzt echte temporäre SQLite-Sitzungen,
Verschlüsselung und synthetische Provider-Antworten. Geprüft werden kombinierter
Browser-/VPN-Erfolg, Einzelverwendung, parallele Übermittlungen, Domain/Action/
cData, IP-/Origin-Wechsel, IPv6, ausbleibende IP und die unveränderte Matheprüfung.
`dashboard/tests/verification-security.test.cjs` prüft echte Route-Handler,
OAuth-State/Cookies, Alias-Wechsel und die vom Server bestimmten IP-/Originwerte.
`tools/check_verify_security.cjs` prüft echte React-Komponenten mit nachgebildetem
Cloudflare-SDK und Challenge-API in Chromium. Keine echten Discord-Autorisierungen,
Rollenänderungen, Produktionsdatenbankzugriffe, Fotos oder HTML-Exporte.

Für Infynix muss zusätzlich die neue bereitgestellte `start.py` auf dem Hauptbot
installiert werden: Bot stoppen, nur `/home/container/start.py` ersetzen,
`MAIN_FILE=start.py`, Variablen, TLS, Register und Datenbanken beibehalten,
Bot starten. Der fest gepinnte alte Starter lädt diese Quelländerungen nicht
von allein. Die Paket-Allowlist enthält jetzt auch `utils/verification_security.py`.
Eine echte Freigabe im Cloudflare-Konto und ein vollständiger OAuth-Lauf mit
einem echten Nutzer können durch die lokalen synthetischen Tests nicht bestätigt
werden.

Benötigte ausgehende Domains: `discord.com`, `proxycheck.io` und
`challenges.cloudflare.com`. Der Browser lädt das Turnstile-Skript nur bei
aktivierter Browser-Prüfung. Bei künftig eingeführter CSP müssen Skript und Frame
von `https://challenges.cloudflare.com` erlaubt sein.

## Sitzungen und Datenschutz

- OAuth-State wird zusätzlich an ein HttpOnly-/SameSite-Cookie im startenden
  Browser gebunden. Das ersetzt keine bestehende Dashboard-Anmeldung.
- Der zufällige Challenge-Schlüssel liegt ausschließlich in einem HttpOnly-Cookie,
  nicht in URLs, Local Storage oder Client-Props. POST verlangt die echte Website-Origin.
- Authentifizierte API-Aufrufe verbinden die Sitzung mit Discord-Konto und Server.
  Prüfantworten oder ein vom Browser gesendetes Erfolgsflag geben keine Rollen frei.
- SQLite speichert die ausstehende OAuth-Nutzlast verschlüsselt, ohne Access-Token
  und ohne rohe IP-Adresse. Antworten sind gehasht; für Anti-VPN wird eine
  schlüsselgebundene IP-Bindung verglichen.
- Sitzungen verfallen nach zehn Minuten. Erfolgreiche und terminal gescheiterte
  Sitzungen werden gelöscht. Die normale Bot-Bereinigung entfernt abgelaufene
  Datensätze etwa einmal pro Minute; bei gestopptem Bot spätestens beim nächsten
  Zugriff beziehungsweise Start der Bereinigung.
- Maximal fünf Eingabeversuche pro Sitzung und fünf neue Sitzungen pro Konto und
  Server in zehn Minuten. Ein neuer OAuth-Vorgang ersetzt die frühere offene Sitzung.
- Eine atomare SQLite-Sperre verhindert parallele Abschlüsse; die Sitzung wird vor
  Rollenvergabe einmalig verbraucht. Bei Regeln- oder IP-Wechsel ist ein Neustart
  der Prüfung erforderlich. Nach einem Verbindungsabbruch während der abschließenden
  Rollenvergabe kann ein erneuter OAuth-Vorgang erforderlich sein.
- Cloudflare erhält die für Turnstile nötigen Browser-/Verbindungsdaten. ProxyCheck
  erhält die IP nur bei aktivierter Anti-VPN-Prüfung. Die Datenschutzseite und die
  Challenge-Seite weisen darauf hin. Die bisherige dauerhafte verschlüsselte
  Freigabe für aktive Blacklist-Nachprüfung oder User Pull bleibt separat bestehen.

Die Bild-CAPTCHA und Matheaufgabe sind einfache Hürden; anspruchsvollere
Browser-Bot-Erkennung übernimmt die optional aktivierbare Turnstile-Prüfung.
