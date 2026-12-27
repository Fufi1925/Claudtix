<p align="center"><img src="../assets/banner/vorlagen.svg" alt="Backups &amp; Vorlagen" width="100%"></p>

# Template-Bot anbinden

Der Template-Bot ist ein eigener Bot, der fertige Servervorlagen einrichtet. CloudTIX kann ihn nicht selbst hinzufügen, das muss bei Discord immer ein Mensch bestätigen. Stattdessen erzeugt CloudTIX einen Einladungslink mit einer Unterschrift.

## Ablauf

1. CloudTIX zeigt den Einladungslink mit einem signierten `state`-Wert.
2. Jemand autorisiert den Template-Bot in Discord.
3. Discord schickt den Wert an die Redirect-Adresse des Template-Bots.
4. Der Template-Bot prüft ihn und richtet die Vorlage ein. Ohne gültigen Wert bleibt es ein normaler Beitritt.

## Aufbau des Werts

`<Inhalt>.<Signatur>`, beides URL-sicheres Base64 ohne Auffüllung. Die Signatur ist `HMAC-SHA256(PARTNER_HANDSHAKE_SECRET, Inhalt)`.

| Feld | Bedeutung |
|---|---|
| `g` | Server-ID |
| `u` | Person, die den Link angeklickt hat |
| `t` | Zeitpunkt der Ausstellung |
| `src` | Immer `university-bot`, ein fester Protokollwert |
| `guild_name` | Servername, optional |

## Prüfen, in dieser Reihenfolge

1. Der Wert besteht aus genau zwei nicht leeren Teilen.
2. Die Signatur stimmt, verglichen mit `hmac.compare_digest`.
3. `src` ist `university-bot`.
4. Der Wert ist höchstens 3600 Sekunden alt.

Schlägt etwas fehl oder fehlt das Geheimnis, wird nichts automatisch eingerichtet.

## Beim Einrichten beachten

- Redirect und `on_guild_join` können in beliebiger Reihenfolge eintreffen.
- Vorher `manage_channels` und `manage_roles` prüfen.
- Pausen zwischen den Schritten lassen. Discord erlaubt 500 Kanäle und 250 Rollen.
- Dauerhaft speichern, dass eine Vorlage schon eingerichtet wurde.

## Variablen

| Name | Wo |
|---|---|
| `PARTNER_HANDSHAKE_SECRET` | CloudTIX und Template-Bot, gleicher Wert |
| `PARTNER_BOT_CLIENT_ID` | CloudTIX |
| `PREMIUM_PARTNER_TOKEN` | Beide, für die Premium-Abfrage |
