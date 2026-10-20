# CloudTIX Studio für den Testserver

Das neue React-Layout wird ausschließlich unter
`/dashboard/guild/1558791919444697191` und dessen Unterseiten aktiviert.
Andere Server, die Serverauswahl, Konto-, Admin- und öffentliche Seiten
verwenden weiter das bisherige Layout. Die serverseitige Zugriffsprüfung
und die tatsächlichen Modulberechtigungen bleiben wirksam.

Die neu gestaltete, schwebende Graphit-Sidebar enthält die bisherigen Ziele, gruppierte Bereiche,
Modulsuche und eine je Nutzer/Server gespeicherte Desktop-Einklappfunktion.
Die mobile Navigation bietet Fokusbegrenzung, Escape, Scrollsperre und
Bereinigung beim Seitenwechsel. `/` beziehungsweise Strg/Cmd+K öffnet die
Suche; während der Texteingabe wird das Tastenkürzel nicht abgefangen.

Die Übersicht kombiniert große Typografie, ein dezentes Punktraster, metallische
Oberflächen und eine eigene dreidimensionale Ringskulptur. Die Perspektive folgt
dem Mauszeiger mit React-Motion-Federn; es gibt keine React-Renderschleife pro
Animationsframe und keinen zusätzlichen WebGL-Renderer. Der aktive Menüpunkt
wechselt mit einer Layout-Animation. Die Übersicht verwendet echte Server-, Modul-, Premium- und Aktivitätsdaten.
Fehlende Aktivität wird als Lade-/Fehlerzustand mit Wiederholen angezeigt.
Es werden keine Demo-Werte im Produkt verwendet. Die Konfigurationssicherung
und die bestehenden Funktionsformulare bleiben nutzbar. Die Darstellung ist
fest schwarz/grau/weiß, auch bei einer sonst hellen Website-Einstellung;
Discord-Nachrichtenvorschauen behalten ihre tatsächlich eingestellten Farben.

Die bestehenden Modulformulare bekommen eine gemeinsame neue Gestaltung für
Überschriften, Karten, Eingaben und Unterbereiche. Die React-Komponenten und
ihre API-Aktionen bleiben erhalten. Eine lokale MutationObserver-Annotation
markiert Karten, ohne Eingaben zu verschieben oder Eventhandler zu ersetzen.
Die Verifizierungs-Vorschau nutzt auf kleinen Bildschirmen eine einzelne
Grid-Spalte; Desktop-Vorschauen bleiben neben dem Formular sichtbar.

Alle neuen CSS-Regeln sind auf den Server-Container beziehungsweise dessen
zugehörige Popovers begrenzt. Animationen bleiben auf Desktop aktiv; die
gemeinsame Bewegungsrichtlinie gilt für kleine Touch-Geräte. Endlosschleifen
pausieren bei verborgenem Browser-Tab. Deutsch/Englisch folgt der bestehenden
Serversprachauswahl.

Gestalterische Referenzen, ohne übernommene Assets:

- https://motion.dev/docs/react — React-Layout-Animationen und Federn
- https://ui.aceternity.com/components/3d-card-effect — räumliche Oberflächen
- https://r3f.docs.pmnd.rs/advanced/scaling-performance — bedarfsgerechte 3D-Darstellung

Prüfungen:

- `cd dashboard && npx tsc --noEmit`
- `cd dashboard && node --test tests/*.test.cjs`
- `node tools/test_monochrome_workspace.cjs`
- `AUDIT_STRICT=1 node tools/audit_monochrome_tabs.cjs`
- `cd dashboard && npm run build`

Der Browsercheck benötigt Chromium (`/usr/bin/chromium`), Playwright und
esbuild. Der optionale Pfad `CLOUDTIX_BROWSER_TOOLS` verweist auf deren
Installationsverzeichnis. Er rendert das echte Dashboard-Layout und den
echten Team-Update-Editor mit lokalen API-/Sitzungsfixtures; er führt keine
Discord-Aktionen oder Änderungen an produktiven Serverdaten aus. Die
Bildschirmaufnahmen werden im ausgegebenen temporären Ordner gespeichert.

Der vollständige Tab-Audit importiert alle tatsächlichen Server-Seiten und
rendert sie mit expliziten, lokalen API-Modellen. Er prüft Desktop, Mobilgerät,
interne Tabs und Ticket-Akkordeons auf Laufzeitfehler und Seitenüberläufe.
Unbekannte API-Fixtures führen im strikten Modus zum Fehler. Optional begrenzen
`AUDIT_ROUTES='["tickets","verification"]'` die Auswahl und
`AUDIT_LANGUAGE=de` die Sprache. Der nur für den Supportserver zugängliche
Bereich `owner-operations` darf auch auf dem Testserver weiterhin umleiten.
Der Audit bestätigt Darstellung und lokale Interaktionen, keine produktiven
Discord-Aktionen. Ergebnisse stehen in [MONOCHROME_TAB_AUDIT.md](MONOCHROME_TAB_AUDIT.md).
