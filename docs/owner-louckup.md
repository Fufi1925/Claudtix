# Owner Louckup

The new admin tab and `/dashboard/admin/louckup` are separate from the existing
`/louckup` application and the existing user lookup tab.

## Configuration

- Set `OWNER_IDS` on both the dashboard and bot services. Only these IDs are
  accepted; `ADMIN_IDS`, application owners and dashboard team roles do not qualify.
- Set `OWNER_LOUCKUP_TOTP_SECRET` on the **bot service only**. Use a random
  20-byte Base32 secret. Never commit it or use a `NEXT_PUBLIC_` variable.
- Add that same secret to an authenticator app: SHA1, six digits, 30 seconds.
  The validator allows one adjacent time step for clock drift and rejects replays.
- The dashboard uses its existing server-only `DASHBOARD_API_KEY` to contact
  the bot. Without either required key, access fails closed.
- `NEXTAUTH_URL` must point to the public dashboard URL. The 2FA origin check
  uses this address behind the bot's reverse proxy, rather than the internal
  localhost hop. Forwarded headers cannot override the trusted origin.

Successful 2FA creates a ten-minute grant. Its hash is stored in the existing
database directory; the browser holds the grant in a Secure/HttpOnly/SameSite
cookie in production. It is bound to the owner ID and the specific NextAuth login.
Changing the TOTP secret invalidates all existing grants. Five failed attempts
block the owner for five minutes. Codes, secrets and lookup results are not logged.

## Data

The view combines public Discord profile information, cached shared bot servers,
bot ban state, dashboard sign-in counts and the latest authorized OAuth snapshot,
including connected accounts and the user's own guild membership details.
The shared-server list explicitly reports its cache limitations. OAuth guild lists
include servers without the bot, but describe the membership at the capture time.

Dashboard login and OAuth verification request `identify connections guilds
guilds.members.read` by default. Configured owners can manage this selection in
**Dashboard settings** (`/dashboard/admin/dashboard-settings`). `identify` and
`guilds` are required for sign-in and server access; `connections` and
`guilds.members.read` can be disabled. The selection is stored in
`db/dashboard_settings.db` and read at each new authorization. Request parameters
cannot override it. If the policy service is unavailable, new authorizations stop
instead of silently requesting default permissions. Collection is limited to
the selected, granted scopes even if Discord returns earlier, broader grants.
Optional `guilds.join` retains its existing Premium and owner-consent gates.
Discord must authorize these scopes; earlier authorizations cannot supply the
new data retroactively.

The same owner-only tab can revoke sessions for a single Discord ID or everyone,
including the acting owner, across all devices. A persistent global cutoff and
existing per-user cutoffs are checked by middleware and server session handling;
their caches expire after 15 seconds. New sign-ins after the cutoff work normally.
Saving the scope selection does not sign anyone out or revoke Discord grants;
owners can use the logout controls to require a new authorization.

The expanded consent version invalidates all earlier dashboard sessions once,
including middleware and server/API access. Fresh complete authorizations carry
the new version and survive subsequent deployments. Browser sessions check for
revocation every minute and on focus.

The bot collects additional data in the background with a two-minute deadline,
two concurrent membership requests per job, bounded retries and pagination.
Incomplete retrieval is labelled explicitly. No passwords, private messages,
email addresses or OAuth credentials are retained in this feature. A bearer
token is forwarded only over the internal, API-key-protected server endpoint and
lives temporarily in task memory; it is never included in stored snapshots,
lookup responses, logs or exports. Older jobs cannot overwrite a newer consent
or recreate an erased account. Jobs are cancelled during shutdown.

Snapshots expire after 30 days, access logs after 90 days. The API runs a cleanup
worker every minute and also deletes expired records on access. Account export
includes the snapshot; account erasure removes it and related grants/audit data.

## Checks

From `bot`: `python tests/test_owner_louckup.py` and
`python tests/test_dashboard_settings.py`.

From `dashboard`: `node --test tests/owner-louckup.test.cjs tests/dashboard-settings.test.cjs`,
`node node_modules/typescript/bin/tsc --noEmit` and `npm run build`.

## Neuer Login und Recherche-Arbeitsplatz

Der Admin-Navigationspunkt öffnet jetzt `/dashboard/admin/louckup` als eigene
Seite. Ohne gültige Zusatzfreigabe wird auf
`/dashboard/admin/louckup/login` weitergeleitet. Diese separate Login-Seite
zeigt die bereits bestätigte Discord-Anmeldung und ein großes Feld für den
sechsstelligen Authenticator-Code. Einfügen, Tastatureingabe, verständliche
Fehlermeldungen und eine Warteanzeige bei zu vielen Fehlversuchen sind möglich.
Nach erfolgreicher Prüfung führt die Seite automatisch zur Recherche weiter.
Alte Links auf `/dashboard/admin#louckup` führen ebenfalls zur eigenen Seite.
Die pausierte Anwendung unter `/louckup` und der bisherige allgemeine
Nutzer-Suchtab wurden nicht überarbeitet.

Die bestehende Owner-Prüfung, Origin-Prüfung, Sitzungsbindung, HttpOnly-
Cookie, zehnminütige Freigabe, Replay-Sperre und Fehlversuchssperre bleiben
bestehen. Beide Seiten prüfen die Owner-ID serverseitig. Der Arbeitsplatz
prüft den Zugang über die bestehende Status-API regelmäßig und beim
Zurückkehren in das Browserfenster. Bei Ablauf oder fehlgeschlagener
Zugriffsprüfung werden Ergebnisse entfernt. Sperren beendet auch eine laufende
Suche; eine fehlgeschlagene Sperranfrage wird nicht als erfolgreicher Abschluss
angezeigt. Ergebnisdaten, eingegebene IDs und Codes werden nicht in
LocalStorage oder einer neuen Browser-Historie gespeichert.

Die Oberfläche bleibt schwarz mit dem vorhandenen Punkte-Hintergrund und
verwendet die persönliche Admin-Akzentfarbe (standardmäßig Weiß, optional
Orange). Die vorhandene Admin-Navigation steht mit kompakten Owner-Zielen
auch auf der eigenen Seite bereit. Auf Mobilgeräten werden Eingabe und
Suchbutton untereinander, Kennzahlen in zwei Spalten und Detailkarten in
voller Breite dargestellt.

### Ergebnisansichten

- **Überblick:** Discord-ID mit Kopierfunktion, Profil-Link, Nutzer-/Anzeigename,
  Kontoart, Erstellungsdatum, Discriminator, öffentliche Flags und Badges,
  Banner, Profilfarbe, Avatar-Dekoration und deren SKU sowie ein ausdrücklich
  öffentlich aktivierter Server-Tag. Ein aus der ID berechneter Zeitstempel
  wird als solcher benannt und bestätigt allein keine Kontoexistenz. Daneben
  stehen vorhandene Bot-Sperre und Dashboard-Anmeldezähler.
- **Server:** Vereinigung von Bot-Cache und freigegebener OAuth-Serverliste
  ohne doppelte Server-IDs. Filter für Name, ID, Nickname und Datenquelle;
  zwölf Einträge pro Seite. Details zeigen verfügbare Nicknames und
  Anzeigenamen, Beitritts-/Boostdatum, Timeout, ausstehende Mitgliedschaft,
  höchste Rolle, Rollen-IDs/-Namen/-Farben/-Positionen, verwaltete Rollen,
  Berechtigungswert und aktive Berechtigungen sowie bekannte Server-
  Metadaten (Icon, Inhaber-ID, Erstellungszeit, Mitglieder-/Kanal-/Rollenzahl).
  Zusätzliche OAuth-Informationen wie Sprachbeschränkungen, Mitgliedschafts-
  Flags und Avatar-ID bleiben sichtbar. Bot-Cache und älterer OAuth-Stand
  werden unterschieden; fehlende aktuelle Werte werden nicht durch alte
  Snapshot-Werte als aktuelle Bot-Daten ausgegeben.
- **Konten & Quellen:** Alle bereits freigegebenen Kontoverknüpfungen mit
  den bisherigen Freigabeeinstellungen. Öffentliche Links für unterstützte
  Anbieter (GitHub, Twitch, Steam, YouTube, Reddit) werden nur aus vorhandenen
  Verknüpfungen erzeugt. Hinzu kommen begrenzte öffentliche GitHub-Daten und
  ein ausdrücklich manueller Suchmaschinen-Link für die exakte Discord-ID.
- **Datenstand:** Abrufzeit, Herkunft, Cache-Grenzen, OAuth-Freigaben,
  Hintergrundabrufstatus, Vollständigkeit, Snapshot-Ablauf und die bestehenden
  freigegebenen Profilfelder. Fehlende Daten sind kein Beleg für fehlende
  Konten oder Mitgliedschaften.

### Öffentliche GitHub-Quelle

Nur eine von Discord bestätigte (`verified=true`) und öffentlich sichtbare
(`visibility=1`) GitHub-Verknüpfung in einem aktuellen, freigegebenen
OAuth-Snapshot wird automatisch abgefragt. Kontonamen werden strikt geprüft;
es findet keine Suche nach ähnlichen Namen statt. Die von GitHub gelieferte
Konto-ID muss exakt zur Discord-Verknüpfung passen. Angezeigt werden nur
öffentlicher Name, Login, Bio, Unternehmen/Organisation, Erstellungs- und
Aktualisierungszeit sowie Zähler für öffentliche Repositories, Gists,
Follower und gefolgte Konten. Keine E-Mail-Adressen oder privaten Inhalte.

Der Bot benötigt hierfür ausgehenden HTTPS-Zugang zu `api.github.com`.
Es werden keine zusätzlichen API-Schlüssel, OAuth-Scopes oder Tokens
benötigt. Maximal vier Konten werden mit zwei parallelen Anfragen und
kurzen Timeouts abgerufen; es gibt keine unbeschränkten Wiederholungen.
Nicht erreichbar, nicht gefunden, Rate-Limit und abweichende Konto-ID sind
getrennte Ergebniszustände. Die Bot-Suche hat zusätzlich eine Gesamtdauer-
begrenzung. Vor der Rückgabe wird die Zusatzfreigabe erneut geprüft.
GitHub-Ergebnisse werden nicht dauerhaft in der Lookup-Datenbank gespeichert.
Die Datenschutzerklärung beschreibt diesen externen Abruf.

Eine Discord-ID ermöglicht keine vollständige Suche des gesamten Internets
oder eine vollständige Liste aller Discord-Server. Der Bot-Cache kann
Mitglieder übersehen, und OAuth-Snapshots können veraltet oder unvollständig
sein. Weitere externe Seiten werden nur beim Anklicken geöffnet. Es werden
keine Passwörter, Tokens, E-Mails, IP-Adressen, privaten Nachrichten,
privaten GitHub-Inhalte oder ungefilterten Datenbankauszüge angezeigt.

## Durchgeführte Prüfungen der Überarbeitung

Produktionsbuild mit Typprüfung erfolgreich; beide neuen Lookup-Routen sind
im Build enthalten. Zusätzlich separate TypeScript-Prüfung, Python-Syntax-
prüfung der drei geänderten beziehungsweise neuen Backenddateien, Prettier-
Formatierung der neuen Ansichten und git diff --check. Statisch durchgesehen:
Owner-/2FA-Prüfungen, Abbrüche und Ablauf, Datenherkunft, explizite Feld-
Allowlist, öffentliche Quellen und Linkprüfung, SDK-Unterstützung und
responsive CSS-Regeln. Das Tester-Archiv wurde mit
`python tools/freeze_history.py` von 750 auf 751 Einträge ergänzt; alle
bisherigen Einträge mit vollständigen Texten sind unverändert erhalten.
Keine Browser-, Funktions-, Datenbank- oder Live-Tests ausgeführt. Keine
realen Nutzerabfragen, Discord-Aktionen oder GitHub-Profilabfragen ausgelöst.
Der Build meldet weiterhin bestehende img- und Hook-Hinweise anderer
Komponenten. Der Zugriff mit echtem Owner-Konto und Authenticator sowie die
externen Quellen sind hier nicht live geprüft worden.
