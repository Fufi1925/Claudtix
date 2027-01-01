<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Verifizierung

## Verifizierung

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Beschreibung

Wähle die Prüfmethode und die Rolle für verifizierte Mitglieder.

### Funktionsweise

Neue Mitglieder drücken in Discord den Verify-Knopf, melden sich auf der Website mit Discord an und erhalten danach die eingestellte Rolle. Zusatzprüfungen wie CAPTCHA oder Kontoalter lassen sich einzeln einschalten.

Verifizierung: Kanal, Rollen und Nachricht einstellen, speichern und das Verify-Panel veröffentlichen. Unter Sicherheit lassen sich Matheaufgabe, Bild-CAPTCHA, Browser-Prüfung (Cloudflare Turnstile), Anti-VPN/Proxy und Konto-Mindestalter einzeln aktivieren. Eingestellte Web-Aufgaben folgen nach Discord OAuth2; Rollen werden erst nach erfolgreicher Prüfung vergeben. Browser-/VPN-Dienste benötigen die angezeigte Betreiber-Konfiguration. Kontoalter ist keine sichere Erkennung aller Zweitaccounts. Aktive Blacklist-Regeln bleiben zusätzlich wirksam.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Für die Ansicht reicht der Zugriff auf das Dashboard.

### Einrichtung

1. Sicherheit → Verifizierung öffnen und die Rollen für verifizierte Mitglieder wählen.
2. Banner und Text anpassen.
3. Unter „Sicherheit“ die gewünschten Zusatzprüfungen einschalten.
4. Speichern.
5. Die Verify-Nachricht in den gewünschten Kanal senden.

### Bedienung

Zugehörige Befehle: `verification`, `verification disable`, `verification enable`, `verification fix`, `verification logs`, `verification reset`, `verification status`, `verification verify`

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Verifizierung

### Häufige Fehler

- Nach der Verifizierung fehlt die Rolle.
- Die Prüfung schlägt wegen VPN fehl.
- Ein Mitglied kann sich trotz richtigem CAPTCHA nicht verifizieren.
- Das gesendete Panel zeigt noch den alten Stand.
- Verifizierung reagiert überhaupt nicht.

### Problemlösungen

- **Nach der Verifizierung fehlt die Rolle.** Die Bot-Rolle muss über der vergebenen Rolle stehen und der Bot braucht „Rollen verwalten“. Moderatoren können Mitglieder auch von Hand verifizieren.
- **Die Prüfung schlägt wegen VPN fehl.** Die Anti-VPN-Prüfung ist eingeschaltet. Die Person schaltet ihr VPN aus und versucht es erneut, oder ein Moderator verifiziert sie von Hand.
- **Ein Mitglied kann sich trotz richtigem CAPTCHA nicht verifizieren.** Prüfe Mindest-Kontoalter und Server-Blacklist. Fällt ein Prüfdienst aus, vergibt CloudTIX sicherheitshalber keine Rolle.
- **Das gesendete Panel zeigt noch den alten Stand.** Speichern und Senden sind getrennt. Speichere die Änderung und sende oder aktualisiere danach das Panel.
- **Verifizierung reagiert überhaupt nicht.** Prüfe im Dashboard, ob der Bereich eingeschaltet und gespeichert ist. Ein ausgeschalteter Bereich ignoriert Knöpfe, Befehle und Ereignisse.

### Einschränkungen

- Alle Zusatzprüfungen sind zu Beginn aus.
- Kontoalter ist keine sichere Erkennung von Zweitkonten.

### Beispiele

- Sicherheit → Verifizierung öffnen und die Rollen für verifizierte Mitglieder wählen.

## Verifizierung: Verifizierung

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

Neue Mitglieder melden sich mit Discord an und erhalten erst danach ihre Rolle.

## Verifizierung: Einrichten

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

1. **Dashboard → Verifizierung** öffnen und die Rollen auswählen.
2. Banner und Text anpassen. Du kannst ein Bild oder GIF hochladen, verlinken oder das CloudTIX-Banner verwenden.
3. Unter **Sicherheit** die gewünschten Zusatzprüfungen einschalten.
4. Speichern und die Verify-Nachricht senden.

Die Rolle des Bots muss über den vergebenen Rollen stehen.

## Verifizierung: Zusatzprüfungen

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

| Prüfung | Was geschieht | Vom Betreiber benötigt |
|---|---|---|
| Matheaufgabe | Eine kleine Addition | – |
| Bild-CAPTCHA | Fünf Zeichen abtippen | – |
| Browser-Prüfung | Cloudflare Turnstile | Turnstile-Schlüssel |
| Anti-VPN | Verbindung wird bei ProxyCheck geprüft | ProxyCheck-Schlüssel |
| Kontoalter | Mindestalter des Discord-Kontos | – |
| Server-Blacklist | Mitgliedschaft auf gesperrten Servern | – |

Alle Zusatzprüfungen sind zu Beginn ausgeschaltet. Fällt ein Prüfdienst aus, wird keine Rolle vergeben.

Moderatoren können Mitglieder weiterhin von Hand verifizieren.

## Verifizierung: User Pull

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Anleitung

User Pull holt verifizierte Mitglieder später auf einen Server zurück. Das ist eine eigene Premium-Funktion mit eigener Zustimmung der Mitglieder.

## Verifizierung: Felder und Grenzwerte

> **Prüfbedürftig:** Der Quellcode hat sich seit der letzten Prüfung geändert.

### Felder

- `blacklist_custom_message`: Schalter an oder aus
- `blacklist_text`: Text mit höchstens 1900 Zeichen
- `blacklist_title`: Text mit höchstens 256 Zeichen
- `button_label`: Text mit höchstens 80 Zeichen
- `captcha_choices`: Zahl von 2 bis 10
- `channel`: vorhandener Kanal
- `delete_messages`: Schalter an oder aus
- `dm_on_delete`: Schalter an oder aus
- `dm_on_success`: Schalter an oder aus
- `dm_success_text`: Text mit höchstens 1000 Zeichen
- `enabled`: Schalter an oder aus
- `min_account_age_days`: Zahl von 0 bis 3650
- `panel_footer`: Text mit höchstens 500 Zeichen
- `panel_text`: Text mit höchstens 1900 Zeichen
- `panel_title`: Text mit höchstens 256 Zeichen
- `security_anti_vpn`: Schalter an oder aus
- `security_browser`: Schalter an oder aus
- `security_captcha`: Schalter an oder aus
- `security_math`: Schalter an oder aus
- `success_text`: Text mit höchstens 1000 Zeichen
- `verified_role_ids`: vorhandene Rollen
- `verify_timeout_minutes`: Zahl von 0 bis 1440
