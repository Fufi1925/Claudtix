<p align="center"><img src="../assets/banner/einstellungen.svg" alt="Einstellungen &amp; Bot-Design" width="100%"></p>

# Einstellungen & Bot-Design

Lege fest, wie sich CloudTIX auf deinem Server verhält und wie es aussieht.

## Einstellungen

Öffne **Allgemein → Einstellungen**. Beim ersten Besuch führen dich drei Fragen durch Präfix, Moderation und Nachrichten. Hat dein Server schon eigene Einstellungen, siehst du sofort die Übersicht.

| Einstellung | Wirkung |
|---|---|
| Präfix | Steht vor jedem Textbefehl. Höchstens 10 Zeichen, keine Leerzeichen |
| Auf Erwähnung antworten | Wer CloudTIX erwähnt, erfährt das Präfix |
| Befehle aufräumen | Löscht die Nachricht mit dem Befehl nach der Antwort |
| Betroffene informieren | Direktnachricht bei Verwarnung, Timeout, Kick und Bann |
| Grund verlangen | `ban`, `kick`, `mute` und `warn` brauchen einen Grund |
| Administratoren schützen | Nur der Inhaber kann Administratoren über CloudTIX bestrafen |
| Moderationsprotokoll | Ein Kanal mit jeder Strafe. Das Modul **Protokolle** kann mehr und hat Vorrang, wenn beide denselben Kanal nutzen |
| Farbe, kurze Nachrichten, „Angefragt von“ | Aussehen aller Nachrichten, die CloudTIX selbst gestaltet |

Unter **Erweiterte Einstellungen** stehen gesperrte Befehle, Pausen zwischen Befehlen, die Folge nach mehreren Verwarnungen sowie DJ-Rolle, Sprachkanal-Regel und Länge der Warteschlange.

Der Pfeil neben einer Einstellung stellt ihren Standard wieder her. **Vom Bot bestätigt** heißt: Der Bot hat die gespeicherten Werte zurückgelesen und arbeitet damit.

## Bot-Design

Öffne **Allgemein → Bot-Design**. Dafür brauchst du Server-Premium und musst Inhaber des Servers sein. Alles gilt nur auf diesem Server.

| Bereich | Hinweis |
|---|---|
| Name | Höchstens 32 Zeichen. Der Bot braucht das Recht „Nickname ändern“ |
| Schrift | Die zwölf Schriften aus Discord: gg sans, Tempo, Sakura, Jellybean, Modern, Medieval, 8Bit, Vampyre, Monkey Bars, Mainframe, Headbang und Journal |
| Effekt | Einfarbig, Verlauf, Neon, Toon, Pop, Gummy und Prism |
| Profilbild und Banner | PNG, JPEG, GIF oder WebP bis 8 MB |
| Über mich | Höchstens 190 Zeichen |

Die Vorschau zeigt Profil, Chat und Mitgliederliste, bevor du speicherst. Medieval ist dort mit einer ähnlichen Schrift gezeichnet.

**Mit Discord abgeglichen** heißt: Discord zeigt genau das gespeicherte Design. Hat jemand in Discord etwas geändert, steht es dort. Namen aus Sonderzeichen von früher bleiben, bis du eine echte Schrift wählst.

Discord beschreibt Schriften für Bots nicht öffentlich. CloudTIX speichert einen Stil deshalb nur, wenn Discord ihn bestätigt. Lehnt Discord eine Schrift ab, ist sie einen Tag lang blass.

## Über eine KI

Verbundene KIs ändern beides über die Module `behaviour` und `design`, mit denselben Grenzen und Rechten. Präfix und Sprache liegen im Modul `setup`. Eigene Bilder lädst du im Dashboard hoch.
