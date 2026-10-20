# Monochromes Server-Dashboard

Das neue React-Layout wird ausschließlich unter
`/dashboard/guild/1558791919444697191` und dessen Unterseiten aktiviert.
Andere Server, die Serverauswahl, Konto-, Admin- und öffentliche Seiten
verwenden weiter das bisherige Layout. Die serverseitige Zugriffsprüfung
und die tatsächlichen Modulberechtigungen bleiben wirksam.

Die eigene Sidebar enthält die bisherigen Ziele, gruppierte Bereiche,
Modulsuche und eine je Nutzer/Server gespeicherte Desktop-Einklappfunktion.
Die mobile Navigation bietet Fokusbegrenzung, Escape, Scrollsperre und
Bereinigung beim Seitenwechsel. `/` beziehungsweise Strg/Cmd+K öffnet die
Suche; während der Texteingabe wird das Tastenkürzel nicht abgefangen.

Die Übersicht verwendet echte Server-, Modul-, Premium- und Aktivitätsdaten.
Fehlende Aktivität wird als Lade-/Fehlerzustand mit Wiederholen angezeigt.
Es werden keine Demo-Werte im Produkt verwendet. Die Konfigurationssicherung
und die bestehenden Funktionsformulare bleiben nutzbar. Die Darstellung ist
fest schwarz/grau/weiß, auch bei einer sonst hellen Website-Einstellung;
Discord-Nachrichtenvorschauen behalten ihre tatsächlich eingestellten Farben.

Alle neuen CSS-Regeln sind auf den Server-Container beziehungsweise dessen
zugehörige Popovers begrenzt. Animationen bleiben auf Desktop aktiv; die
gemeinsame Bewegungsrichtlinie gilt für kleine Touch-Geräte. Endlosschleifen
pausieren bei verborgenem Browser-Tab. Deutsch/Englisch folgt der bestehenden
Serversprachauswahl.

Gestalterische Referenzen, ohne übernommene Assets:

- https://linear.app/now/behind-the-latest-design-refresh
- https://vercel.com/geist/introduction
- https://vercel.com/geist/colors

Prüfungen:

- `cd dashboard && npx tsc --noEmit`
- `cd dashboard && node --test tests/*.test.cjs`
- `node tools/test_monochrome_workspace.cjs`
- `cd dashboard && npm run build`

Der Browsercheck benötigt Chromium (`/usr/bin/chromium`), Playwright und
esbuild. Der optionale Pfad `CLOUDTIX_BROWSER_TOOLS` verweist auf deren
Installationsverzeichnis. Er rendert das echte Dashboard-Layout und den
echten Team-Update-Editor mit lokalen API-/Sitzungsfixtures; er führt keine
Discord-Aktionen oder Änderungen an produktiven Serverdaten aus. Die
Bildschirmaufnahmen werden im ausgegebenen temporären Ordner gespeichert.
