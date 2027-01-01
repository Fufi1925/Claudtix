<p align="center"><img src="../assets/banner/beta-ticket-ki.svg" alt="Beta Ticket-KI" width="100%"></p>

# Beta Ticket-KI

Beantwortet Tickets auf dem offiziellen CloudTIX Support-Server mit geprüftem Wissen und holt das Team dazu, wenn es gebraucht wird. Auf anderen Servern gibt es sie nicht, dort arbeitet die normale [Ticket-KI](tickets.md#ticket-ki).

## Einschalten

1. Im Dashboard des Support-Servers **Support & Team → Mehr → Beta Ticket-KI** öffnen.
2. Im **Testbereich** ein paar typische Fragen stellen.
3. Unter **Einstellungen** Kategorien und internen Kanal wählen.
4. **Beta aktiv** einschalten.

Ausschalten genügt, um zur bisherigen Ticket-KI samt ihrem Wissen zurückzukehren. Beide antworten nie gleichzeitig.

## Wer was darf

| Person | Rechte |
|---|---|
| Owner, Administratoren, „Server verwalten“, Teamrecht für Tickets | Alles |
| Teamrollen der Ticket-Kategorien mit Dashboard-Zugriff | Tickets ansehen, testen, Diagnose aktualisieren |
| Alle anderen | Kein Zugriff |

## Im Ticket

- Die KI liest Kategorie, Formular, Text und Bilder und antwortet direkt.
- Sie antwortet in der Sprache des Nutzers und folgt Sprachwechseln.
- **Team rufen** übergibt sofort. Das Team bekommt eine Zusammenfassung und höchstens einen Ping.
- Schreibt jemand aus dem Team oder übernimmt das Ticket, schweigt die KI. Mit **An KI zurückgeben** im Dashboard antwortet sie wieder.
- Alle außer dem Ersteller bekommen nur eine Antwort, wenn sie CloudTIX erwähnen, zum Beispiel „@CloudTIX Wie verbinde ich dich mit dem Dashboard?“. Das geht auch in übernommenen Tickets. Mehr dazu unter [CloudTIX fragen](#cloudtix-fragen).
- Klingt das Problem gelöst, fragt sie nach. Erst nach **Ja, gelöst** wird geschlossen, drei Minuten später. Darf nur das Team schließen, bleibt das Ticket dafür offen.
- Schließen bei Inaktivität ist zu Beginn aus. Vorher kommt ein Hinweis, danach bleibt mindestens eine Stunde Zeit.

## CloudTIX fragen

Kommst du als Teammitglied nicht weiter, frag die KI direkt im Ticket:

1. **@CloudTIX** schreiben und die Frage in dieselbe Nachricht setzen. Bilder sind möglich.
2. Oder auf eine Nachricht antworten und nur **@CloudTIX** schreiben. Dann beantwortet sie die zitierte Nachricht.

Sie antwortet für alle im Ticket sichtbar und nur auf diese eine Frage. Für den Ersteller bleibt sie still, solange das Team hilft. Eine Antwort auf ihre Nachricht ohne geschriebene Erwähnung zählt nicht. Weiß sie es nicht sicher, sagt sie das und ruft niemanden. Je Person gilt das eingestellte Limit pro Stunde.

In diesen Tickets startet eine Erwähnung keine Befehle. Dafür das normale Präfix verwenden.

## Support-Informationen

Beim Öffnen erfasst der Bot Konto, verwaltete Server mit CloudTIX, Rechte und den technischen Zustand des betroffenen Servers. Das Team sieht sie

- über den Knopf **Support-Informationen** im Ticket, nur für sich selbst,
- im Dashboard beim jeweiligen Ticket,
- im internen Kanal, wenn einer gewählt ist.

Verwaltet jemand mehrere Server, wählt die Person den betroffenen über **Server auswählen**. **Diagnose aktualisieren** prüft zusätzlich gelöschte Kanäle, Rollen und Panels.

Der Eintrag verschwindet mit dem Ticketkanal, sonst 30 Tage nach dem Schließen und spätestens nach 90 Tagen. Nachrichten und Bilder werden nicht gespeichert.

## Das Wissen

Es liegt lesbar unter [`knowledge/`](../../knowledge/CLOUDTIX_KNOWLEDGE.md) und als Paket beim Bot. Je Frage gehen nur passende Abschnitte an die KI.

| Quelle | Inhalt |
|---|---|
| Code und Dashboard | Befehle, Rechte, Beschriftungen, Grenzwerte, Meldungen |
| `docs/funktionen/` | Anleitungen |
| `tools/knowledge/modules.py` | Geprüfte Schritte und Lösungen je Bereich |
| `knowledge/discord/` | Allgemeine Discord-Hilfe, von Hand gepflegt |

### Nach einer Änderung am Code

```bash
python tools/knowledge/introspect.py knowledge/_data/runtime.json
```

```bash
python tools/knowledge/build.py
```

- Neue Befehle, Felder und Meldungen kommen automatisch dazu, entfernte verschwinden.
- Bereiche mit geändertem Code stehen als **zu prüfen** im Dashboard, bis jemand die Anleitung bestätigt: `python tools/knowledge/build.py --accept tickets`
- Geänderte Seitennamen liest `node tools/knowledge/navigation.cjs` aus der echten Oberfläche.
- Beim Bau des Infynix-Pakets erneuert GitHub das Wissen noch einmal. Der Bot bekommt also immer den passenden Stand.
- Antworten von Nutzern werden nie als Wissen übernommen.

### Zurückschalten

Unter **Wissen** stehen der aktuelle und bis zu zwei frühere Stände. Ein früherer Stand bleibt aktiv, bis du den neuesten wählst.

### Bildanleitungen

```bash
node tools/capture_support_guides.cjs
```

Das nimmt die Bilder aus den echten Seiten mit erfundenen Daten auf, für Computer und Handy. Benötigt werden Playwright und esbuild. Ändert sich eine Seite, gilt ihr Bild als veraltet und wird nicht mehr gesendet.

## Grenzen

- Höchstens drei Bilder je Nachricht, 5 MB je Datei.
- Drei KI-Anfragen gleichzeitig. Antworten je Ticket und Person sind einstellbar.
- Fällt der KI-Zugang aus, geht das Ticket mit Zusammenfassung an das Team.
- Sie nutzt den vorhandenen Schlüssel `GROQ_TICKET_AI_KEY`. Weitere Schlüssel braucht sie nicht.
- Wie jede KI kann sie sich irren. Darauf weist sie unter ihren Antworten hin.
