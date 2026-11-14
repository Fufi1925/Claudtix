# Owner-Befehlsabgleich

Nach Installation des aktuellen Starters kann eine in `OWNER_IDS` konfigurierte
Person exakt `>synall` senden. Der private Prefix-Trigger funktioniert unabhängig
vom Serverpräfix, auch in einer DM an den Bot. Administratorrechte, die
Serverinhaberschaft und `ADMIN_IDS` berechtigen nicht dazu. Andere Nutzer lösen
weder Antwort noch Befehlsänderung aus. Es wird kein neuer Slash-Befehl angelegt.

Der Abgleich lädt die lokalen eigenen Serverbefehle aus der bestehenden
Konfiguration und synchronisiert zuerst den nicht leeren globalen Befehlsbaum.
Discords Bulk-Upsert aktualisiert gleichnamige Einträge und entfernt veraltete
Einträge in derselben Operation. Es gibt keinen vorangestellten leeren
globalen Sync und kein pauschales Löschen aller Befehls-IDs.

Danach werden die mit dem Bot verbundenen Server geprüft. Veraltete lokale
Registrierungen und alte Kopien globaler Befehle werden bereinigt. Absichtlich
registrierte eigene Serverbefehle und Support-Owner-Befehle bleiben erhalten.
Kopierte globale Command-Objekte werden aus dem Serverbaum entfernt; der
globale Baum bleibt bestehen. Bereits leere Server ohne lokale Befehle
bekommen keinen unnötigen Schreibaufruf. Globale und nicht leere Serverbäume
werden erneut synchronisiert, damit auch geänderte Optionen ankommen.

Ein leerer globaler Baum, ein noch nicht bereiter Bot, fehlgeschlagene
Erweiterungen oder ein fehlender CustomCommandsService stoppen den Lauf.
Nach einem globalen Fehler wird keine Serverbereinigung ausgeführt. Fehlt die
Support-Konsole, wird der offizielle Support-Server ausgelassen. Einzelne
Serverfehler werden im Ergebnis genannt; andere Server werden weiter geprüft.
Discord-Rate-Limits bleiben aktiv, Aufrufe laufen mit Pausen und es gibt nur
einen laufenden Owner-Abgleich. Erneutes Starten ist frühestens nach 60 Sekunden
ab dem letzten Start möglich. Fortschritt und Ergebnis stehen in derselben
Antwort. Discords sichtbare Befehlsauswahl kann verzögert aktualisiert werden.

Der Abgleich ersetzt keine Funktionsprüfung jedes Befehls. Er gleicht den
geladenen, registrierten Befehlsstand ab und greift nur auf diese Anwendung zu.

## Team-Befehle und Unknown interaction

Die fünf Team-Befehle bestätigen die Discord-Interaktion vor der ersten
Datenbankabfrage mit einem privaten Defer. Validierungsfehler bearbeiten diese
bestätigte Antwort. Dadurch kommt insbesondere die Antwort bei `/teamkick`
ohne passende Teamrollen nicht erst nach den Settings-/Vorlagenabfragen als
verspätete Erstbestätigung. Nachträgliche doppelte Defers sind entfernt.
Rollen-, Hierarchie-, Benutzer- und Kanalprüfungen bleiben erhalten.
Ist die Interaktion schon vor dem frühen Defer abgelaufen, wird keine
Team-Aktion ausgeführt. Ein Befehls-Sync allein behebt keinen HTTP-10062-Fehler.

Geprüft: neun Tests mit realem discord.py-CommandTree und nachgebildeter HTTP-
Schnittstelle, sechs Team-Acknowledgement-Tests, zwölf bestehende Owner-Tests,
das vollständige Team-Update-Prüfprogramm mit 207 erfolgreichen Einzelprüfungen
und 14 Starter-/Update-Tests. Bestehende IDs, eigene Serverbefehle, Kontextmenüs,
Support-Befehle, veraltete Einträge, Wiederholung, Owner-Sperre, gleichzeitiger
Aufruf, Cooldown und Start-/Sync-Fehler wurden geprüft. Die Team-Tests prüfen
die Defer-Reihenfolge und Fehlerantworten ohne tatsächliche Rollenänderung.
Kein echter Discord-Sync oder Moderationsaufruf wurde zum Testen ausgeführt.
Das passende ZIP enthält das geprüfte Update; bestehende ENV, Schlüssel, TLS
und Datenbanken bleiben erhalten.
