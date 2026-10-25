# CloudTIX-Dashboard auf Vercel vorbereiten

**Noch kein Projekt oder Deployment erstellt.** Vor Aktivierung
[FREE_HOSTING_LIMITATIONS.md](FREE_HOSTING_LIMITATIONS.md) lesen: Hobby ist für
persönliche, nicht kommerzielle Nutzung bestimmt. CloudTIX mit Premiumangeboten
ist nicht automatisch dafür geeignet. Kein bezahltes Upgrade wurde bestellt.

1. Vercel öffnen, mit dem berechtigten persönlichen GitHub-Konto verbinden.
   Private persönliche Repositories sind von der Einschränkung privater
   Organisations-Repositories zu unterscheiden; Repo niemals öffentlich machen,
   um einen Tarif zu umgehen.
2. `Fufi1925/Claudtix` importieren. Den Deploy noch nicht freigeben. Gitquelle
   **`kostenlos`** auswählen, **Root Directory `dashboard`**, Framework Next.js,
   Node.js **24.x**, Install Command `npm ci`. Build Command kommt aus
   `dashboard/vercel.json`: `node scripts/vercel-preflight.cjs && npm run build`.
   Kein Dockerfile, `start.sh`, Discord-Token oder Python-Prozess auf Vercel.
3. Das neue Projekt muss ausschließlich **`kostenlos`** verfolgen. In Project
   Settings → Environments → Production → Branch Tracking `kostenlos` speichern.
   Nicht die GitHub-Defaultbranch ändern. `main` und die alte Railway-App bleiben.
4. Automatische Gitdeployments sind in `vercel.json` zunächst **für alle Branches
   aus**. Der Preflight blockiert zusätzlich jede Vercel-Ausführung außerhalb
   `kostenlos` und verlangt `CLOUDTIX_VERCEL_ACTIVATED=1`. Dadurch ist ein bloßer
   Upload dieser Vorbereitung keine Hosting-Aktivierung. Wenn die Importmaske
   sofort einen Build startet, scheitert er vor dem Next-Build kontrolliert.
5. Project Settings → Domains: die **tatsächlich zugewiesene** feste
   `…vercel.app`-Domain ablesen. Es wurde hier keine Domain reserviert und keine
   Beispieladresse als echte CloudTIX-Domain ausgegeben. `VERCEL_URL` einer
   wechselnden Vorschau nicht automatisch zur vertrauenswürdigen OAuth-Origin
   machen.
6. Servervariablen aus [hosting/vercel/.env.example](hosting/vercel/.env.example)
   setzen. `NEXTAUTH_URL=https://<echte-feste-domain>` ohne Callbackpfad;
   `API_BASE_URL=https://<verifiziertes-wispbyte-https>/api/v1`.
   `DASHBOARD_API_KEY` muss exakt mit Python übereinstimmen. Bestehendes
   `NEXTAUTH_SECRET`, Verifikationsschlüssel und Owner-/Admin-IDs erhalten.
   Die Discord-Clientwerte gehören zur bisherigen Hauptapplication. Verify und
   NextAuth unterstützen dieselbe Priorität: UNIVERSITY → MAIN_BOT → DISCORD.
   Vorlage setzt zur Kompatibilität auch `DISCORD_CLIENT_*` auf dieselben Werte.
7. Die Produktionswerte nur dem beabsichtigten Environment geben. Keine echten
   Geheimnisse für fremde PR-Vorschauen oder öffentliche Clientvariablen.
   `TOKEN`, Aiven-URI/CA und private `NEXT_PUBLIC_*`-Werte gehören nicht zu Vercel.
   Änderungen benötigen ein neues Deployment; bestehende Functions übernehmen
   neue Werte nicht rückwirkend.
8. Im Discord Developer Portal → bestehende Hauptapplication → OAuth2 folgende
   Redirects **zusätzlich** registrieren, bevor alte Adressen später entfernt
   werden:

   ```text
   https://<echte-feste-vercel-domain>/api/auth/callback/discord
   https://<echte-feste-vercel-domain>/api/verify/callback
   ```

   Schreibweise und HTTPS müssen exakt passen. Getrennte Louckup-OAuth-
   Application: `https://<echte-feste-vercel-domain>/louckup/auth/callback`
   ebenfalls exakt registrieren (`louckup/louckup_app/main.py`). Der Vercel-Rewrite
   leitet diesen Bereich über HTTPS an Python; eigene Louckup-Sitzungen und
   Ownerbeschränkungen bleiben dort bestehen. Kein offener Adminproxy entsteht.
9. Nach gesonderter Freigabe und geklärten Plattformlimits
   `CLOUDTIX_VERCEL_ACTIVATED=1` setzen. Zunächst ausdrücklich ein Deployment des
   geprüften `kostenlos`-Commits auslösen. Kein Redeploy von `main` verwenden.
   Buildlogs/Health prüfen; Secrets nicht veröffentlichen.
10. `/api/health`, Startseite, unveränderte animierte Bilder und Discord-Login
    testen. Nicht angemeldete private BFF-Routen müssen 401 liefern. Getrennte
    Nutzer/Server, Ownerrechte, Einstellungen, Ticket-/RP-/Premiumansichten,
    Logout, Verify und Backendausfall prüfen. Ein Health-200 beweist keinen
    echten OAuth-/Discord-End-to-End-Test.
11. Optional **erst nach Aktivierung** automatisches Gitdeployment freigeben:

    ```json
    "git": { "deploymentEnabled": { "*": false, "kostenlos": true } }
    ```

    Die offizielle Regel ist: bei mehreren passenden Einträgen gewinnt ein
    `true`. Deshalb bleibt ausschließlich `kostenlos` erlaubt. Zusätzlich im
    Projekt Ignored Build Step einen branchfesten Check hinterlegen, zum Beispiel
    `test "$VERCEL_GIT_COMMIT_REF" != "kostenlos"` (Exit 0 ignoriert, Exit 1 baut),
    damit auch `main`, dessen Dateien diese Konfiguration nicht enthalten,
    keine Vorschau baut. Production Branch Tracking bleibt `kostenlos`.
    Prüfen, dass ein anderer Branch tatsächlich übersprungen wird; sonst Git-
    Integration getrennt lassen und den unterstützten manuellen Git-Deployweg
    mit exakt ausgewähltem Commit nutzen. Kein automatischer Deployhook erstellt.

## Was trotz erfolgreichem Build zu prüfen bleibt

- Vercel Function-Uploads unterliegen dem dokumentierten 4,5-MB-Requestlimit.
  CloudTIX kann größere ZIP-/Audioimporte benötigen. Das wurde nicht durch ein
  kleineres Produktlimit versteckt. Große Downloads werden weiterhin gestreamt,
  aber ein lokaler Next-Stream ist noch kein Nachweis des Vercel-Verhaltens.
  Für volle Funktionalität braucht es einen separat geprüften autorisierten
  Großdateiweg oder einen geeigneten dauerhaft laufenden BFF-Host.
- Vercel unterstützt keine dauerhaften Discord-/Lavalink-Gateway-Verbindungen in
  dieser Anwendung; diese bleiben bei Python beziehungsweise dem vorhandenen
  externen Musikserver. Kein lokaler Function-Dateispeicher ist autoritativ.
- Die bisherigen Domainlinks in Defaults bleiben für Railway erhalten.
  Canonical/OAuth/Verifikationspfade verwenden die explizite `NEXTAUTH_URL`.
- Rollback: Vercel-Projekt beziehungsweise Gitintegration stoppen, bestehenden
  Host nach separater Freigabe wieder verwenden; niemals neue Aiven-Daten mit
  einem alten Snapshot überschreiben und niemals zwei identische Bots starten.

Quellen, geprüft am 24.10.2026:
[Monorepos](https://vercel.com/docs/monorepos),
[Environment variables](https://vercel.com/docs/environment-variables),
[Git/Production Branch](https://vercel.com/docs/git),
[Gitdeployment-Steuerung](https://vercel.com/docs/project-configuration/git-configuration),
[Hobby](https://vercel.com/docs/plans/hobby),
[Function-Limits](https://vercel.com/docs/functions/limitations).
