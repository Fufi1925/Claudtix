# Discord-VR-Kennung

Hauptbot, gehostete Custom-Bots und PC-Host verwenden im gemeinsamen
Bot-Konstruktor `utils.gateway_presence.install()`. Der getrennte Statusbot
installiert denselben Patch; sein Docker-Image enthält dafür die gleiche
eigenständig importierbare Quelldatei.

Beim IDENTIFY-Paket (Gateway-Opcode 2) werden die Client-Eigenschaften auf
`os: android`, `browser: Discord VR` und `device: Discord VR` gesetzt.
Für ältere Property-Namen mit `$browser` wird der `$`-Präfix für alle drei Werte
verwendet. Der Patch gilt für alle Shards und erneute Identifizierungen nach
einem Verbindungsabbruch. Wiederholte Installation wickelt den Sender nicht
mehrfach ein. Andere Opcodes, insbesondere Heartbeats, Presence-Updates und
RESUME, werden unverändert weitergereicht.

Der Patch verändert keine Zugangsdaten, Intents, Shardzuordnungen oder
Aktivitätstexte und schreibt keine Gateway-Payloads ins Log. Fehler und
Rückgabewerte des ursprünglichen Senders werden normal weitergereicht.

„Discord VR“ ist eine Client-Kennung und kein eigener Discord-Online-Status.
Die normale Verfügbarkeit des Hauptbots bleibt `online`; der Statusbot kann
weiter `idle` oder `dnd` anzeigen, wenn sein überwachter Dienst startet oder
ausgefallen ist. Ob und wie Discord die VR-Kennung optisch darstellt, hängt
vom Discord-Client ab und kann durch diesen Code nicht garantiert werden.

Die Änderung greift nach dem nächsten Start beziehungsweise einer neuen
IDENTIFY-Verbindung der geänderten Bot-Version. Lokale Commits allein ändern
den derzeit laufenden Bot nicht.
