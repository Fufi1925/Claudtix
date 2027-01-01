<!-- Erzeugt von tools/knowledge/build.py. Nicht von Hand ändern. -->

# Einsprüche

## Einsprüche

### Beschreibung

Weise Einsprüche unabhängigen Teammitgliedern zu und halte die Entscheidung fest.

### Funktionsweise

Bestätigte Moderationsaktionen erhalten einen Fall. Betroffene können dazu einen Einspruch einreichen, auch nach Kick oder Bann über den Link in der Direktnachricht. Eine unabhängige Person entscheidet mit Begründung.

Neue bestätigte Moderationsaktionen erhalten gespeicherte Fälle. Nutzer reichen zu eigenen Fällen einen Einspruch ein; die Leitung weist einen unabhängigen Bearbeiter zu. Betroffener und ursprünglicher Moderator dürfen nicht entscheiden. Entscheidungen brauchen eine Begründung und heben Sanktionen nicht automatisch auf. Der Link in Moderations-DMs führt auch nach Kick/Bann zur persönlichen Seite; /appeal server_id case_id reason funktioniert in DMs. Alte vollständige Moderationshistorie wird nicht nachträglich erfunden.

### Voraussetzungen

- CloudTIX ist auf dem Server.
- Du hast Zugriff auf das Dashboard dieses Servers, etwa über „Server verwalten“ oder eine Freigabe.

### Benötigte Berechtigungen

Der Bot nutzt je nach Einstellung diese Discord-Rechte:
- Mitglieder im Timeout

„Administrator“ deckt alle ab. Die Rollenposition zählt trotzdem.

### Einrichtung

1. Sicherheit → Mehr → Einsprüche öffnen.
2. Einen offenen Einspruch einer unabhängigen Person zuweisen.
3. Die Entscheidung mit Begründung festhalten.

### Bedienung

Die Bedienung erfolgt im Dashboard.

### Dashboard-Navigationspfad

Dashboard → Server auswählen → Sicherheit → Mehr → Einsprüche

### Häufige Fehler

- Ein angenommener Einspruch hat den Bann nicht aufgehoben.

### Problemlösungen

- **Ein angenommener Einspruch hat den Bann nicht aufgehoben.** Die Entscheidung hebt eine Strafe nicht automatisch auf. Entbanne die Person zusätzlich.

### Einschränkungen

- Betroffene und ursprüngliche Moderatoren dürfen nicht selbst entscheiden.

### Beispiele

- /appeal server_id case_id reason
