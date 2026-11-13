# Nutzer-Dashboard: freigegebener Tab-Audit

Geprüfter Stand: `9d56333d5b6f68b82229a0b56e2bba413a648232`.
Dieser Ausgangsaudit wurde vor den Änderungen erstellt und anschließend vom Nutzer einschließlich Sidebar freigegeben. Die Befunde und die rechte Tabellenspalte dokumentieren den damaligen Zustand und die freigegebene Richtung. Umsetzung und tatsächliche Prüfungen stehen in [user-dashboard-design.md](user-dashboard-design.md).

## Umfang und Nachweis

- 75 Nutzer-Routen im Quelltext und ihren Komponenten einzeln erfasst.
- 74 Oberflächen mit den tatsächlichen Komponenten in Chromium bei **1440 × 1000 px** geöffnet; zusätzlich die erwartete Weiterleitung von `/dashboard` nach `/dashboard/guilds` geprüft.
- 43 zusätzlich geöffnete lokale Tab-Zustände. Kein horizontaler Seitenüberlauf und keine unerwarteten JavaScript-Seitenfehler in diesen geprüften Desktop-Zuständen.
- Ausschließlich synthetisches Konto und synthetische API-Daten; externe Browseranfragen gesperrt. Keine echte Discord-Anmeldung, keine Produktionsdaten, keine Speicherung, Veröffentlichung, Moderation oder Bezahlung.
- Keine Bildschirmfotos, Videos oder HTML-Exporte. Das globale Admin-Dashboard und die öffentliche Website sind ausgenommen. Der Nutzer-Tab „Server-Verwaltung“ ist Bestandteil des Audits.
- RP-Assistent und Partnerschaften wurden nach Ergänzung fehlender lokaler Testdaten erneut mit ihren tatsächlichen Komponenten geprüft. Die zunächst gesehenen lokalen Fehlerzustände sind keine bestätigten Produktionsfehler.
- Premium-/Rollen-Gates, leere Daten und geladene Daten richten sich nach dem jeweiligen Testsatz. Owner-Konsole, dynamischer Vorlagenkatalog, sämtliche Dialogvarianten, echte OAuth-Läufe und alle denkbaren Datenmengen sind damit nicht vollständig funktional verifiziert. Die jeweiligen Einschränkungen stehen bei den Tabs.

## Ergebnis

**Gezielter Feinschliff auf der bestehenden Graphitgestaltung.** Navigation, gemeinsame Schriftgrößen und grundlegende Karten sind bereits deutlich vereinheitlicht. Die verbleibenden Probleme liegen in einzelnen Tabs und in einigen gemeinsam verwendeten Komponenten.

### Zuerst beheben

1. **Doppelte sichtbare H1-Titel:** Case-Menü („Case-Menü · Beta“ / „Case-Menü“), Roblox-Nicknames („Spitznamen“ / „Nicknames“), KI-Chat („KI-Chat“ / „Ein Kanal. Gute Gespräche.“), Server-Premium („Server-Premium“ / „Mehr für deinen Server.“). Bei Team-Update und Prüfen & Freigeben wiederholen zusätzliche Bereichsüberschriften den Seitentitel. Die erste gemeinsame CSS-Anpassung löst diese tatsächlichen DOM-Duplikate noch nicht zuverlässig. Geplant: die jeweilige Komponente an den gemeinsamen Seitenkopf anbinden.
2. **Lesbarkeit:** Musik enthält 9-px-Bedienlabels; Abmeldungs-Hilfen messen teils 10,4 oder 11 px. Weitere tab-eigene Formulare verwenden kleine Hinweise und Metadaten. Bedientexte auf 13–14 px, sekundäre Metadaten mindestens 12 px. Kleine Texte innerhalb einer ausdrücklich erkennbaren Discord-Vorschau werden separat bewertet und nicht pauschal als Fehler gezählt.
3. **Gemeinsamer Modulstatus:** Die häufig wiederholte Aktivierungsleiste enthält 11-px-Hinweise und eine weitere Aktivierungsaktion. Ein kompakter Status mit vorhandener Umschaltfunktion gehört konsistent an den Seitenkopf; echte Warnungen, Lade- und Fehlerzustände bleiben deutlich.
4. **Begriffe:** Discord-Nickname-Regeln und Roblox-Verknüpfungen klar benennen. Dashboard-KI und Discord-KI-Chat nach ihrer jeweiligen Aufgabe erklären. „EINRICHTUNG“ normal schreiben.
5. **Komplexe Formulare:** Tickets, Statistiken, Teamliste, Team-Update, Nachrichteneditoren und Support-Warteraum brauchen jeweils eine eigene klare Gewichtung ihrer vorhandenen Inhalte. Vorhandene Abschnittsreihenfolge und Funktionen bleiben erhalten; innerhalb der Abschnitte werden Abstände, Ausrichtung und Gewichtung präzisiert.

### Beibehalten

Die ruhige Grundpalette, bestehende Suche und Sidebar-Funktionen, die größere Aktivitätsgrafik, sinnvolle Statusfarben, Tastaturfokus, Speicherfeedback, Cloudy und Weihnachtsoption. Produkt-/Discord-Vorschauen, vom Nutzer eingegebene Texte, Premium-Grenzen und alle Berechtigungs-/Sicherheitsprüfungen bleiben erhalten. Die Backup-Branch `backup/user-dashboard-before-unslop-807cf8b4` bleibt unverändert.

## Vorgeschlagene Richtung

- **Produkt:** Discord-Serververwaltung für Inhaber und Teams, mit einer verständlichen Oberfläche pro Aufgabe.
- **Charakter:** ruhig, präzise, freundlich.
- **Welt:** eine verlässliche Serverzentrale: Graphitflächen, klare Tabellen und gut lesbare Formulare.
- **Schwerpunkte:** pro Tab die tatsächliche Hauptaufgabe – Nachricht, Regel, Liste, Statistik oder Gespräch – sichtbar führen lassen.
- **Signatur:** Cloudy bleibt der CloudTIX-Markencharakter; reale Statuspunkte und verständliche Zustandsmeldungen ergänzen ihn.

Gemeinsame Zielwerte: 24 px Abstand zwischen Arbeitsgruppen, 16–24 px Karteninnenabstand je Dichte, 8 px Kontrollradius, 16 px Kartenradius, 28–36 px Seitentitel und Schriftgewicht 500; bis 600 für echte Hervorhebung. Keine neuen Bibliotheken oder generierten Bilder erforderlich. Keine Produktfunktionen hinzufügen oder entfernen.

## Einzelprüfung: alle Nutzer-Tabs

Die sechs persönlichen/Einstiegsrouten stehen zuerst. Bei Serverseiten bezeichnet der Pfad in der zweiten Tabelle den Abschnitt unter `/dashboard/guild/[guildId]`. Jeder Befund bezieht sich auf den geprüften Zustand; die rechte Spalte ist die vorgeschlagene Änderung, noch keine Umsetzung.

### Persönliche Seiten und Einstieg

| Tab / Route | Befund | Vorgeschlagene Richtung |
| --- | --- | --- |
| **Dashboard-Einstieg** · `/dashboard` | Weiterleitung zur Serverauswahl bestätigt; keine eigene Oberfläche. | Weiterleitung beibehalten; hier keinen zusätzlichen Begrüßungsbildschirm einführen. |
| **Deine Server** · `/dashboard/guilds` | Suche, Serverkarten und Gruppen sind bereits ruhig; in der Testansicht keine auffälligen Kleintexte. | Bestehende Auswahl erhalten; Trefferzahl und leere Suchzustände knapp halten. |
| **Meine Schichten** · `/dashboard/shifts` | Wochenübersicht, Historie und Planung stehen gemeinsam auf der Seite; sieben Kleintext-Fundstellen. | Aktuellen Schichtzustand, Wochenwerte und vorhandene Historie klar gewichten; Kalenderdetails lesbarer. |
| **Konto-Premium** · `/dashboard/premium` | Konto, drei Serverplätze und Boost-Angebote sind unterscheidbare Aufgaben auf einer Seite. | Laufzeit und Belegung als Übersicht, Serverplätze als Liste, Boost-Einlösung als eigener Abschnitt; Bedingungen vollständig erhalten. |
| **Beta-Bewerbung** · `/dashboard/premium/beta` | Zusätzliche Überschrift „Beta-Phase — mit 20 % Rabatt“ neben dem Formular. | Formular und Antragsstatus führen; Rabatt nur als fachlich bestätigte Nebeninformation. Vom Server-Beta-Zugang sprachlich unterscheiden. |
| **Persönliche Planung & Team** · `/dashboard/operations` | Kalender, Schichtangebot und Buchungen sind vorhanden; mit gültigem Server-Link geöffnet. | Gemeinsame Kalender-/Listenstruktur mit den Server-Teamseiten verwenden; fehlenden Server-Kontext als gezielten Hinweis zeigen. |

### Serverseiten

| Tab / Pfad | Befund | Vorgeschlagene Richtung |
| --- | --- | --- |
| **Serverübersicht** · `/` | Die große Aktivitätsgrafik und Modulstatus-Hierarchie funktionieren; Achsen und Nebeninfos enthalten kleine Texte. | Graphikhierarchie erhalten; Achsen, Legende und verbleibende Metadaten gezielt lesbarer machen. |
| **Abmeldungen** · `absences` | Hilfen zur Rolle und Sonderfreigabe messen teils 10,4 px; weitere Hinweise 11 px. | Kanal/Rolle und Verhaltensoptionen als klar getrennte Formulargruppen; Hilfen 13 px; Discord-Vorschau als Vorschau erhalten. |
| **Sonderabmeldungen** · `absences/special` | Freigabeformular, Ablaufhilfe und Anfragenliste sind vorhanden; mehrere kleine Hilfstexte. | Grenze, Kanal und Freigaberollen als zusammengehörende Einrichtung; Anfragestatus tabellarisch und mit normal großen Erläuterungen. |
| **Aktivitäts-Check** · `activity-check` | Eigenes Konfigurationsformular, Panel-Vorschau und Ergebnisbereich; nur gemeinsame Statusleiste als Kleintext auffällig. | Anordnung erhalten; Regeln als kompaktes Formular, vorhandene Ergebnisse als Liste; gemeinsame Statusleiste vereinheitlichen. |
| **Server-Verwaltung im Nutzer-Dashboard** · `admin-dashboard` | Mitglieder-, Rollen-, Kanal- und Sicherheitsbereiche sind eine eigene Verwaltungsoberfläche; kleine Metadaten. | Bestandsdaten in lesbaren Tabellen, Aktionen am jeweiligen Datensatz; riskante Aktionen als solche erkennen lassen. Das globale Admin-Dashboard bleibt ausgenommen. |
| **Dashboard-KI** · `ai` | Eigenständiger Chat für Serveränderungen; nicht dieselbe Aufgabe wie der Discord-KI-Chat. | Gespräch und bestehende Änderungsbestätigung führen; Zweck im Titel/Untertitel eindeutig von KI-Chat unterscheiden. |
| **Discord-KI-Chat** · `ai-chat` | Zwei sichtbare H1: „KI-Chat“ und „Ein Kanal. Gute Gespräche.“ | Ein Seitentitel; Kanal und Persönlichkeit als Formularkern, Wissen darunter; Credits als ruhige Seitenübersicht. |
| **Anonymer Chat** · `anonchat` | Eigener Konfigurations-/Protokollbereich; im Ausgangszustand nur gemeinsame Statusleiste als Kleintext auffällig. | Kanalauswahl, Protokoll und Sperrliste gestalterisch gleich behandeln; personenbezogene Inhalte und Zugriffe erhalten. |
| **Anti-Nuke** · `antinuke` | Schutzbereiche und Untertabs vorhanden; aktive Filter können einen leeren Trefferzustand zeigen. | Schutzregeln als übersichtliche Gruppen; Filterergebnis und wirklich fehlende Konfiguration klar unterscheiden; Warnungen an der betroffenen Regel. |
| **Einsprüche** · `appeals` | Moderationsfälle und Einsprüche verwenden die Operations-Oberfläche. | Fallliste und vorhandene Detailprüfung gewichten; Status, Bearbeiter und Entscheidung an festen Positionen. |
| **Bewerbungen** · `applications` | Formular-/Panelansicht enthält viele kleine Beschriftungen; Beispielinhalt „Join our team“ ist Vorschauinhalt. | Vorhandene Einrichtung und eingegangene Bewerbungen als eigene Arbeitsbereiche; Formularfelder lesbarer; eigene Texte unverändert lassen. |
| **AutoMod** · `automod` | Regelgruppen, Sanktionen und Untertabs sind vorhanden; mehrere 11-px-Hilfen. | Regeln mit konsistenten Optionen pro Gruppe; Sanktionen in derselben Gruppe; kürzere Hilfen mit 13 px statt zusätzlicher Dekoration. |
| **Auto-Reaktionen** · `autoreact` | Kompaktes Formular mit Erklärung; keine zusätzlichen auffälligen Kleintexte außerhalb der gemeinsamen Leiste. | Bestehende Auslöser/Reaktionen als gleichmäßig ausgerichtete Zeilen; Erklärung als kleine normale Hilfefläche. |
| **Autoresponder** · `autoresponder` | Erstellen und vorhandene Antworten stehen zusammen; einzelne kleine Beschriftungen. | Auslöser, Antwort und bestehende Liste mit gleicher Feldbreite; Beispiele von tatsächlich gespeicherten Antworten unterscheiden. |
| **Auto-Rolle** · `autorole` | Wenig Konfiguration, jedoch mehrere kleine Rollen-/Hilfsbeschriftungen. | Ein kompaktes Rollenformular; bestehende Zuweisungen gut lesbar; keine zusätzliche große Dekorkarte nötig. |
| **Server-Sicherungen** · `backup` | Sicherungen, Wiederherstellung und ein zusätzlicher allgemeiner Erklärungstitel konkurrieren. | Neue Sicherung und vorhandene Sicherungen führen; Wiederherstellung mit klarer Bestätigung; technische Details bei den jeweiligen Einträgen. |
| **Booster** · `booster` | Rollen-/Bonusoptionen enthalten kleine Zusatztexte. | Bestehende Vorteile als Formularzeilen, Rollen sichtbar zugeordnet; Beschriftungen und Hinweise vergrößern. |
| **Bot-Logs** · `botlogs` | Ruhige Protokollansicht ohne zusätzliche sichtbare Kleintext-Auffälligkeit im geprüften Zustand. | Grundaufbau beibehalten; Filter, Zeitraum und Fehlermeldung aus einem gemeinsamen Tabellen-/Listenmuster. |
| **Case-Menü** · `case-menu` | Zwei sichtbare H1: „Case-Menü · Beta“ und „Case-Menü“; Kanalmodus-Hilfen 11 px. | Ein Titel mit sachlichem Beta-Status; Erfassung und Kanalrouting zusammen, Moderator-DMs als eigener Block; Vorschau nachgeordnet. |
| **Eigene Nachricht** · `compose` | Nachrichtenerstellung und gespeicherte Codes; mehrere kleine Metadaten. | Vorhandenen Editor als Hauptfläche, Vorschau daneben; Codes darunter als lesbare Liste; Nutzernachrichten nicht stilistisch umschreiben. |
| **Zählen** · `counting` | Viele Beschriftungen/Erklärungen sind klein, obwohl die Aufgabe überschaubar ist. | Kanal und vorhandene Regeln in kompakten Gruppen; Zahlen und Fehlverhalten deutlich zuordnen; größere Hilfen. |
| **Eigener Bot** · `custom-bot` | Übergeordneter Titel und weiterer „Custom Bot“-Kontext; Hosting-Anleitung ist umfangreich. | Verbindung, Einladungslink und Hosting-Schritte als klar erkennbare vorhandene Abschnitte; doppelte Benennung vereinheitlichen. |
| **Eigene Befehle** · `custom-commands` | „Benutzerdefinierte Befehle“, „Befehlsersteller“ und „Commands“ mischen Begriffe. | Einheitlich „Befehle“; vorhandene Präfix-/Slash-/Textauswahl im Ersteller; Liste separat und ohne zusätzliche Werbetexte. |
| **Eigene Rollen** · `customroles` | Kompakte Rollenoptionen; einige kleine Metadaten. | Vorhandene Rollen-/Zugriffswerte zeilenweise ausrichten; keine zusätzliche neue Ansicht erforderlich. |
| **Dashboard-Zugriff** · `dashboard-access` | Rollen und einzelne Nutzer sind bereits getrennt; kein großer Umbau belegt. | Aufteilung erhalten; Berechtigungsumfang gut lesbar an den jeweiligen Einträgen; neue/destruktive Aktionen nicht hervorheben wie harmlose Navigation. |
| **Server-Design** · `design` | Premium-/Zugriffszustand und Designbereich im Prüfstand vorhanden; eigene Discord-Vorschauen dürfen nicht neutralisiert werden. | Eingabefelder und Auswahlcontrols vereinheitlichen; echte Name-/Font-/Farb-/Banner-Vorschauen und Premium-Sperre erhalten. |
| **Notfallmodus** · `emergency` | Normalbetrieb, manuelle Steuerung und berechtigte Konten sind bereits klar benannt. | Normalzustand kompakt halten; bestehende Aktivierung und Auswirkungen deutlich zuordnen; semantische Warnfarben erhalten. |
| **Gewinnspiele** · `giveaways` | Erstellung und laufende Gewinnspiele teilen die Seite; kaum eigene Kleintext-Auffälligkeiten. | Vorhandene Erstellung als Formular, laufende Einträge als Statusliste; Zeitpunkt und Teilnahmebedingungen klar ausrichten. |
| **Hilfe & Support** · `help` | Mehrere Einstiegshilfen und Rechtehinweise können die eigentliche Unterstützung nach unten schieben. | Bestehende Hilfethemen kompakter gruppieren; konkrete Supportfälle und Rechteprüfung erkennbar halten; kleinere Nebenlabels anheben. |
| **Honeypot** · `honeypot` | Schutzstatus, Köderkanal und Softban sind sachlich aufgebaut. | Struktur erhalten; Erklärung der vorhandenen Wirkung am Schalter; Warnungen gezielt im betroffenen Abschnitt. |
| **Sprach-Rolle** · `invcrole` | Kompaktes Kanal-/Rollenmodul mit einigen kleinen Erläuterungen. | Vorhandene Kanal/Rollen-Zuordnungen in einheitlichen Zeilen; Trennung von Auswahl und Wirkung verdeutlichen. |
| **Einladungs-Bestenliste** · `invites` | Rangliste und Tracking-Erklärung sind bereits überschaubar. | Rang, Mitglied und bestehende Einladungszahlen als sauber ausgerichtete Spalten; Hilfebereich knapp halten. |
| **Temporäre Sprachkanäle** · `j2c` | Kanal-/Vorlagen-/Verhaltensoptionen mit zahlreichen kleinen Zusatzlabels. | Bestehende Optionen in nachvollziehbare Abschnitte gliedern; Kanalnamen-/Vorlagenvorschau klar absetzen; Hilfen größer. |
| **Jail** · `jail` | Moderationszustand und betroffene Mitglieder sind bereits erkennbar. | Statusliste und vorhandene Steuerung beibehalten; Berechtigungs- und Wiederherstellungshinweise direkt bei der Aktion. |
| **Beitritts-DM** · `joindm` | Nachrichteneditor mit zahlreichen kleinen Labels und Hinweisen. | Editor und vorhandene DM-Vorschau klar gewichten; Variablenhilfe normal lesbar; Nachricht des Serverinhabers unverändert. |
| **Abschied** · `leave` | Viele kleine Editor-/Vorschautexte, wie im Begrüßungseditor. | Dasselbe Feld-/Variablen-/Vorschaumuster wie Begrüßung verwenden; Preview-Typografie weiterhin Discord-getreu. |
| **Level-System** · `leveling` | Mehrere Kennzahlen und kleine XP-/Mitgliederbeschriftungen. | Bestehende Einstellungen, Belohnungen und Multiplikatoren klar gewichten; Nebenkennzahlen kompakter, Hilfen lesbarer. |
| **Level-Bestenliste** · `leveling/leaderboard` | Ranglistenansicht ist bereits überschaubar. | Vorhandene Suche/Filter und Rangliste beibehalten; Level/XP als ausgerichtete tabellarische Zahlen; leeren Trefferzustand eindeutig. |
| **Logging** · `logging` | Ereignisauswahl enthält zahlreiche kleine Beschriftungen. | Vorhandene Ereignisse als gut lesbare Gruppen mit gleichmäßiger Kanalzuordnung; Status als kurzer Hinweis. |
| **Musik** · `music` | Beschriftungen wie Zustand/Wiedergabelisten/Dauerbetrieb messen 9 px. | Vorhandenen Player und Warteschlange als Hauptaufgabe; Sprachkanal/Listen/Einstellungen klar trennen; Bedientexte mindestens 13 px. |
| **Discord-Nicknames** · `nickname` | Regeln für die tatsächliche Änderung des Discord-Namens; Bezeichnung kann mit Roblox-Nicknames verwechselt werden. | Eindeutig „Discord-Nicknames“; bestehende Regel-/Vorschaufläche und Prioritäten lesbar halten. |
| **Roblox-Nicknames** · `nicknames` | Zwei sichtbare H1: „Spitznamen“ und „Nicknames“; derselbe Wortstamm wie das Discord-Modul. | Ein Titel „Roblox-Verknüpfungen“ oder „Roblox-Nicknames“; Panelkonfiguration und vorhandene Zuordnungsliste getrennt gewichten. |
| **Nachtmodus** · `nightmode` | Zeitsteuerung, Kanäle und manuelle Steuerung sind schon sinnvoll getrennt. | Vorhandene Zeit-/Kanalzuordnung erhalten; Zeitzone und manuellen Zustand im gleichen Formularrhythmus zeigen. |
| **Ohne Präfix** · `noprefix` | Kompaktes Berechtigungs-/Nutzermodul; einzelne kleine Texte. | Bestehende Freigaben als Liste mit lesbarer Bedeutung; Begriffe Präfix/Prefix vereinheitlichen. |
| **Benachrichtigungen** · `notify` | Quellen und Zielkanäle haben kleine Zusatzbeschriftungen. | Vorhandene Quellen-/Kanalzeilen gleich aufbauen; laufende Zustände und Fehler direkt an der jeweiligen Quelle. |
| **Owner-Konsole im Serverbereich** · `owner-operations` | Der berechtigungsgeschützte Zustand ist sichtbar; kein eigener vollständiger Editorzustand für das synthetische Konto. | Zugriffssperre erhalten; freigeschaltete Oberfläche ausschließlich anhand ihrer bestehenden Support-/Betriebsdaten gestalten. Keine Rechte erweitern. |
| **Partnerschaften** · `partnerships` | Partnerschaftsprofil, Empfang von Anfragen, Partnerliste und Audit sind vorhanden; die Grundgestaltung passt bereits. | Bestehende Konfiguration und Transaktionsstatus klar trennen; Anfrage-/Partnerkarten einheitlich ausrichten, Status und Bestätigungen unverändert erhalten. |
| **Server-Premium** · `premium` | Zwei sichtbare H1: „Server-Premium“ und „Mehr für deinen Server.“; mehrere erklärende/werbliche Abschnitte. | Ein sachlicher Titel; Status/Laufzeit, Zuweisung, Werbebanner-Schalter und Ablaufverhalten gewichten; Leistungs- und Rechtstexte inhaltlich erhalten. |
| **Reaktions-Rollen** · `reactionroles` | Mehrere kleine Beschriftungen im Rollen-/Panelbereich. | Vorhandene Nachricht-, Reaktions- und Rollen-Zuordnung im gleichen Raster; Discord-Vorschau getrennt lassen. |
| **Prüfen & Freigeben** · `review` | Seitentitel und gleichlautende Bereichsüberschrift wiederholen den Kontext. | Ein klarer Einstieg; vorhandenen Simulator, Rollen-Auswirkung und Änderungspaket als unterscheidbare Arbeitsblöcke. |
| **RP-Assistent** · `rp-assistant` | Quellen, Team/Fragekanal und Antwortinhalt sind bereits als drei konkrete Einrichtungsschritte aufgebaut. | Grundstruktur behalten; Quelle/Vertrauensstatus/Scanfortschritt lesbarer angleichen; Profile, Wissen und Audit als Listen statt neue Dekorkarten. |
| **Server-Statistiken** · `server-stats` | Viele parallel aufgebaute Zählerkarten und kleine Beschriftungen; 47 Kleintext-Fundstellen einschließlich Vorschau. | Vorhandene Zähler kompakter und gleichmäßig gruppieren; Namen/Status normal lesbar; Discord-Zähler-Vorschau als solche erhalten. |
| **Server-Einstellungen** · `settings` | Oberer Titel „Einstellungen“ plus „Servereinstellungen“; Gruppenfilter enthält „Alle (0)“ im leeren Testsatz. | Kontext nicht doppelt erklären; bestehende Suche und Gruppenfilter erhalten; Feldgruppen, Änderungen und Speicherstatus klar zuordnen. |
| **Einrichtung** · `setup` | Der sichtbare Seitentitel lautet vollständig „EINRICHTUNG“, darunter „Dein Server-Setup“. | Ein normal geschriebener Titel „Einrichtung“; Sprache und Präfix als die beiden vorhandenen Hauptentscheidungen. |
| **Schichtsystem** · `shifts` | Schichtkonfiguration und persönliche/teambezogene Statistik teilen die Oberfläche. | Vorhandene Einrichtung, aktuelle Schicht und Verlauf optisch sauber trennen; Status/Historie nicht mit Konfiguration konkurrieren lassen. |
| **Speedrun** · `speedrun` | Kompaktes berechtigungsabhängiges Modul; kein größerer zusätzlicher Designfehler belegt. | Bestehende Freigabe-/Kanal-/Werteübersicht erhalten; nur gemeinsame Typografie und Zustände angleichen. |
| **Sticky-Nachricht** · `sticky` | Editor, Live-Vorschau und vorhandene Nachrichten; mehrere kleine Nebenlabels. | Editor als Hauptfläche; vorhandene Vorschau daneben, gespeicherte Einträge darunter als Liste; Vorschauinhalt erhalten. |
| **Support-Warteraum** · `supportqueue` | Einrichtung, Checkliste und Fachgebiete/Termine bilden eine umfangreiche Seite. | Vorhandene Einrichtung und Betriebsdaten unterschiedlich gewichten; nächste Schritte als kompakte Liste; Termine strukturiert halten. |
| **Teamliste** · `teamlist` | Darstellung, Abschlussbild und Team-Ebenen verwenden viele kleine Texte. | Vorhandene Ebenen/Rollen als konsistent ausgerichtete Zeilen; Bild/GIF und Vorschau nachgeordnet, Bedientexte größer. |
| **Team-Update** · `teamupdate` | Seitentitel und gleichnamige Bereichsüberschrift; viele kleine Hilfen/Metadaten. | Bestehende Kanal-, Rollen- und Nachrichtenkonfiguration klar gliedern; eine Titelhierarchie; Vorschau und Freigabewirkung erhalten. |
| **Vorlage hochladen** · `template-upload` | Zusätzlicher Einführungstitel und viele Freigabe-/Inhaltshinweise neben dem Uploadformular. | Bestehende Metadaten, Auswahl der Inhalte und Freigabe als Formularabschnitte; Hinweise bei den jeweiligen Feldern. |
| **Community-Vorlagen** · `templates` | Filter-/Einführungskontext plus ein sichtbarer Ladezustand; der dynamische Katalog ist durch Testdaten begrenzt. | Vorhandene Suche/Filter führen; Lade-, Leer- und Fehlerzustände unterscheiden; Raster erst mit vollständig geladenen Vorlagen abschließend bewerten. |
| **Tickets** · `tickets` | Viele Editorgruppen mit Titel, Untertitel und zusätzlichen kleinen Badges. | Vorhandenen Panelbaum erhalten; Gruppentitel kompakt, Details im jeweiligen Editor; Speicher-/Publizieraktionen eindeutig; keine Discord-Texte ändern. |
| **To-do** · `todo` | Aufgabenkarte und automatische Löschregeln sind getrennte Konfigurationsaufgaben. | Bestehende Aufgaben-/Panelkonfiguration führen; Löschfristen als klar erkennbaren Bereich mit Wirkungshinweis belassen. |
| **Einladungs-Tracking** · `tracking` | Logging-Konfiguration und ein allgemeiner Informationsabschnitt; überschaubare Oberfläche. | Vorhandene Ziel-/Loggingeinstellungen im Formularrhythmus; Trackingzustand sachlich zeigen, Information nicht als konkurrierende Hauptkarte. |
| **Vanity-Rollen** · `vanityroles` | Rollen-/Bedingungsoptionen mit kleinen Zusatzbeschriftungen. | Bestehende Bedingung/Rolle-Zuordnungen in einer gut lesbaren Struktur; konsistente Auswahl- und Leerzustände. |
| **Verifizierung** · `verification` | Fünfstufige Konfiguration ist bereits vorhanden; einzelne Großschriftlabels. | Schrittfolge erhalten; aktiven Schritt, Voraussetzungen und vorhandene Vorschau ruhig gewichten. Browser-/VPN-Prüfungen unverändert. |
| **User Pull** · `verification/pull` | Mitgliederstatus und Liste sind vorhanden; Autorisierung ist eine fachliche Voraussetzung. | Autorisierungsstatus sachlich über der vorhandenen Liste; Aktionen beim Datensatz und klare Bestätigung. Keine Sicherheitsprüfung lockern. |
| **Begrüßung** · `welcome` | Editor mit zahlreichen 11-px-Hilfen und separatem Begrüßungsbildbereich. | Kanal, Nachricht/Variablen und vorhandene Vorschau in klaren Gruppen; Bedientexte vergrößern, Vorschautexte originalgetreu. |

## Fundstellen und Prüfdaten

Die folgenden Links sind lesbare Produktquellen, keine vorgeschlagenen Änderungen:

- [dashboard/components/dashboard/dashboard-page-header.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/dashboard-page-header.tsx)
- [dashboard/components/dashboard/guild-module-status.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/guild-module-status.tsx)
- [dashboard/components/dashboard/case-menu-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/case-menu-panel.tsx)
- [dashboard/components/dashboard/nicknames-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/nicknames-panel.tsx)
- [dashboard/components/dashboard/claudex-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/claudex-panel.tsx)
- [dashboard/components/dashboard/server-premium-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/server-premium-panel.tsx)
- [dashboard/components/dashboard/music-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/music-panel.tsx)
- [dashboard/components/dashboard/absences-panel.tsx](/workspace/Claudtix-partnerships/dashboard/components/dashboard/absences-panel.tsx)
- [dashboard/components/dashboard/user-workspace.css](/workspace/Claudtix-partnerships/dashboard/components/dashboard/user-workspace.css)

Vollständige maschinenlesbare Inventare und DOM-Befunde liegen in:

- [Routen-/Komponenten-Inventar](/workspace/user-dashboard-audit-inventory.json)
- [Quelltext-Fundstellen pro Route](/workspace/user-dashboard-audit-source.json)
- [Zusammengeführte Browserbefunde für alle 75 Routen](/workspace/user-dashboard-audit-results.json)

Die Quelltext-Fundstellen enthalten auch historische Klassen, die durch die aktuelle Gestaltung bereits überschrieben werden. Sie werden **nicht** automatisch als sichtbare Fehler gewertet. Gemessene Browserwerte werden im Ergebnisinventar getrennt festgehalten.

## Umsetzung erst nach Antwort

Nach Freigabe werden zuerst die nachgewiesenen gemeinsamen Probleme behoben. Danach folgt jeder Tab einzeln: Abstände, Flächen, Icons, Text, Schrift, Layout, Details, Produktinhalte und nützliche Zustandsanimation. Die vorhandene Marke und sämtliche fachlichen Funktionen bleiben erhalten. Bereits stimmige Tabs bekommen nur begründeten Feinschliff.

Angewendete Methode: **unslop** von Damir Sokolovsky ([@heydamir](https://x.com/heydamir)), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), [Quelle](https://github.com/heydamir/unslop/tree/main/skills/unslop).
Der aufgerufene [SKILL.md](/home/agent/.codex/skills/unslop/SKILL.md) verlangt: „Show the audit and the direction to the user and wait for their answer before editing“. Der Nutzer hat das für diesen Durchgang ausdrücklich wiederholt. Es erfolgen bis zur Antwort keine Produktänderungen und kein Push/Deployment.
