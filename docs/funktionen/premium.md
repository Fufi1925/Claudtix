<p align="center"><img src="../assets/banner/premium.svg" alt="Premium" width="100%"></p>

# Premium

Premium gibt es für Boosts des [Support-Servers](https://discord.gg/F3TedBAVZT). Es gehört deinem Konto und gilt für bis zu drei Server.

<p align="center"><img src="../assets/grafik/premium.svg" alt="Angebot bestätigen, Server boosten, Prüfung und drei Plätze" width="100%"></p>

<p align="center"><img src="../assets/screens/premium.webp" alt="Premium-Seite mit drei Serverplätzen" width="100%"></p>

## Angebote

| Angebot | Premium | Prüfung |
|---|---|---|
| 1 Boost | 2 Kalendermonate | automatisch |
| 2 Boosts | 5 Kalendermonate | durch das Team |

- Die Boosts müssen mindestens 28 Tage bestehen bleiben.
- Premium verlängert sich nicht automatisch.
- Discord berechnet Boosts selbst. CloudTIX nimmt kein Geld ein.

Früher angebotene Kaufpakete gibt es nicht mehr. Bereits vergebenes Premium bleibt gültig.

## So geht es

1. **Dashboard → Premium** öffnen und das Angebot lesen.
2. Die Bedingungen bestätigen. Ohne die freiwillige Zustimmung zum sofortigen Start beginnt Premium nach 14 Tagen.
3. Den Support-Server boosten, möglich bis 21 Tage nach der Anmeldung.
4. Deine Server auf die drei Plätze verteilen.

Gibst du einen Platz frei, ist er 30 Tage gesperrt. Die anderen bleiben nutzbar.

## Vertrag widerrufen

1. Unten auf jeder Seite oder bei deiner Einlösung **Vertrag widerrufen** wählen.
2. Vertrag und Namen prüfen.
3. **Widerruf bestätigen**. Premium aus dieser Einlösung endet sofort.

Danach speicherst du die Eingangsbestätigung mit Datum und Uhrzeit. Sie kommt auch als Discord-Nachricht. Dein Boost bei Discord läuft weiter, bis du ihn dort beendest.

## Weitere Wege

- **Coins:** Tage sammeln und einlösen, siehe [Community](community.md#coins).
- **Codes:** Aus Aktionen des Teams, einlösbar für einen eigenen Server.

## Was Premium freischaltet

| Bereich | Vorteil |
|---|---|
| Nachrichten | 20 eigene Befehle statt 3 |
| Tickets | Ticket-KI, eigene Eröffnungsformulare |
| KI | Claudex mit 400 Antworten pro Tag |
| Statistiken | 13 eigene Statistiken statt 3, Online, Rollen und Kanäle, eigene Namen |
| Support | Eigene Musik im Warteraum |
| Abmeldungen | Chat-Log im Kanal |
| Roleplay | RP-Assistent und Case-Menü |
| Erscheinungsbild | Eigenes Banner statt des CloudTIX-Banners |

Läuft Premium aus, bleiben deine Einstellungen gespeichert. Die Funktionen pausieren, bis Premium wieder aktiv ist.

## Banner in Nachrichten

Die Regel gilt für alle Module, auch für künftige.

| Funktion | Kostenloser Server | Premium-Server |
|---|---|---|
| CloudTIX-Standardbanner | Standardmäßig an | Standardmäßig an |
| Banner ausschalten | Ja | Ja |
| Eigenes Banner | Nein | Ja |

Du änderst das Banner unter **Premium**, **Anti-Nuke** oder **AutoMod**, jeweils mit Vorschau. Es gilt sofort für alle neuen und aktualisierten Nachrichten. **Auf Standard zurücksetzen** bringt das CloudTIX-Banner zurück.

- Eigene Bilder: PNG, JPEG, GIF oder WebP, höchstens 3 MB, mindestens 300 × 60 Pixel.
- Es zählt das Premium dieses Servers. Läuft es aus, erscheint wieder das CloudTIX-Banner. Dein Bild bleibt gespeichert.
- Ein ausgeschaltetes Banner bleibt auch ohne Premium aus.
- Booster und Einladungs-Log haben zusätzlich eine eigene Wahl. Ein neues eigenes Bild braucht auch dort Premium, vorhandene bleiben.

Technik: [Architektur](../architektur.md#banner-in-nachrichten).

## Für das Team

Premium verwalten können Owner und Personen mit der Rolle **Premium Manager** ohne Serverbegrenzung. Zwei-Boost-Angebote stehen unter **Admin → Premium → Boost-Prüfungen**.

Ändern sich die Bedingungen in `bot/utils/premium_boosts.py`, bekommt `VERSION` einen neuen Wert. Neue Einlösungen pausieren dann, bis ein Owner sie im Admin-Bereich erneut freigibt.
