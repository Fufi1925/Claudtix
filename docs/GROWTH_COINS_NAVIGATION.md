# Globale Navigation, Wachstum, Teamprofile und Login-Coins

## Starten

Die App bleibt im vorhandenen Next.js-Projekt unter `dashboard/`:

```bash
cd dashboard
npm install
npm run dev
```

Für einen Produktionsbuild: `npm run build`, danach `npm run start`.
Die Charts verwenden die festgelegte Recharts-Version aus dem Lockfile.
Node 18 oder neuer wird benötigt; die bestehende Bereitstellung bleibt kompatibel.

Ohne laufenden Bot ist die Website darstellbar; `/growth` bietet eine ausdrücklich
gekennzeichnete Demo mit wechselbaren Zeiträumen und Diagrammen. Die Demo ersetzt
keine echten Guthaben, Anmeldungen oder Premium-Freischaltungen.

Für echte Discord-Anmeldung und Coin-Buchungen werden die bereits vorhandene
Discord-OAuth-Konfiguration, NextAuth-Sitzung und Bot-API benötigt. Relevante
Variablen bleiben `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, `DISCORD_CLIENT_ID` und
`DISCORD_CLIENT_SECRET` (beziehungsweise die vorhandenen dedizierten Varianten),
`API_BASE_URL` und `DASHBOARD_API_KEY`. Der API-Schlüssel bleibt serverseitig.
Die App erzeugt keine Ersatz-Zugangsdaten. Die vom Nutzer bestätigte Anmeldung
bleibt ausschließlich Discord; E-Mail-/Passwortkonten wurden nicht ergänzt.

Die vorhandene gemeinsame Railway-/Docker-Bereitstellung startet Website und
Bot. Die neuen Datenbanken liegen im vorhandenen `db/`-Verzeichnis des Bots;
für Neustarts und Bereitstellungen ist dasselbe persistente Volume erforderlich.

## Öffentliche Navigation und Dashboard-Leiste

`GlobalNavigation` wird einmal im Root-Layout innerhalb von Auth- und
Coin-Providern gerendert. Im gesamten `/dashboard`-Bereich, einschließlich
Servermodulen und Administration, liefert sie keinen Header und keinen
Abstandshalter. Dort verwendet die App ausschließlich die vorhandene
Dashboard-Leiste. Die alte `SiteNav` bleibt ein kompatibler Platzhalter.

Die schwarze Leiste besitzt **Dashboard, Team, Wachstum, Einstellungen, Profil**,
Sprach-/Designwahl und einen ebenfalls schwarzen **Bot einladen**-Knopf. Profil
führt zu `/konto`, Einstellungen zum vorhandenen Abschnitt `/konto#einstellungen`.
Sie bleibt oben fixiert. Auf Handys öffnet der Hamburger dieselben Hauptziele
und zusätzliche bestehende Features-, Preis-, Befehls-, Ideen- und Supportlinks.
Der Coin-Zähler erscheint ausschließlich im angemeldeten Dashboard neben dem
Profil-Symbol in der vorhandenen Dashboard-Leiste. Anklicken öffnet das bisherige
Coin-Panel mit Guthaben, Sammlung, Verlauf, Bestenliste und Shop. Das Panel wird
nur einmal im Dashboard-Layout gerendert. Dashboard-Leiste und Seitenleisten
beginnen direkt oben, ohne Platz für die öffentliche Navigation. Auf Handys
liegen Sprache und Design in der jeweiligen Seitenleiste. Cloudys Navigations-
Markierungen bleiben verfügbar. Premium- und Supporthinweise bleiben während
des geöffneten Coin-Panels geschlossen.

## Wachstum

- `/growth`, zusätzlich erreichbar über die deutsche Weiterleitung `/wachstum`.
- Backend: `GET /api/v1/bot/growth`, öffentlich nur mit aggregierten Daten über
  den bestehenden BFF `/api/bot/bot/growth`.
- KPIs: Server, erfasste Mitgliedschaften, Shards, Dashboard-Konten,
  Befehlsaufrufe und protokollierte Dashboard-Aktionen.
- Mitgliedschaften sind die Summe über Server, keine Anzahl eindeutiger Menschen.
- Historie liegt in `db/growth.db`, Tabelle `growth_snapshots`. Pro UTC-Tag bleibt
  der letzte Stand erhalten. Der neue Growth-Cog erfasst stündlich, auch ohne
  Website-Aufrufe. Vorhandene Admin-Messwerte werden bei der ersten Einrichtung
  übernommen; historische Werte werden nicht erfunden.
- Diagramme: Historie als Fläche, monatliches Netto-Wachstum als Balken,
  Veränderungsrate als Linie. Server/Nutzer und 1/3/6 Monate/alle sind umschaltbar.
- Bei weniger als zwei erfassten Tagen erklärt die Ansicht, weshalb noch kein
  Verlauf dargestellt werden kann. Eine Messwertlücke wird nicht aufgefüllt.
- Die 30-Tage-Schätzung verwendet jüngere erfasste Intervalle stärker und ist
  ausdrücklich keine Garantie. Fehlende Werte erscheinen als Strich.
- Die Team-Tabelle zeigt nur die erfassten Aktionen der öffentlichen Entwickler.
  Es werden keine Audit-Inhalte oder privaten Serverlisten veröffentlicht.
- **Demo ansehen** ist eine getrennte, beschriftete Ansicht. **Live aktualisieren**
  wechselt wieder zum Backend. Ein verspäteter Abruf überschreibt keine Demo.

## Team

`/team` verwendet weiterhin echte Discord-Profile mit sicheren Fallbacks und die
bestehenden Bewerbungsinformationen. Foto/Name und **Profil ansehen** öffnen
`/team/<DISCORD-ID>`. Detailseiten erlauben nur konfigurierte öffentliche
Teammitglieder. Sie zeigen Rolle, Beschreibung, Discord-Profil und erfasste
Dashboard-Aktionen in 30 Tagen. Nicht erreichbare Statistiken erscheinen als
unbekannt statt als erfundene Aktivität. `NEXT_PUBLIC_TEAM_JSON` bleibt möglich.

## Login-Coins

### Sammeln

Der Tagesbonus beträgt konstant **10 Coins**, unabhängig von der Serie.
Die Abholung erfolgt ausschließlich durch einen Klick auf **10 Coins einsammeln**
im Coin-Panel. Dashboard öffnen, Panel öffnen, Fensterfokus und Countdown laden
nur den aktuellen Status über `GET /coins/me` und buchen keinen Bonus.
Die nächste Abholung ist genau **24 Stunden nach der letzten erfolgreichen
Abholung** möglich. Die Frist wird serverseitig geprüft; parallele Tabs und
doppelte Anfragen können keinen zweiten Bonus buchen.
Für die Serie muss die nächste Abholung zwischen 24 und einschließlich 48 Stunden
nach der vorherigen erfolgen. Nach längerer Pause beginnt eine neue Serie bei
eins. Versäumte Abholungen werden nicht nachträglich gutgeschrieben; die längste
Serie und die insgesamt verdienten Coins bleiben erhalten.

`last_claim_at` speichert den tatsächlichen Abholzeitpunkt im Wallet. Bestehende
Wallets werden anhand ihrer letzten gespeicherten Tagesbonus-Transaktion
migriert. Fehlt diese bei einem Konto mit `last_day`, wird konservativ das Ende
dieses UTC-Tages verwendet. Guthaben und bisherige Transaktionen bleiben erhalten.
`can_claim` beschreibt die aktuelle Abholberechtigung; `next_claim_at` ist die
letzte Abholung plus 86.400 Sekunden (bei erster Abholung null). Das alte Feld
`claimed_today` bleibt als Kompatibilitätsfeld für die laufende Wartezeit erhalten.

### Panel und Bestenliste

Das native Dialogfenster funktioniert auf PC, Tablet und Handy und enthält:

- Guthaben, aktuelle/längste Serie, gesammelte Tage und insgesamt verdiente Coins.
- Tagesbonus mit Countdown und verständlicher Erklärung.
- Die letzten 30 Transaktionen.
- Bestenlisten für aktuelle Serie, längste Serie und insgesamt verdiente Coins.
- Eine freiwillige Sichtbarkeitseinstellung, standardmäßig ausgeschaltet.

Nur mit eingeschalteter Sichtbarkeit werden Discord-Name, Avatar und Wertung
anderen angemeldeten Dashboard-Nutzern gezeigt. Ausschalten entfernt den
Eintrag aus dem nächsten Abruf sofort. Einlösen verringert den Saldo, aber nicht
die Wertung der insgesamt verdienten Coins. Gleichstände teilen eine Platzierung.

### Premium-Shop

Coins können ohne Wartezeit für einen eigenen Server mit installiertem
CloudTIX eingelöst werden. Auch Admin-Gutschriften sind sofort verwendbar:

| Angebot | Coins |
| --- | ---: |
| 1 Tag Premium | 110 |
| 3 Tage Premium | 260 |
| 7 Tage Premium | 520 |
| 30 Tage Premium | 2.000 |

Die Auswahl zeigt ausschließlich tatsächliche eigene Bot-Server. Der Backend-
Handler prüft den Serverbesitz erneut. Andere Premium-Plätze oder dauerhaftes
Premium werden nicht unnötig überschrieben beziehungsweise berechnet.
Coin-Abzug, Transaktion und direkte Server-Freischaltung liegen in derselben
SQLite-Transaktion. Eine stabile Anfrage-ID verhindert doppelte Buchungen bei
unklarer Zustellung und Wiederholungen. Preise und Laufzeiten sind ausschließlich
serverseitig festgelegt. Wiederholtes Einlösen nach bestätigtem Erfolg ist ein
neuer bewusster Tausch; eine aktive zeitbegrenzte direkte Freischaltung wird
verlängert. Ablaufzeiten gelten sekundengenau für die gewählte Anzahl an Tagen. Nach Ablauf werden Premium-Funktionen deaktiviert, vorhandene
Konfigurationen bleiben erhalten. Die vorhandenen Premium-Gates werden nach
Buchung aktualisiert.

### Speicherung und Zugriffe

Wallet, Transaktionen und Einlösungen liegen in `db/premium_membership.db` als
`coin_wallets`, `coin_transactions` und `coin_redemptions`. Der Browser speichert
kein maßgebliches Guthaben. Die BFF leitet die Konto-ID ausschließlich aus der
verifizierten Discord-Sitzung ab. Schreibzugriffe prüfen zusätzlich den Origin.
Claim und Tausch besitzen serverseitige Anfragelimits.

Coin- und Premium-Berechtigungen sind globale Daten und werden beim normalen
Server-Konfigurationstransfer nicht auf andere Server kopiert. Coin-Daten sind
im eigenen Datenschutz-Auszug enthalten und werden bei genehmigter Löschung
entfernt. Die öffentliche Datenschutzerklärung beschreibt die freiwillige
Bestenliste. Globale Backups mit Nutzerdaten enthalten die Wirtschaftsdaten.

## Prüfungen und Grenzen

Durchgeführt: Produktionsbuild mit TypeScript/ESLint, Python-Syntaxprüfung und
statische Durchsicht der Routen, Buchungen und Konfigurationstransfers. Es wurden
keine Tests hinzugefügt oder ausgeführt, keine echte Discord-Anmeldung und keine
realen Coin-/Premium-Buchungen vorgenommen. Der Build bestätigt die
Kompilierbarkeit; ein Live-Deployment und echte OAuth-/Bot-Interaktionen wurden
nicht als geprüft behauptet.

## Einheitlicher schwarzer Stil

Die früher lila getönten Oberflächen des Coin-Panels und der Wachstumsseite
verwenden neutrale schwarze und graue Flächen, Rahmen und helle Schrift.
Die Wachstums-Einladung ist ebenfalls schwarz, die Diagramme verwenden
lesbare Grautöne. Violett, Purple und Fuchsia im gemeinsamen Tailwind-Theme
sind neutral definiert; frühere vollfarbige lila Aktionsbuttons sind schwarz
mit grauem Hoverzustand. Das gilt auch für Hinweise und ältere Panels.

Die festen, leicht bläulich-lila getönten UI-Flächen in älteren Komponenten
wurden ebenfalls neutralisiert. Statusfarben für Erfolg/Fehler, Coin-Symbole
und vom Nutzer ausgewählte Discord-/Nachrichtenfarben behalten ihre Bedeutung.
Die Änderungen betreffen Stylewerte, keine Coin-Buchungen oder API-Funktionen.
Produktionsbuild und statische Durchsicht wurden durchgeführt; für diese
Stilanpassung wurden keine neuen Browser- oder Funktionstests ausgeführt.

## Coins über das Adminpanel vergeben

Unter **Adminpanel → Premium & Produkte → Coins vergeben** beziehungsweise
`/dashboard/admin#coins` können konfigurierte Bot-Owner einen Discord-Nutzer
über seine ID auswählen und 1 bis 1.000.000 Login-Coins gutschreiben. Ein Grund
ist verpflichtend. Der Bot überprüft die Discord-ID, erstellt nötigenfalls
die Wallet und bestätigt Namen, Betrag und neues Guthaben. Die Gutschrift
erscheint im normalen Coin-Verlauf. Tagesbonus, Login-Serie und die Wertung
der verdienten Login-Coins bleiben unverändert. Die gutgeschriebenen Coins sind sofort im Shop einlösbar; eine Wartezeit
von zwei Sammeltagen gibt es nicht mehr.

BFF und Bot prüfen den Aussteller unabhängig; Origin-Prüfung und Anfragelimit
bleiben aktiv. Eine stabile Anfrage-ID verhindert doppeltes Buchen nach
unklarer Zustellung. Grund, Zielkonto, Betrag und Aussteller liegen atomar mit
Saldo und Coin-Transaktion in `coin_admin_grants` der vorhandenen Premium-DB.
Die Tabelle ist vom Server-Konfigurationstransfer ausgeschlossen und im
Datenschutz-Auszug sowie der vorgesehenen Löschung berücksichtigt.

Produktionsbuild, Python-3.11-Syntaxprüfung und statische Prüfung der Zugriffe
und Transaktionsgrenzen durchgeführt. Keine Tests oder realen Gutschriften
ausgeführt. Website und Bot benötigen beide diesen aktualisierten Stand.

## Premium-Shop: vier Laufzeiten ohne Wartezeit

Der Shop bietet ausschließlich 1, 3, 7 und 30 Tage Server-Premium.
Die bisherigen Preise für 1/3/7 Tage bleiben 110/260/520 Coins.
30 Tage kosten zunächst 2.000 Coins. Das 12-Stunden-Angebot entfällt.
Der Bot gibt die Angebote und Preise vor; auch der Client filtert die
Anzeige auf diese vier Laufzeiten. Alte Buchungen behalten ihre Ablaufzeit.

Die Zwei-Sammeltage-Sperre ist sowohl im Client als auch im Bot entfernt.
Zum Einlösen reichen ein ausreichender Coin-Saldo und ein ausgewählter
eigener Server mit CloudTIX. Auch Coins aus Admin-Gutschriften sind sofort
verwendbar. Serverbesitz, vorhandene Premium-Rechte, atomarer Abzug und
Schutz vor doppelter Buchung werden weiterhin geprüft. Ein aktiver Premium-
Konto-Platz oder dauerhaftes Premium wird nicht erneut berechnet; vorhandenes
zeitbegrenztes direktes Premium wird verlängert.

Produktionsbuild, Python-Syntaxprüfung und statische Prüfung durchgeführt.
Keine Tests, echten Coin-Abzüge oder Live-Premium-Freischaltungen ausgeführt.
Website und Bot müssen gemeinsam aktualisiert werden.

## Orange Akzente und PC-Hover im Adminpanel

Das Adminpanel ergänzt die schwarze Grundgestaltung um `#FF9F43`.
Wichtige Karten und Kennzahlen, aktive Navigationspunkte, Hauptaktionen,
ausgewählte Optionen, Checkboxen und Schalter erhalten orange Akzente.
Orange Buttonflächen verwenden dunkle Schrift für klaren Kontrast.
Eingabefelder und Tastaturfokus zeigen ebenfalls einen orangefarbenen Rahmen.
Die Regeln sind auf das Adminpanel begrenzt; dessen ausgelagerte Auswahlmenüs
werden über die aktive Adminroute einbezogen.

Auf PC-Breiten ab 1.024px werden Buttons und Links beim Überfahren um 4%,
große Kennzahlkarten um 2% vergrößert. Eine orange Umrandung und ein dezenter
Schatten machen das aktuelle Ziel sichtbar. Die Effekte werden auch ohne
positive Browser-Hover-Erkennung angewendet; kleinere Mausfenster werden
zusätzlich über einen feinen Zeiger mit Hover erfasst. Die unabhängige
CSS-Eigenschaft `scale` erhält bestehende Transform-/Proximity-Effekte.
Deaktivierte Aktionen wachsen nicht; bei Klick fällt die Größe leicht zurück.
Bei reduzierter Bewegung bleibt die Hervorhebung bestehen und wechselt ohne
animierten Übergang. Kleine reine Touchansichten erhalten keinen Hover-Zoom.

Produktionsbuild und statische Durchsicht der CSS-Regeln durchgeführt.
Keine Browser- oder Funktionstests für diese Änderung ausgeführt.

## Kompakte Adminübersicht und Favoriten-Seitenleiste

Die Adminübersicht orientiert sich an den neuen Karten- und Menüvorlagen:
kleine Symbolkacheln, große weiße Zahlen, schmale Vergleichsbadges, beschriftete
Kennzahlen und drei orange dekorative Balken auf dunklen Flächen. Die Balken
sind bewusst keine erfundene Historie. Server- und Nutzervergleich verwenden
den tatsächlichen gespeicherten Vergleichszeitpunkt; ohne Vergleichspunkt
steht ein entsprechender Hinweis. Bei Premium zeigt der Badge neue Anfragen
statt eine nicht erfasste Änderung der Premium-Konten vorzutäuschen.

Die Admin-Seitenleiste besitzt ruhige Gruppenüberschriften, kompakte Zeilen
mit Navigationspunkt und separat anklickbarer Stecknadel. Gruppen öffnen zunächst
aufgeklappt und können eingeklappt werden. Favoriten stehen oben; vorhandene
Favoriten bleiben über denselben kontobezogenen Browser-Speicher erhalten.
Ein Klick öffnet den Bereich sofort. Zum Anheften/Lösen dient die Stecknadel
oder weiterhin Alt+P; der frühere Mehrfachklick im Adminmenü entfällt.
Die normale Server-Seitenleiste ist davon unabhängig.

Aktive Einträge erhalten einen dezenten Orangeton mit orangefarbener Schrift
statt einer vollflächig hellen Kachel. PC-Hover bleibt erhalten; Sidebar-
Buttons wachsen kontrolliert um 2,5 Prozent. Auf Handys sind die Stecknadeln
44px groß, Kennzahlkarten stehen untereinander. Rechtefilter, Adminziele,
Cloudy-Markierungen, Coins und Premium-Buchungen bleiben bestehen.

Produktionsbuild und statische Durchsicht durchgeführt. Keine neuen Tests
oder Browser-/Live-Prüfungen für diese Überarbeitung ausgeführt.

## Adminlayout nach den vollständigen Referenzbildern

Alle Adminbereiche verwenden eine zentrierte Inhaltsfläche mit maximal 1.160px,
großen weißen Überschriften, dunklen abgerundeten Karten und einheitlichen
Eingabefeldern. Hauptaktionen und aktive Optionen tragen den Akzent `#FF9F43`.
Die bestehende Seitenleiste mit Gruppen und anheftbaren Favoriten bleibt
bedienbar; der erzwungene PC-Hover bleibt aktiv. Die Inhaltsraster wechseln
auf kleineren Bildschirmen auf weniger Spalten, die rechtlichen Links stehen
im Footer. Die Homepage bekommt diese Gestaltung nicht.

Die Übersicht begrüßt den eingeloggten Nutzer mit seinem vorhandenen Namen.
Neben Servern, Nutzern und Premium-Konten steht eine vierte Karte mit dem
tatsächlichen Systemstatus und dem Zeitpunkt der Aktualisierung. Darunter
zeigen ein Flächendiagramm und ein Ringdiagramm protokollierte Admin-Aktionen.
Der Verlauf lässt sich über 7, 30 und 90 Tage umschalten; das Ringdiagramm
zeigt die Verteilung der letzten 90 Kalendertage. Tagesgrenzen sind UTC.

Die bestehende Übersicht-API liefert dafür aggregierte Zähler aus dem
optionalen `admin_audit_log`: Coins, Premium, Support, Team und weitere
Aktionen. Personenbezogene Inhalte einzelner Protokolle werden dafür nicht
ausgeliefert. Fehlende Tage werden bei vorhandenen Protokolldaten mit null
gezählten Einträgen ergänzt. Ohne Protokolltabelle oder bei einem Lesefehler
erscheint ein Hinweis auf fehlende Daten; ein Zeitraum ohne Einträge erhält
einen Leerzustand. Die Diagramme zählen ausschließlich tatsächlich
gespeicherte Aktionen. Für vollständige weitere Erfassung muss das bestehende
Feature `cross_guild_audit_log` aktiviert sein.

Produktionsbuild einschließlich Typprüfung, Python-Syntaxprüfung und statische
Durchsicht durchgeführt. Keine Browser- oder Funktionstests für diese Änderung
ausgeführt. Website und Bot müssen gemeinsam aktualisiert werden, damit die
neuen Aktivitätsdaten erscheinen; mit einem älteren Bot zeigt die Website
den Hinweis auf fehlende Daten.

## Persönliche Admin-Akzentfarbe: Weiß oder Orange

Weiß ist wieder die Standard-Akzentfarbe des Admin-Dashboards. Unter
`Mein Konto → Persönliche Einstellungen → Akzentfarbe im Admin-Dashboard`
lässt sich Weiß oder das bisherige Orange `#FF9F43` auswählen. Anschließend
wird die Auswahl über `Einstellungen speichern` mit dem Konto gespeichert.
Die dunklen Flächen bleiben bestehen. Symbole, Hauptaktionen, Fokusrahmen,
Seitenleisten-Markierungen, Hover-Hervorhebungen und Diagramme verwenden die
ausgewählte Farbe. Die Segmente und Legenden der Diagramme wechseln gemeinsam
auf die entsprechende weiße/graue beziehungsweise orange/graue Palette.

Die bestehende Konto-Präferenzen-API speichert `admin_accent`; ausschließlich
`white` und `orange` sind zulässig. Die Datenbank ergänzt diese Spalte bei
bestehenden Konten mit dem Standard `white`. Bestehende Einstellungen und
Cloudy-Daten bleiben erhalten. Ältere Clients, die die neue Einstellung nicht
mitsenden, behalten die gespeicherte Farbe. Der bestehende Schutz für eigene
Kontoeinstellungen gilt weiter; Export und Löschung erfassen die neue Spalte
über die vorhandene Präferenzzeile.

Ein gemeinsamer Provider lädt die Auswahl für das angemeldete Konto, auch
beim direkten Öffnen des Admin-Dashboards. Ein nach Discord-ID getrennter
Browser-Cache enthält nur bestätigte Farben und überbrückt API-Ausfälle.
Die Auswahl kann vor dem Speichern angezeigt werden; erst ein erfolgreicher
Speichervorgang aktualisiert diesen Cache. Nach erneutem Laden stammt die
Auswahl aus dem Konto beziehungsweise dessen bestätigtem Cache. Beim
Kontowechsel und beim Abmelden werden die Farben getrennt; verspätete
Antworten oder alte Speicher-Callbacks übernehmen keine Auswahl für ein
anderes Konto. Ohne gespeicherte Auswahl bleibt Weiß aktiv. Auch ohne
verfügbaren Browser-Speicher funktioniert die Speicherung über das Konto.

Die vorhandenen Hover-Effekte und Layouts bleiben bestehen. Die Einstellung
betrifft das Admin-Dashboard einschließlich seiner ausgelagerten Auswahlmenüs.
Die Farbauswahl ist von der bestehenden Hell-/Dunkel-Einstellung unabhängig.
Die neuen Bedienelemente unterstützen Deutsch und Englisch, Tastaturfokus
und eine erkennbare Auswahl mit Häkchen. Während des Speicherns sind die
beiden Farbbuttons gesperrt.

Produktionsbuild einschließlich Typprüfung, Python-Syntaxprüfung und statische
Durchsicht durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt.
Website und Bot müssen gemeinsam aktualisiert werden, damit die Farbauswahl
kontoweit gespeichert wird. Eine nicht bestätigte Farbauswahl wird im Konto
als Speicherfehler angezeigt.

## Testgestaltung mit Navy, Schiefergrau, Weiß, Hellgrau und Schwarz

Die fünf Farbfelder der neuen Bildvorlage werden als gemeinsame Basis des
Adminpanels verwendet. Die Farben sind visuell aus dem Bild angenähert:

| Farbe | Wert | Verwendung |
| --- | --- | --- |
| Navy | `#202B3D` | Karten, Seitenleiste, Auswahlmenüs |
| Schiefergrau | `#596273` | Rahmen, Kennzahlbadges, abgeleitete Hoverflächen |
| Weiß | `#F2F2F2` | Überschriften, Kennzahlen, primäre Standardaktionen |
| Hellgrau | `#BFC0C0` | Beschriftungen, Platzhalter und sekundäre Texte |
| Schwarz | `#0D0E0E` | Hintergrund, obere Leiste und Eingabeflächen |

Zentrale CSS-Variablen steuern die Palette einschließlich der ausgelagerten
Auswahlmenüs. Abgestufte Flächen entstehen aus transparentem Schiefergrau
über Navy. Die Übersicht und ihre Diagramme verwenden passende Achsen,
Gitternetzlinien, Tooltips und eine weiße/graue Palette. Zusätzliche graue
Diagrammabstufungen erleichtern das Unterscheiden der Aktionsarten. Kleine
Beschriftungen erhalten das hellere Grau; Kennzahlbadges auf Schiefergrau
verwenden weiße Schrift.

Die weiße Standardfarbe bleibt kontoweit auswählbar; die zuvor ergänzte
persönliche Orange-Auswahl funktioniert mit der neuen Basisgestaltung.
Zum Anschauen der vollständigen neutralen Testpalette im Konto Weiß wählen.
Layout, responsive Raster, gespeicherte Kontoeinstellungen und Hover-Zoom
werden weiterverwendet. Die Stylingregeln beziehen sich auf das Adminpanel;
Funktionen und API-Daten werden durch die Testgestaltung nicht geändert.

Produktionsbuild einschließlich Typprüfung und statische Durchsicht der
CSS-Regeln durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt.

## Dunkle Flächen und schwarzer Hintergrund mit weißen Punkten

Die zuvor bläulichen Navy- und Schieferflächen des Adminpanels verwenden jetzt
den rechten dunklen Ton der Bildvorlage: `#0D0E0E`. Dies betrifft Karten,
Seitenleiste, Kennzahlbadges und Auswahlmenüs. Rahmen und zusätzliche Flächen
werden aus neutralem Hellgrau abgeleitet; die weiße Diagrammpalette verwendet
neutrale Graustufen. Der Seitenhintergrund ist reines Schwarz `#000000` mit
weißen Punkten bei 16 Prozent Deckkraft im bestehenden 28px-Raster.

Die Kontowahl Weiß/Orange und die vorhandenen Hover-Effekte verwenden diese
dunkle Basis. Die Anpassung ist auf das Adminpanel begrenzt.

Produktionsbuild einschließlich Typprüfung und statische CSS-Durchsicht
durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt.

## Große Tabtitel und neue Dashboard-Seitenleisten

Die Seitenüberschriften orientieren sich an der neuen Vorlage mit dem großen
Titel `Deine Server`: linksbündig, fett und mit engerem Zeilenabstand.
Auf PC-Breiten wachsen die Haupttitel responsiv bis 88px; auf Handys verwenden
sie 36–48px und umbrechen lange Namen. Dies gilt für die persönlichen Seiten,
Servermodule und oberen Admin-Tabtitel. Untertitel verwenden 16px beziehungsweise
14px auf Handys. Abschnittstitel sind 22px, kleinere Überschriften 17px;
Hinweistexte und Feldbeschriftungen erhalten passende kleinere Abstufungen.
Fehlerhinweise behalten eine kompaktere Überschrift.

Die beiden linken Navigationen wurden neu gegliedert. Schnellzugriffe stehen
oben, danach folgen Favoriten und bis zu drei zuletzt geöffnete Bereiche.
Weitere Bereiche stehen unter einklappbaren Gruppen; die Gruppe des aktiven
Bereichs öffnet sich automatisch. Im Adminbereich bestehen die Schnellzugriffe
aus Übersicht, Servern, Dashboard-Nutzern und Coins, soweit die vorhandenen
Berechtigungen diese Tabs erlauben. Alle vorhandenen Ziele bleiben über die
Gruppen beziehungsweise Suche erreichbar. Der Admin-Footer bietet einen
direkten Zugang zu `Mein Konto` mit dem vorhandenen Discord-Profilbild.

Ein normaler Klick öffnet jetzt auch im Server-Dashboard sofort den Bereich.
Die alte Wartezeit für Doppel-/Dreifachklicks entfällt. Favoriten werden mit
einem separaten Pin-Knopf gesetzt oder gelöst; Alt+P bleibt an Menüeinträgen
verfügbar. Bestehende Favoriten verwenden dieselben kontobezogenen Schlüssel.
Zuletzt geöffnete Ziele und die eingeklappte Sidebar werden lokal im Browser
nach Discord-ID gespeichert. Server-Favoriten und zuletzt verwendete
Servermodule werden auf die verfügbaren Ziele des aktuellen Serverkontexts
aufgelöst; im Adminbereich werden nur berechtigte Tabs angezeigt. Aktuelle,
angepinnte oder bereits im Schnellzugriff stehende Ziele werden nicht noch
einmal unter `Zuletzt geöffnet` angeboten.

Die Suche erfasst auch Gruppennamen und untergeordnete Serverbereiche.
Auf PC kann `/` die Suche fokussieren und die Sidebar dafür ausklappen;
in Eingabefeldern und Dialogen bleibt diese Taste unberührt. Enter öffnet
das erste angezeigte Ergebnis. Ohne Treffer erscheint ein Leerzustand.

Beide Sidebars sind auf PC 296px breit und lassen sich auf eine 88px breite
Symbolleiste einklappen. Beschriftete Menüzeilen, klare Symbole, der aktive
Randstreifen und die getrennten Pin-Knöpfe machen die Ziele erkennbar.
Mobil bleibt die Navigation ein begrenzter Drawer mit 44px-Pin-Tippflächen,
16px-Suchschrift, Escape zum Schließen und bestehender Fokusbegrenzung.
Die bisherigen Cloudy-Markierungen, Statusanzeigen und Profilziele werden
weiterverwendet. Schwarze Flächen und der gepunktete Hintergrund bleiben die
Basis; im Adminbereich gelten die gespeicherten Akzentfarben.

Produktionsbuild einschließlich Typprüfung und statische Durchsicht der
Routen, Berechtigungsfilter, CSS-Regeln und lokalen Speicherschlüssel
durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt. Der Build
meldet weiterhin Hinweise zur vorhandenen Verwendung von img-Elementen,
einschließlich der Avataranzeige, sowie Hook-Hinweise anderer Komponenten.

## Adminbereich: klare Serverliste und verlinkte Detailseiten

Unter `Alle Server` ersetzt eine übersichtliche Liste die bisherigen großen
Serverkarten und die dekorative Kennzahlenkarte. Oben stehen der große Titel
und ein kurzer Erklärungstext. Die Liste zeigt Name, Icon, Besitzer, Discord-ID,
Mitglieder, Kanal- und Rollenanzahl sowie Hinweise auf Premium, Sperren,
Erreichbarkeit, Bot-Rechte und einen hohen Bot-Anteil. Dieser Bereich enthält
keine Diagramme. Die bestehenden schwarzen Flächen, weißen Punkte und die
persönliche Akzentwahl Weiß/Orange werden weiterverwendet.

Die Suchleiste erfasst Servernamen, Server-IDs und Besitzer. Rechts öffnet der
kleine Filterknopf ein eigenes Popup mit Sortierung, Status, Premium und
Mitgliedergröße. Die Auswahl wird mit `Anwenden` übernommen; Schließen verwirft
die noch nicht übernommenen Änderungen. Sortierung und Filter arbeiten auf
den vom Bot geladenen Serverdaten. Suche und angewandte Filter bleiben beim
Wechsel zur Detailseite und zurück im Sitzungsspeicher erhalten, getrennt nach
Discord-Konto. Lade-, Fehler- und Leerzustände werden getrennt dargestellt.

Servername und `Details` verlinken auf die echte Route
`/dashboard/admin/servers/<Discord-Server-ID>`. Dort stehen Serverbeschreibung,
Besitzer, Erstellungs- und Beitrittsdatum, Kanaltypen, Rollen, Emojis, Boosts,
Premium- und Sperrstatus, Verifizierung, Shard, Servermerkmale und Bot-Rechte.
Eine durchsuchbare Rollentabelle zeigt Position, erfasste Mitgliederzahlen,
Administrator- und Verwaltungsstatus sowie Hinweise auf nicht vergebbare
Rollen. Das erfasste Serverteam zeigt Besitzer und Personen mit Administrator-
oder Serververwaltungsrechten, soweit sie vom Bot erfasst wurden. Diese
Angaben sowie Bot-/Menschenzahlen verwenden die vorhandenen Bot-Daten und
stellen keine vollständige neue Discord-Abfrage dar. Fehlende Daten und
unbekannte Berechtigungen werden nicht als bestätigte Werte ausgegeben.

Einladungen kopieren und Rollen vergeben bleiben direkt aus der Liste und auf
der Detailseite erreichbar. Der Rollendialog unterstützt die eigene
Discord-ID über `Ich`, andere Nutzer-IDs, vorhandene oder neue Rollen sowie das
Entfernen vorhandener Rollen. Mitgliedschaft und Rollen werden erneut geladen;
bei nicht bestätigter Mitgliedschaft erscheint ein Hinweis mit `Erneut prüfen`.
Die Detailseite bietet außerdem den Zugang zur Serververwaltung und die
bisherige Bestätigung zum Verlassen des Servers mit optionaler Nachricht,
Grund und Sperre. Während einer Aktion sind doppelte Ausführung und das
Schließen des jeweiligen Dialogs gesperrt.

Die Dialoge liegen außerhalb der Layoutkarten als Portal mit Fokusbegrenzung,
Escape-Verhalten und Rückgabe des Fokus. Ein geöffnetes Rollenauswahlmenü
verarbeitet Escape zuerst. Die Filterauswahl ist ebenfalls ein Portal, das
innerhalb des sichtbaren Fensters platziert wird. Auf schmalen Flächen werden
Serverzeilen und Informationsbereiche umgebrochen; die Rollentabelle scrollt
in ihrem eigenen Bereich. Handy-Eingaben verwenden 16px-Schrift.

Die Detailroute prüft serverseitig die Anmeldung und die konfigurierten
Owner-IDs, passend zur bisherigen Sichtbarkeit des Tabs `Alle Server`.
Vorhandene API- und Bot-Berechtigungsprüfungen bleiben wirksam. Es gibt keine
Backend-, Datenbank- oder Berechtigungsänderungen.

Produktionsbuild einschließlich Typprüfung sowie statische Durchsicht der
Routen, API-Felder, Berechtigungen, Dialoge und responsiven CSS-Regeln
durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt; keine
echten Einladungen, Rollenänderungen oder Serveraustritte ausgelöst. Der Build
meldet weiterhin Hinweise zur img-Verwendung und zu Hooks anderer Komponenten.

## Sidebar etwas kompakter

Die persönlichen und Admin-Seitenleisten verwenden auf PC nun 276px statt
296px Breite; der Abstand des Inhalts wird entsprechend mitgezogen. Menüzeilen
sind mindestens 40px statt 48px hoch, mit 13px statt 14px Schrift und engeren
Abständen zwischen Einträgen und Abschnitten. Suche, Kopfbereich, Gruppen,
Pin-Knöpfe, Admin-Schnellzugriffe und Footer sind ebenfalls etwas kompakter.
Die Suche zeigt ein einziges Feld ohne zusätzlichen inneren Hintergrund oder
Rahmen. Auf schmalen Bildschirmen bleiben Menüzeilen, Pin-Knöpfe, Suche und
Gruppen mindestens 44px hoch; Handy-Suchfelder verwenden weiterhin 16px-Schrift.
Die eingeklappte Symbolleiste bleibt 88px breit.

Dies ist eine CSS-Anpassung. CSS mit Prettier erfolgreich geparst und auf
Formatierung geprüft; statische Durchsicht der Maße und responsiven Regeln
sowie git diff --check durchgeführt. Kein neuer Produktionsbuild und keine
Browser-, Funktions- oder Live-Tests ausgeführt.

## Sidebar nochmals verkleinert

Die Seitenleisten sind auf PC nun 260px breit. Die Gruppenschalter unter
`Alle Bereiche` verwenden 30px statt 38px Mindesthöhe, mit 14px-Symbolen und
weniger Abstand zwischen den Gruppen. Menüzeilen verwenden 34px statt 40px
Mindesthöhe, 12px Schrift und 16px-Symbole. Pin-Knöpfe, Suche, Kopfbereich und
Admin-Schnellzugriffe sind ebenfalls kleiner. Auf schmalen Bildschirmen sind
Menüzeilen, Gruppenschalter, Suche und Pin-Knöpfe mindestens 40px hoch;
Handy-Suchfelder verwenden weiterhin 16px Schrift. Der Abstand des Inhalts
folgt der neuen Sidebar-Breite; die eingeklappte Leiste bleibt 88px breit.

CSS mit Prettier erfolgreich geparst und formatiert; statische Durchsicht der
CSS-Regeln und git diff --check durchgeführt. Kein neuer Produktionsbuild
und keine Browser-, Funktions- oder Live-Tests ausgeführt.

## Sidebar klarer gegliedert

Favoriten stehen in beiden Seitenleisten zuerst, sofern Favoriten vorhanden
sind. Danach folgen die persönliche Navigation beziehungsweise die
Admin-Schnellzugriffe und die gruppierten Bereiche. `Zuletzt geöffnet` steht
am Ende als standardmäßig geschlossener, per Maus oder Tastatur bedienbarer
Abschnitt. Ein leerer Favoritenabschnitt wird nicht mehr angezeigt.

Lesbare Abschnittstitel, dezente Trennlinien und eine eingerückte Linie für
Gruppeninhalte machen die Hierarchie deutlich. Geschlossene Gruppen erhalten
eine ruhigere Darstellung ohne einzelne Kastenrahmen. Das aktive Ziel wird
mit einem Randstreifen und dunkler Fläche markiert. Menütexte verwenden 13px
Schrift und dürfen umbrechen, sodass lange Namen vollständig lesbar bleiben.
Die Sidebar bleibt auf PC 260px breit und verwendet die kompakten Zeilen.

Bei Mausbedienung erscheinen die Pin-Knöpfe beim Überfahren der Zeile oder
bei Tastaturfokus. Auf Geräten ohne entsprechende Maus bleiben die Knöpfe
sichtbar. Favoriten und zuletzt geöffnete Ziele verwenden weiterhin ihre
bestehenden kontobezogenen Speicherschlüssel und Berechtigungsfilter. In der
eingeklappten Symbolleiste wird der zusätzliche Verlauf nicht angezeigt.

Produktionsbuild einschließlich Typprüfung, Formatierung mit Prettier,
statische Durchsicht der Navigation und CSS-Regeln sowie git diff --check
durchgeführt. Keine Browser-, Funktions- oder Live-Tests ausgeführt.

## Design-Tab: Guild-Bio, Logo-Sammlung und Schriftstil

Der Design-Tab im Nutzer-Serverdashboard erhält eigene Karten für Bot-Logo,
Bot-Banner, Logo-Sammlung, Guild-Bio und Schriftstil. Die vorhandene schwarze
Gestaltung und die Profil-/Nachrichtenvorschau werden weiterverwendet. Die
Anordnung wird auf schmalen Bildschirmen einspaltig; das Sammlungspopup zeigt
auf Handys zwei Logo-Karten pro Zeile. Eingaben, Menüs und Dialoge bleiben
innerhalb der verfügbaren Breite.

Die Guild-Bio enthält bis zu 190 Zeichen, einen Zeichenzähler und einen
eigenen Speichern-Knopf. Sie wird mit dem vorhandenen discord.py-Member-Editor
als Bio des Bots auf diesem Server gesetzt. Die gespeicherte Bio kommt aus
unserer Design-Datenbank; die Bibliothek bietet sie nicht als lesbaren
Member-Cache-Wert an. Die globale Anwendungsbeschreibung bleibt unverändert.

`Sammlung öffnen` zeigt die vorhandenen CloudTIX-Assets Classic, White und
Cloud. `Ausrüsten` setzt das gewählte Bild tatsächlich als Server-Avatar und
speichert die Auswahl. Die Bilder für Vorschau und Discord verwenden dieselben
Dateiinhalte. Ein eigener Bild-Upload oder das Entfernen des Avatars löst die
Sammlungsauswahl wieder. Die API akzeptiert ausschließlich bekannte Logo-IDs
aus dem festen lokalen Katalog und keine benutzerbestimmten Dateipfade oder
Download-URLs. Es werden keine Event-Logos, Claim-Zahlen oder Freischaltungen
erfunden.

Die Schriftwahl enthält Standard, Fett/Sans, Fett/Serif, Schreibschrift und
Monospace. Die alternativen Schriften werden als gestaltete Unicode-Buchstaben
und Ziffern im tatsächlichen Server-Nickname umgesetzt. Umlaute und andere
Sonderzeichen werden unverändert übernommen. Der normale Ausgangsname bleibt
gespeichert und wird im Editor angezeigt, solange der tatsächliche Nickname
dem gespeicherten Stil entspricht. Ein außerhalb des Dashboards geänderter
Nickname wird als aktueller Name übernommen. Die API begrenzt Namen auf 32
Zeichen und validiert die verfügbaren Stilwerte.

Einfarbig, Leuchten und Farbverlauf sowie die Farbwahl mit eigenem Popup,
Palette, nativer Farbauswahl und HEX-Feld gestalten die Dashboard-Vorschau.
Diese Werte werden pro Server gespeichert. Sie setzen keinen nativen
Discord-Anzeigenamenstil: die vorhandene Bot-API und SDK bieten dafür keine
bestätigte Unterstützung. Diese Grenze steht im Stilbereich und unter der
Vorschau. Es werden keine unbestätigten Font-/Effekt-IDs an Discord geschickt.

`Bio speichern` übernimmt nur die Bio. `Stil speichern` übernimmt den Stil
und gegebenenfalls den geänderten Namen. Andere Bild- und Bioentwürfe bleiben
erhalten. `Alles speichern` sendet die geänderten Felder; nicht bearbeitete
Bilder werden nicht entfernt. Bilder lassen sich nun ausdrücklich entfernen
oder als Entwurf verwerfen. Eine neue Datei desselben Namens kann erneut
gewählt werden. Dateiart und 8-MB-Grenze werden vor dem Einlesen geprüft.

Zurücksetzen entfernt Server-Nickname, Avatar, Banner und Guild-Bio bei
Discord und löscht Logo- und Stilwahl im gespeicherten Design nach erfolgreicher
API-Antwort. Die Freischalttabelle bleibt erhalten. Die vorhandenen Premium-,
Inhaber-/Freischalt- und Proxy-Zugriffsprüfungen gelten auch für die neuen
Felder. `may_edit` berücksichtigt nun zusätzlich die bereits beim Speichern
geprüfte Inhaber-/Freischaltbedingung. Ungespeicherte Änderungen erhalten eine
Anzeige und einen Schutz beim Neuladen oder Schließen des Browserfensters;
dies ist kein neuer Navigationsschutz für interne Seitenwechsel.

Die bestehende Datenbank `db/guild_design.db` erhält automatisch ergänzende
Spalten für Bio, Logo-ID und Stil-JSON. Bestehende Designwerte, Freischaltungen
und Änderungsinformationen bleiben erhalten. Nach einer Discord-Änderung
verwendet die Antwort den vom SDK zurückgegebenen Member für die aktuellen
Bildadressen, statt auf eine spätere Cache-Aktualisierung zu warten.

Durchgeführt: Produktionsbuild mit Typprüfung, Prettier-Formatierung,
Python-Syntaxprüfung der beiden geänderten Backenddateien, statische Durchsicht
der SDK-Unterstützung, Zugriffsprüfungen, Logo-Dateien, API-Felder, Teilupdates
und responsiven CSS-Regeln sowie git diff --check. Keine Browser-, Datenbank-,
Funktions- oder Live-Tests ausgeführt. Keine echten Profiländerungen ausgelöst.
Der Build meldet weiterhin img- und bestehende Hook-Hinweise anderer Komponenten.

## Homepage anhand der Vorlagen überarbeitet und wieder dunkel gestaltet

Die Homepage verwendet einen offenen zweispaltigen Einstieg mit großer
Überschrift links und einer Cloudy-Illustration rechts. Unter Cloudy steht
eine kleine lokale Wegweiser-Demo mit schwarzem Eingabefeld und Senden-Knopf.
Sie erkennt die Beispiele Befehle, Teamliste und To-do. Befehle verlinken auf
die vorhandene Befehlsseite; Teamliste und To-do verweisen zunächst auf die
Serverauswahl im Dashboard. Unbekannte Eingaben erhalten einen Hinweis auf
die unterstützten Beispiele. Die Demo sendet keine Nachricht an Discord und
führt keine Serveraktion aus; sie verwendet keinen neuen KI-Endpunkt.

Die vorgestellten Server und Kennzahlen kommen weiterhin aus den bestehenden
öffentlichen APIs. Das Feature-Raster bleibt vorhanden. Danach folgen ein
eigener Cloudy-Abschnitt mit Direktlinks, eine größere illustrative
Dashboard-Vorschau, die Einrichtungsschritte, Premium, FAQ und der Abschluss.
Die statischen Cloudy-Illustrationen verwenden die vorhandenen Vektorteile
mit Krone, Brille und Regenmantel. Sie erzeugen keinen weiteren frei bewegten
Begleiter und ändern keine persönlichen Cloudy-Einstellungen.

Die bisher hell gefüllten Einladungs- und Kaufbuttons sowie der Modul-
Lauftextstreifen verwenden nun schwarze Flächen mit weißer Schrift und
dezenten grauen Rahmen. Auch Cloudys Demo-Senden-Knopf ist schwarz.
Premium- und Abschlusskarten verwenden die dunkle Fläche `#0D0E0E` ohne
helle Flächenverläufe. Der Premiumrahmen bleibt dezent. Server-Icons ohne
Bild verwenden neutrale graue Farben statt Blau. Die öffentlichen Navigation
und ihr Einladungsbutton sind ebenfalls dunkel; Hover-Zustände verwenden
dunkle Grautöne und gut erkennbare Rahmen.

Auf der Homepage enthält die Navigation die Ziele Dashboard, Cloudy,
Einrichtung, Premium und FAQ. Cloudy und Einrichtung haben passende
Abschnittsanker. Team, Wachstum und Profil bleiben zusätzlich im mobilen
Menü erreichbar; die anderen öffentlichen Seiten behalten ihre bisherigen
Navigationsziele. Die globale Navigation bleibt auf Dashboard-Routen verborgen.

Mobil werden Einstieg und Cloudy-Karte einspaltig, Illustrationen begrenzt
und die große Dashboard-Vorschau innerhalb des Bildschirms umgebrochen.
Das Demo-Eingabefeld verwendet auf Handys 16px Schrift. Die vorhandenen
Fokusmarkierungen, FAQ-Schalter, reduzierte Bewegung, Sprachwahl und
öffentlichen Hintergrundpunkte werden weiterverwendet.

Durchgeführt: Produktionsbuild mit Typprüfung, Prettier-Formatierung,
statische Durchsicht der Farben, Abschnittsanker, Links, Illustrationen und
responsiven CSS-Regeln sowie git diff --check. Keine Browser-, Funktions-
oder Live-Tests ausgeführt. Der Build meldet weiterhin Hinweise zur
img-Verwendung und bestehende Hook-Hinweise anderer Komponenten.


## Animierten Banner am Anfang der Homepage wiederhergestellt

Der oberste Homepage-Abschnitt zeigt wieder den vorhandenen animierten
Wolkenbanner mit CloudTIX-Logo, dunkler Textüberlagerung und Logo-Emblem.
Überschrift, Einladung und Dashboard-Zugang stehen wie zuvor im Banner.
Auf Handys steht das Bannerbild über dem Text; das zusätzliche Logo-Emblem
ist dort verborgen. Bei bevorzugter reduzierter Bewegung verwendet das
Banner das vorhandene Standbild statt des GIFs.

Die neue Cloudy-Illustration und lokale Wegweiser-Demo im Einstieg wurden
durch den bisherigen Banner ersetzt. Nicht mehr verwendete Demo-Stile und
die Demo-Komponente wurden entfernt. Alle Abschnitte nach dem Einstieg
bleiben unverändert: Kennzahlen, vorgestellte Server, Features, Cloudy-Karte,
Dashboard-Vorschau, Einrichtung, Premium, FAQ und Abschluss. Die schwarzen
Buttons, dunklen Flächen und die öffentliche Navigation bleiben erhalten.

Durchgeführt: Produktionsbuild mit Typprüfung, Prettier-Formatierung,
statischer Vergleich aller Homepage-Abschnitte nach dem Banner mit dem
vorherigen Commit, Durchsicht der responsiven Banner-Regeln und Bilddateien
sowie git diff --check. Tester-Archiv von 749 auf 750 Einträge ergänzt;
alle bisherigen Einträge samt vollständigen Beschreibungstexten erhalten.
Keine Browser-, Funktions- oder Live-Tests ausgeführt. Der Build meldet
weiterhin img-Hinweise und bestehende Hook-Hinweise anderer Komponenten.
