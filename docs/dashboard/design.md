<p align="center"><img src="../assets/banner/design.svg" alt="Design &amp; Sprache" width="100%"></p>

# Design & Sprache

## Gestaltung

Das Dashboard wirkt ruhig, präzise und freundlich: Graphitflächen, dezente Linien und klare Abstände. Schrift ist Geist, Zahlen stehen in Geist Mono.

| Regel | Umsetzung |
|---|---|
| Nutzer-Dashboard | Neue Regeln nur unter `ct-user-dashboard` oder `data-user-dashboard="true"` |
| Admin-Bereich | Eigenes Design-System, siehe unten |
| Öffentliche Website | Eigene Gestaltung, nicht mitändern |
| Bedienelemente | Mindestens 44 Pixel hoch, sichtbarer Fokus, per Tastatur erreichbar |
| Kennzahlen | Nur echte Daten, keine erfundenen Verläufe |
| Banner | Schwarz, Grau und Weiß mit bewegten Wolken |

Gestaltungsmethode: [unslop](https://github.com/heydamir/unslop/tree/main/skills/unslop) von Damir Sokolovsky (@heydamir), Lizenz CC BY 4.0.

Frühere Stände liegen auf GitHub in den Branches `backup/user-dashboard-before-…`. Diese Branches bitte nicht löschen oder verschieben.

## Hell und dunkel

Der Schalter mit Sonne und Mond gilt für Website und Dashboard. Die Auswahl bleibt im Browser gespeichert. Helle Farben stehen in `dashboard/app/theme-palette.css`, ältere Komponenten ergänzt `dashboard/postcss/light-theme.cjs` beim Build.

Discord-Vorschauen bleiben dunkel, damit Farben wie in Discord aussehen.

## Neue Startseite (Test)

Unter [`/new-homepage-2027`](https://cloudtix.vercel.app/new-homepage-2027) steht die neue Startseite zum Ausprobieren. Die normale Startseite bleibt unverändert. Suchmaschinen nehmen die Testseite nicht auf.

- **Dateien:** `components/home/homepage-2027.tsx` und `homepage-2027.module.css`. Die Adresse steht in `lib/home-2027.ts`.
- **Bilder:** Wolken und Tasten liegen unter `public/images/home-2027/`. Von den Tasten gibt es je ein Bild im ausgeschalteten und im eingeschalteten Zustand, breit für den PC und hoch für das Handy. Jeder Schalter blendet nur seinen Ausschnitt um. Beide Bilder müssen deshalb denselben Aufbau haben.
- **Handy-Vorschau, Fragen und Live-Zahlen** kommen aus `new-homepage.tsx` und gelten für beide Startseiten.
- **Farbe:** Schwarz, Grau und Weiß. Nur Cloudys Himmel ist blau.

Zum Übernehmen bindet `app/page.tsx` die Komponente `Homepage2027` ein.

## Homepage mit Glas und Anleitungen (Test)

Auf [`/homepage-glas`](https://cloudtix.vercel.app/homepage-glas) begrüßt dich Cloudy mitten in den Wolken (Variante B). Zum Vergleich öffnest du die bisherige Variante D unter [`/newhomepage.back`](https://cloudtix.vercel.app/newhomepage.back).

Auf beiden Seiten wechselst du mit Sonne und Mond zwischen hellem Tageshimmel und Sternennacht. Schrift, Navigation und Schaltflächen wechseln mit. Der untere Himmel geht in die gemeinsame Fußzeile über. Mit den Pfeilen unter Cloudy probierst du Kopfbedeckungen aus. Das ändert dein Konto nicht.

- Wähle **Tickets** oder **Warteraum**, um die passende Anleitung zu öffnen. Weitere Abschnitte führen zur Verifizierung, zu AutoMod, Schichten und Abmeldungen.
- Suche unter **Befehle finden und kopieren** nach Namen oder Funktion. **Mehr anzeigen** öffnet die restliche Auswahl. Die Suche prüft immer die gesamte Auswahl. Kopiere den Befehl und passe bei Bedarf das Standardpräfix an. Das vollständige Verzeichnis ist verlinkt.
- Die Zahlen und die Befehlsauswahl stammen vom Bot. Ohne Antwort bleiben die Zahlen ausgeblendet. Bei einem Ladefehler kannst du die Befehle erneut abrufen.
- Die Seite nutzt dieselbe Fußzeile wie die Startseite. Die Entwürfe liegen in `dashboard/app/homepage-glas/` und `dashboard/app/newhomepage.back/`, die Adressen in `lib/home-sky.ts`.

## Neue Homepage mit Himmel (Test)

Unter [`/neue-homepage`](https://cloudtix.vercel.app/neue-homepage) steht ein weiterer Entwurf zum Ausprobieren. Die normale Startseite bleibt unverändert. Suchmaschinen nehmen die Testseite nicht auf.

- **Hell und dunkel:** Der Schalter oben im Menü gilt wie überall für Website und Dashboard. Hell zeigt Tag und Abendrosa, dunkel Sternenhimmel und Abendrot. Beide Farbsätze stehen am Anfang von `components/home/homepage-sky.module.css`. Reines Schwarz kommt nicht vor.
- **Dateien:** `components/home/homepage-sky.tsx`, die Adresse steht in `lib/home-sky.ts`.
- **Bilder:** `public/images/home-sky/`, je Modus vier Himmel in zwei Breiten. Geladen wird nur der aktive Modus. Quellen sind dieselben Fotos wie bei der Serverauswahl.
- **Cloudy:** Er sitzt in jeder Szene und reagiert auf Antippen. Der fliegende Cloudy bleibt auf dieser Seite aus.
- **Zahlen** kommen live vom Bot. Ohne Antwort zeigt die Seite keine. Fragen und Antworten stammen aus `new-homepage.tsx`.

Zum Übernehmen bindet `app/page.tsx` die Komponente `HomepageSky` ein.

## Serverseiten unter dem Himmel

Alle Seiten eines Servers liegen unter einem Himmel: nachts dunkel mit Sternen, im hellen Design blau mit Wolken. Karten sind fast schwarz beziehungsweise weiß. Farbe steckt nur in Daten und Zuständen.

- **Seitenleiste:** vier Bereiche mit den häufigsten Seiten, der Rest steht unter **Mehr**. Sie ist zu 16 % durchsichtig. **An** und **Aus** zeigen den gespeicherten Modulstatus. Zuordnung in `lib/workspace-navigation-areas.ts`; neue Gruppen ohne Zuordnung landen unter „Allgemein“.
- **Suche:** am Rechner oben in der Leiste oder mit der Taste `/`, am Handy im Menü.
- **Übersicht:** Begrüßung, offene Tickets, Kennzahlen und Aktivität. Cloudy landet auf dem Platz mit `data-cloudy-seat`. Der Bot erfasst Aktivität je Tag, Art und Befehl, nicht je Modul oder Uhrzeit. Solche Diagramme erst ergänzen, wenn es die Daten gibt.
- **Tabs:** oben Titel, ein Satz und Speichern, darunter die Unterbereiche, dann ruhige Gruppen. Links steht, was eine Einstellung tut, rechts stellst du sie ein.
- **Tickets:** immer ein Bereich offen, Eingaben bleiben beim Wechsel erhalten. Rechts siehst du das Panel wie in Discord.
- **Jail:** aufgebaut wie die Übersicht, mit Begrüßung, Kennzahlen, Liste, Bereitschaft und Verlauf. Dateien: `components/dashboard/jail-workspace.tsx` und `lib/jail.ts`. Antwortet noch ein älterer Bot, zeigt die Seite nur, was er kann.
- **Booster und Einladungs-Log:** Beide bringen ihren Schalter im Himmel selbst mit und bleiben auch ausgeschaltet lesbar. Booster beginnt mit der Nachricht, darunter steigt die Wolke mit den Boosts. Das Einladungs-Log beginnt mit der Übersicht, sobald ein Kanal gewählt ist. Gemeinsam sind nur Vorschau, Bannerwahl und erweiterte Einstellungen in `event-message.tsx`. Cloudys Worte stehen am Platz `data-cloudy-seat`. Prüfung: `CHECK_ONLY=events node tools/check_user_dashboard.cjs`.
- **Honeypot:** fünf Bereiche, jeder beantwortet eine Frage. Die Seite bringt ihren eigenen Schalter mit. Dateien: `components/dashboard/honeypot/` und `lib/honeypot.ts`. Prüfung: `CHECK_ONLY=honeypot node tools/check_user_dashboard.cjs`.
- **Vanity-Rollen:** Das Profil in der Einrichtung bekommt die Rolle, sobald der Statustext zählt. Regeln stehen als Sprechblase und Rolle nebeneinander, alles Seltene unter **Erweiterte Einstellungen**. Dateien: `components/dashboard/vanity/` und `lib/vanity.ts`.
- **Auto-Rollen:** zwei Wege in den Server, jeder mit drei sichtbaren Plätzen. Erst zwei Fragen, danach stehen Rollen und Schalter direkt auf der Seite. Dateien: `components/dashboard/autorole/` und `lib/autorole.ts`.
- **Reaktions-Rollen:** links bauen, rechts ausprobieren. Ein neues Panel entsteht in drei Schritten, die Einrichtung ist derselbe Weg. In der Übersicht sieht jedes Panel aus wie seine Nachricht. Dateien: `components/dashboard/role-panels/` und `lib/role-panels.ts`. Schritte und Grundriss beim Laden stehen in `setup-steps.tsx`. Prüfung für beide: `CHECK_ONLY=roles node tools/check_user_dashboard.cjs`.
- **Anti-Nuke:** Stufe und Maßnahme stehen nebeneinander, darunter Vorfälle und die 14 Bereiche. Ein Bereich klappt auf und zeigt seine Grenze als Satz. Dateien: `components/dashboard/antinuke/`.
- **AutoMod:** beginnt mit den Regeln, jede eine Zeile mit Schalter und Maßnahme. Eigene Wortregeln stehen direkt darunter. Dateien: `components/dashboard/automod/`.
- **Gemeinsam für beide:** vier Schritte beim ersten Besuch, der letzte prüft die Rechte. Seltenes steht unter **Erweiterte Einstellungen**. Bausteine in `protection-parts.tsx`, Daten in `lib/protection.ts`. Prüfung: `CHECK_ONLY=protection node tools/check_user_dashboard.cjs`.
- **Benachrichtigungen:** erst Plattform, dann Creator, dann Kanal. Im Creator sind nur die Ereignisse offen. Fehlende Ereignisse bleiben sichtbar und nennen den Grund. Dateien: `components/dashboard/social/` und `lib/social.ts`. Prüfung für beide: `CHECK_ONLY=social node tools/check_user_dashboard.cjs`.
- **Server-Statistiken:** Jede Zeile heißt wie ihr Kanal in Discord, deshalb braucht die Liste keine zweite Vorschau. Der erste Besuch stellt zwei Fragen, Cloudy begleitet sie vom Platz im Himmel. Seltenes steht unter **Erweiterte Einstellungen**. Dateien: `components/dashboard/server-stats/` und `lib/server-stats.ts`. Prüfung: `CHECK_ONLY=stats node tools/check_user_dashboard.cjs`.
- **Eigener Bot:** ein Schritt nach dem anderen. Am Computer stehen Bot-Vorschau und Aufgabenteilung daneben, am Handy steht darüber nur, welcher Bot für welchen Server eingerichtet wird. Jeder Zustand hat ein Symbol und einen Satz. Die Seite folgt der reduzierten Bewegung des Systems. Dateien: `components/dashboard/custom-bot/` und `lib/custom-bot.ts`. Prüfung: `CHECK_ONLY=custom-bot node tools/check_user_dashboard.cjs`.
- **Einstellungen:** links die Regeln, rechts ein Gespräch in Discord, das sie mit den aktuellen Werten vormacht. Jede Abweichung vom Standard hat ihren eigenen Rückweg, Seltenes steht unter **Erweiterte Einstellungen**. Jede Einstellung muss im Bot etwas bewirken, `bot/tests/test_guild_settings.py` prüft das. Dateien: `components/dashboard/settings/` und `lib/guild-behaviour.ts`.
- **Bot-Design:** Die Bühne mit dem Bot bleibt stehen, daneben wählst du aus. Am Handy sitzt sie als schmale Karte oben. Schriften sind die echten aus Discord (`public/fonts/design/`, SIL-Lizenz), nie Sonderzeichen. Grün heißt: von Discord bestätigt. Ohne Premium oder Recht zeigt die Seite nur die Vorschau, keine gesperrten Felder. Dateien: `components/dashboard/design/`, `lib/guild-design.ts` und `bot/utils/name_style.py`. Prüfung für beide: `CHECK_ONLY=bot-look node tools/check_user_dashboard.cjs`.
- **Botstatus:** Ein Hinweis über den Tabs erscheint nur, wenn der Bot nicht oder langsam erreichbar ist. Status und Server-ID stehen unten auf der Übersicht.
- **Dateien:** `components/dashboard/workspace-sky.css`, Bilder in `public/images/workspace-sky/` (dieselben Fotos wie auf der neuen Homepage mit Himmel). Studio-Server, Admin-Bereich und Website bleiben unberührt.

Der Stand davor ist Commit `605d5772`. Nach Änderungen `node tools/check_user_dashboard.cjs` und `node tools/check_user_sidebar.cjs` ausführen.

## Serverauswahl

`/dashboard/guilds` begrüßt dich passend zur Uhrzeit deines Geräts.

| Zeit | Himmel | Bild in `public/images/dashboard-sky/` |
|---|---|---|
| 5 bis 11 Uhr | Sonnenaufgang | `morning.webp` |
| 11 bis 17 Uhr | Blauer Himmel | `day.webp` |
| 17 bis 22 Uhr | Sonnenuntergang | `evening.webp` |
| 22 bis 5 Uhr | Sternenhimmel | `night.webp` |

- **Lieblingsserver:** Stern auf einer Karte drücken. Der Server steht dann groß oben, mit Mitgliederverlauf der letzten 14 Tage. Ohne Auswahl steht dort dein größter Server. Die Auswahl gilt je Konto in diesem Browser.
- **Karten:** Farben kommen aus dem Serverbanner, sonst aus dem Servericon. Sie bleiben auch im hellen Design dunkel (`data-theme-fixed`).
- **Cloudy:** Auf dem mit `data-cloudy-seat` markierten Platz sitzt der echte Cloudy. Solange der Platz sichtbar ist, fliegt er nicht über Karten. Nachts trägt er dort eine Schlafmütze; der gespeicherte Look bleibt.
- **Coins:** Münzen fliegen nur, wenn der Bot die Abholung bestätigt hat.
- **Dateien:** `server-home.tsx`, `favorite-server.tsx`, `guild-grid.tsx` und `server-home.css` unter `components/dashboard/`, Uhrzeiten in `lib/day-phase.ts`.

Die Himmelsfotos stammen von [Poly Haven](https://polyhaven.com) (CC0): `kloppenheim_06_puresky`, `kloofendal_48d_partly_cloudy_puresky`, `the_sky_is_on_fire` und `rogland_clear_night`. Zugeschnitten und farblich angepasst; das Nachtbild verbindet Wolken und Sternenhimmel aus zwei Aufnahmen.

```bash
node tools/check_server_home.cjs
```

## Kontoseite

`/konto` folgt den Apple Human Interface Guidelines. Am Handy öffnet eine Liste die einzelnen Bereiche, ab 801 Pixeln stehen Liste und Inhalt nebeneinander. Beide Ansichten haben dieselben Funktionen.

| Baustein | Ort |
|---|---|
| Bereiche, Navigation und Adressen | `dashboard/components/account-workspace.tsx` |
| Gruppen, Zeilen, Schalter, Dialog | `dashboard/components/account-ui.tsx` |
| Farben, Abstände, Bewegung | `dashboard/app/konto/account.css` |

- Neue Inhalte als Gruppe mit Zeilen aufbauen, keine Karten in Karten und keine Symbolkacheln
- Farbe nur für Zustände: Grün aktiv, Gelb Hinweis, Rot löschen
- Texte immer als `t("Deutsch", "English")`
- Einstellungen speichern sofort. Schlägt das fehl, gilt wieder die vorherige Auswahl
- Frühere Adressen wie `/konto#aktivitaet` weiter unterstützen

Der Stand vor der Umgestaltung liegt im Branch `backup/konto-before-redesign-3e85381d`.

## Bewegung

Die Animationen laufen auf jeder Seite, jedem Gerät und in jedem Browser. Das gilt auch, wenn das System reduzierte Bewegung verlangt. Für Stylesheets sorgt `dashboard/postcss/desktop-motion.cjs` beim Build, für Komponenten `dashboard/lib/website-motion.ts`. Ausnahme auf Nutzerwunsch: Booster, Einladungs-Log, Vanity-Rollen, Benachrichtigungen, Auto-Rollen, Reaktions-Rollen, Server-Statistiken, Anti-Nuke, AutoMod, Sprachauswahl, Einrichtung, Einstellungen, Bot-Design und beide Seiten für eigene Bots beachten die Systemeinstellung (`dashboard/lib/calm-motion.ts`). In versteckten Browser-Tabs pausiert alles. Pausentasten und Cloudys Einstellung **Animationen** gelten weiter.

Ausnahme sind das Honeypot-Dashboard und `/honeypot/stats`. Sie folgen der Einstellung des Geräts. Im Stylesheet steht dafür direkt vor der Abfrage ein Kommentar mit `system-motion`.

```bash
cd dashboard && npm run build && cd .. && node tools/check_motion.cjs
```

## Navigation

Die Seitenleiste ordnet Module nach Aufgaben. Eine Suche findet auch ähnliche Begriffe, `/` springt ins Suchfeld. Häufig genutzte Seiten lassen sich mit `Alt` + `P` anheften.

Auswahllisten zeigen Rollen und Kanäle in derselben Reihenfolge wie Discord.

## Deutsch und Englisch

Jeder sichtbare Text braucht beide Sprachen.

```bash
python tools/build_dom_translations.py --check
```

Übersetzungen stehen in `locales/`. Regeln, Begriffe und Prüfungen beschreibt [LOCALIZATION.md](../../LOCALIZATION.md). Die Serversprache gilt für alle Texte, die der Bot selbst schreibt. Eigene Texte werden nie übersetzt.

## Einrichtung eines Servers

Öffnet jemand einen Server ohne Sprache, fragt das Dashboard einmal danach. Gefragt wird nur, wer die Sprache ändern darf: „Server verwalten“ oder das Recht für die Einstellungen. Danach geht es direkt zur **Einrichtung**. **Später** merkt sich das Dashboard je Konto.

| Schritt | Pflicht | Speichert |
|---|---|---|
| Sprache | Ja | Serversprache, unter **Erweiterte Einstellungen** auch das Präfix |
| Begrüßung | Nein | Kanal der Willkommensnachricht |
| Startrolle | Nein | Rolle für neue Mitglieder |
| Schutz | Nein | AutoMod gegen Spam, fremde Einladungen und Massen-Erwähnungen |
| Protokoll | Nein | Ein Kanal für alle Einträge außer Reaktionen |
| Tickets | Nein | Panel mit einer Kategorie, wird sofort gesendet |

- **Stand:** Ob ein Schritt fertig ist, sagt das Modul selbst. Der Bot merkt sich nur Übersprungenes und den letzten Schritt, je Server und für alle mit Zugriff.
- **Ansichten:** neuer Server Willkommen, unterbrochene Einrichtung der letzte Schritt, sonst die Übersicht. Dort stehen Sprache und Präfix dauerhaft.
- **Aufbau:** am Computer steht der Weg links, am Tablet darüber, am Handy als schmale Leiste mit Tasten unten. Die Sprachauswahl ist am Handy ein Blatt von unten.
- **Cloudy:** In der Sprachauswahl hält er beide Flaggen und hebt die gewählte. Solange sie offen ist, bleibt der fliegende Cloudy aus. Danach sitzt er auf der Frage und gibt je Schritt einen Hinweis.
- **Bewegung:** Beide Ansichten beachten reduzierte Bewegung des Systems. Gespeichert wird sofort, keine Animation hält den Weg auf.
- **Neuer Schritt:** `SETUP_STEPS` in `bot/utils/guild_locale.py` und `dashboard/lib/guild-setup.ts`, Felder in `setup-steps.tsx`. Nur aufnehmen, was fast jeder Server braucht und sich mit einer Auswahl erledigen lässt.
- **KI-Verbindung:** Modul `setup` liest und ändert Sprache und Präfix, die übrigen Schritte laufen über ihre eigenen Module.
- **Dateien:** `components/dashboard/setup/`. Prüfung: `CHECK_ONLY=setup node tools/check_user_dashboard.cjs`.

## Admin-Bereich

Alle Reiter bestehen aus den Bausteinen in `dashboard/components/dashboard/admin-ui.tsx`. Farben, Abstände und Bewegung stehen ausschließlich in `admin-workspace.css` als `--adm-*`, beide Farbschemata ausdrücklich.

| Thema | Regel |
|---|---|
| Flächen | Eine Ebene. Gruppen trennt eine Linie, keine Karte in der Karte. |
| Farbe | Bedeutet Zustand: in Ordnung, Hinweis, Fehler, Information. Jeder Zustand hat zusätzlich eine Form und einen Text. |
| Tasten | Höchstens eine gefüllte Taste je Ansicht. Aktualisieren ist nie die gefüllte. |
| Endgültiges | Fragt vorher nach und nennt das Ziel. Der Fokus liegt auf Abbrechen. |
| Laden | `useResource` und `Loaded` behandeln Laden, Fehler, leer und veraltet überall gleich. |
| Liste und Einzelansicht | Breit nebeneinander, schmal als Blatt. |
| Bewegung | Kurz und nur als Rückmeldung. |
| Himmel | Nur hinter dem Seitenkopf, nachts dunkel und tagsüber hell. Darunter bleiben alle Flächen einfarbig. Bilder liegen in `public/images/admin-sky/`. |

**Zu erledigen** ist die Startseite. Sie sammelt Hilfe-Fälle mit aktivem Zugriff, Freigaben, Boost-Prüfungen, Bewerbungen und Ideen in einer Liste. Der oberste Vorgang ist schon geöffnet und lässt sich direkt daneben bearbeiten. Zahlen und Systemstatus stehen darunter. Hilfeangebote ohne Zustimmung des Serverinhabers stehen nur unter **Server → Server-Anfragen**, weil das Team dort auf den Inhaber wartet.

**Eine Person:** Unter **Personen → Dashboard-Nutzer** ein Konto öffnen oder die Discord-ID oben in die Suche eingeben. Dort stehen Konto, Premium, Anmeldungen, Rollen und Server. **Premium geben** und **Coins geben** übernehmen die ID. Sichtbar ist nur, was die eigene Rolle darf.

Neue Art von Vorgang: Quelle in `SOURCES` und Name in `KINDS` von `admin-inbox.tsx` eintragen und dort dieselbe Einzelansicht wie im zugehörigen Reiter verwenden.

| Datei | Inhalt |
|---|---|
| `admin-inbox.tsx` | Startseite „Zu erledigen“ |
| `admin-shell.tsx` | Rahmen und gemeinsamer Zustand |
| `admin-navigation.tsx` | Seitenleiste, Kopfzeile, Suche, Menüs |
| `admin-content.tsx` | Reiter, Gruppen, Rechte, Nachladen der Reiter |
| `admin-actions.tsx` | Aktionen auf Mitglieder, Kanäle, Server und Prüfungen |

Neuer Reiter: in `tabs`, `TAB_GROUPS`, `TAB_PERMISSION` und `admin-tab-details.ts` eintragen. Ohne Recht bleibt er für Team-Rollen unsichtbar.

Prüfung aller Reiter im Browser mit erfundenen Daten, ohne Bilder:

```bash
node tools/check_admin_dashboard.cjs
```

## Team und Team beitreten

`/team` stellt die Menschen vor, `/team/apply` führt durch die Bewerbung. Beide folgen den [Apple Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/) und teilen Farben, Schrift und Tasten, aber kein Layout.

| Thema | Regel |
|---|---|
| Team am Computer | Die Namen sind das Menü, eine Person steht auf der Bühne. „Und du?“ zeigt die offenen Rollen. |
| Team am Handy | Alle Personen untereinander, nichts muss geöffnet werden. |
| Team beitreten | Jede Rolle hat ihren eigenen Himmel. Am Computer öffnet er sich zur Seite, am Handy nach unten. |
| Bewerbung | Eine Frage nach der anderen. Vier Schritte stehen immer oben: Rolle, Fragen, Prüfen, Antwort. |
| Farbe | Team bleibt Schwarz, Grau und Weiß. Nur die Himmel bringen Farbe mit. Grün, Rot und Gelb bedeuten einen Zustand und stehen nie ohne Text. |
| Flächen | Linien statt Karten, keine Verläufe, kein Leuchten, keine Schatten. |
| Glas | Nur die Navigation der Website. Auf diesen Seiten liegt nichts über dem Inhalt, das Glas bräuchte. |
| Texte | Kurz und mit Verb. Keine Nummern, Großbuchstaben-Zeilen oder Sprüche als Schmuck. |
| Bedienung | Mindestens 44 Pixel, sichtbarer Fokus, alles per Tastatur. `Strg` oder `Cmd` + `Enter` geht zur nächsten Frage. |
| Bewegung | Einmal, als Antwort auf eine Aktion. |
| Cloudy | Gehört fest zur Seite und trägt den eigenen Look. Auf Team folgt er der gewählten Person, in der Bewerbung fliegt er mit dem Fortschritt. Ist er ausgeschaltet, bleibt er weg. |

- **Entwurf:** Er liegt je Konto und Rolle im Browser. Die Adresse merkt sich Rolle und Frage, zum Beispiel `?rolle=tester&frage=3`.
- **Zeichen:** Gezählt wird wie im Bot, ein Emoji ist ein Zeichen.
- **Zurückziehen** fragt nach und nennt die Bewerbungsnummer.
- **Ohne Bot** zeigt Team Initialen und keine Rollen. Team beitreten bietet **Erneut versuchen** an.
- **Neue Rolle:** Fragen stehen in `bot/utils/web_apply_store.py`, Schreibweise und Übersetzung in `lib/application-copy.json`, der Himmel in `lib/team-application.ts`.
- **Teammitglieder** kommen aus `lib/public-team.ts` oder der Variable `NEXT_PUBLIC_TEAM_JSON`. Angezeigt wird der dort gepflegte Name, nur das Bild kommt von Discord.
- **Dateien:** `dashboard/components/team/`. Beide Farbschemata stehen in `base.module.css`.

Prüfung im Browser mit erfundenen Daten, ohne Bilder:

```bash
cd dashboard && npm run build && cd .. && node tools/check_team_pages.cjs
```

## Honeypot-Statistik

`/honeypot/stats` zeigt die Summen aller Server. Dateien: `dashboard/components/honeypot/`, Auswertung in `dashboard/lib/honeypot.ts`.

| Thema | Regel |
|---|---|
| Aufbau | Ein Himmel, eine Zahl im Satz, ein Diagramm. Linien statt Karten. |
| Zahlen | Nur gemessene Werte. Was der Bot nicht liefert, fehlt auf der Seite. Tage vor Beginn der Zählung heißen „Nicht erfasst“. |
| Wortwahl | Ein Verstoß ist ein Hinweis, kein bestätigter Angriff. |
| Diagramm | Ein Messwert zur Zeit, bedienbar mit Zeiger und Pfeiltasten, dazu eine Tabelle. |
| Cloudy | Sitzt in den Wolken, der fliegende Cloudy bleibt aus. |

```bash
cd dashboard && npm run build && cd .. && node tools/check_honeypot_stats.cjs
```

## Statusseite

Die Seite `/status` liegt in `dashboard/components/status/`. Die Auswertung der Messwerte steht in `dashboard/lib/public-status.ts`.

| Bereich | Regel |
|---|---|
| Kopf | Sagt zuerst, ob alles läuft. Bei einer Störung steht der betroffene Dienst im Satz. |
| Computer | Alle Tage stehen als Balken neben dem Dienst. Pfeiltasten wechseln den Tag. |
| Details | Ein Klick auf den Dienst klappt am Computer Messwerte, Prüfung und Folgen eines Ausfalls auf. Das Handy zeigt dasselbe im Blatt. |
| Handy | Eine Liste ohne Balken. Antippen öffnet ein Blatt mit Kalender und großen Tippflächen. |
| Zustände | Jeder Zustand hat eine eigene Form und einen Text. Farbe kommt nur dazu. |
| Messwerte | Nur gemessene Zeit zählt. Prozentwerte werden abgerundet, nie aufgerundet. |
| Kein Verlauf | Die Seite sagt das offen und zeigt keine leeren Balken. |

Angaben auf der Seite sind Messwerte, keine zugesagte Verfügbarkeit. Impressum und Datenschutz bleiben über die Fußzeile mit einem Klick erreichbar. Die Seite selbst speichert nichts im Browser.

Der Verlauf kommt vom [Statusdienst auf Cloudflare](../../hosting/cloudflare-status/README.md). Ist er nicht erreichbar, prüft die Website Bot und API direkt; frühere Tage fehlen dann.

Prüfung im Browser mit Testdaten gegen einen laufenden Produktionsbuild:

```bash
FIXTURE_ORIGIN=http://127.0.0.1:3000 node tools/check_status_page.cjs
```
