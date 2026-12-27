package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
	"unicode"
)

// Parse the complete export on the trusted local server, never in individual
// controls. A malformed block is rejected as a whole, without partial imports.
func parseENV(raw string) (map[string]string, int, error) {
	if len(raw) > 1024*1024 {
		return nil, 0, errors.New("Der ENV-Block darf höchstens 1 MiB groß sein")
	}
	raw = strings.TrimPrefix(strings.ReplaceAll(raw, "\r\n", "\n"), "\ufeff")
	values := map[string]string{}
	if strings.HasPrefix(strings.TrimSpace(raw), "{") {
		if json.Unmarshal([]byte(raw), &values) != nil || values == nil {
			return nil, 0, errors.New("Ungültiger Export. Den vollständigen ENV-Block mit NAME=WERT einfügen")
		}
	} else {
		lines := strings.Split(raw, "\n")
		for i := 0; i < len(lines); i++ {
			line := strings.TrimSpace(lines[i])
			if line == "" || strings.HasPrefix(line, "#") {
				continue
			}
			if strings.HasPrefix(line, "export ") {
				line = strings.TrimSpace(line[7:])
			}
			key, value, ok := strings.Cut(line, "=")
			key = strings.TrimSpace(key)
			value = strings.TrimSpace(value)
			if !ok || !keyPattern.MatchString(key) {
				return nil, 0, fmt.Errorf("Ungültiges ENV-Format in Zeile %d. Der gesamte Block wurde abgelehnt", i+1)
			}
			if len(value) > 0 && (value[0] == '"' || value[0] == '\'') {
				quote := value[0]
				var decoded strings.Builder
				closed := false
				for position := 1; !closed; position++ {
					if position >= len(value) {
						i++
						if i >= len(lines) {
							return nil, 0, errors.New("Ein zitierter ENV-Wert ist nicht abgeschlossen")
						}
						value += "\n" + lines[i]
					}
					ch := value[position]
					if ch == quote {
						tail := strings.TrimSpace(value[position+1:])
						if tail != "" && !strings.HasPrefix(tail, "#") {
							return nil, 0, errors.New("Unerwarteter Text hinter einem zitierten ENV-Wert")
						}
						closed = true
						continue
					}
					if ch == '\\' && quote == '"' && position+1 < len(value) {
						next := value[position+1]
						switch next {
						case 'n':
							decoded.WriteByte('\n')
							position++
							continue
						case 'r':
							decoded.WriteByte('\r')
							position++
							continue
						case 't':
							decoded.WriteByte('\t')
							position++
							continue
						case '"', '\\':
							decoded.WriteByte(next)
							position++
							continue
						}
					}
					decoded.WriteByte(ch)
				}
				value = decoded.String()
			} else {
				for j, ch := range value {
					if ch == '#' && (j == 0 || unicode.IsSpace(rune(value[j-1]))) {
						value = strings.TrimSpace(value[:j])
						break
					}
				}
			}
			if previous, exists := values[key]; exists && previous != value {
				return nil, 0, errors.New("Eine Variable steht mehrfach mit verschiedenen Werten im ENV-Block: " + key)
			}
			values[key] = value
		}
	}
	skipped := 0
	for key := range values {
		if !keyPattern.MatchString(key) {
			return nil, 0, errors.New("Ungültiger Variablenname im ENV-Block")
		}
		if managedKey(key) {
			delete(values, key)
			skipped++
		}
	}
	if err := validValues(values); err != nil {
		return nil, 0, err
	}
	return values, skipped, nil
}

func managedKey(key string) bool {
	upper := strings.ToUpper(key)
	return forbidden[upper] || strings.HasPrefix(upper, "LD_") || strings.HasPrefix(upper, "PYTHON") || (strings.HasPrefix(upper, "NEXT_PUBLIC_") && !map[string]bool{"NEXT_PUBLIC_ADMIN_IDS": true, "NEXT_PUBLIC_BRAND_NAME": true, "NEXT_PUBLIC_BRAND_NAME_WORD": true}[upper])
}

func normalizeConfig(values map[string]string, previous Config) (Config, error) {
	c := Config{Values: values, Mode: "local", Dashboard: true}
	if c.Values["TOKEN"] == "" {
		c.Values["TOKEN"] = firstValue(values, "DISCORD_BOT_TOKEN", "BOT_TOKEN", "DISCORD_TOKEN")
	}
	c.Values["TOKEN"] = strings.TrimSpace(strings.TrimPrefix(c.Values["TOKEN"], "Bot "))
	if strings.Contains(c.Values["TOKEN"], "${{") {
		return c, errors.New("TOKEN enthält eine Variablen-Referenz statt des tatsächlichen Werts. Den vollständigen ENV-Block mit aufgelösten Werten kopieren")
	}
	if firstValue(values, "AIVEN_DATABASE_URL", "AIVEN_CA_CERT") != "" {
		c.Mode = "aiven"
		for _, key := range []string{"AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "DASHBOARD_API_KEY", "NEXTAUTH_SECRET"} {
			if strings.TrimSpace(values[key]) == "" {
				return c, errors.New("Im ENV-Block fehlt für die vorhandenen Daten: " + key + ". Den vollständigen ursprünglichen Export verwenden")
			}
		}
	} else {
		if previous.Mode == "aiven" || firstValue(previous.Values, "AIVEN_DATABASE_URL", "AIVEN_CA_CERT") != "" {
			return c, errors.New("Der neue ENV-Block enthält keinen Aiven-Speicher. Zum Schutz deiner vorhandenen Daten wird kein leerer Ersatz gestartet. Den vollständigen bisherigen ENV-Block einfügen")
		}
		for _, key := range []string{"DASHBOARD_API_KEY", "NEXTAUTH_SECRET", "CUSTOM_BOT_ENCRYPTION_KEY"} {
			if values[key] == "" {
				values[key] = previous.Values[key]
				if values[key] == "" {
					values[key] = randomSecret()
				}
			}
		}
	}
	if owner := strings.TrimSpace(values["OWNER_IDS"]); owner != "" {
		parts := strings.FieldsFunc(owner, func(r rune) bool { return unicode.IsSpace(r) || strings.ContainsRune(",;[]\"'", r) })
		values["OWNER_IDS"] = strings.Join(parts, ",")
	} else if idPattern.MatchString(values["ADMIN_IDS"]) {
		values["OWNER_IDS"] = values["ADMIN_IDS"]
	}
	if err := validValues(values); err != nil {
		return c, err
	}
	if values["TOKEN"] == "" {
		return c, errors.New("Im ENV-Block fehlt der Bot-Token (TOKEN). Den vollständigen Export einfügen")
	}
	if owner := values["OWNER_IDS"]; owner != "" && !idPattern.MatchString(owner) {
		return c, errors.New("OWNER_IDS enthält keine gültigen Discord-Nutzer-IDs. Den ENV-Block korrigieren")
	}
	return c, nil
}

type botIdentity struct {
	Name  string `json:"name"`
	ID    string `json:"id"`
	Owner string
}

func probeBot(values map[string]string) (botIdentity, error) {
	request, err := http.NewRequest("GET", "https://discord.com/api/v10/oauth2/applications/@me", nil)
	if err != nil {
		return botIdentity{}, err
	}
	request.Header.Set("Authorization", "Bot "+values["TOKEN"])
	request.Header.Set("User-Agent", "CloudTIX-PC-Host/2")
	client := &http.Client{Timeout: 20 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Do(request)
	if err != nil {
		return botIdentity{}, errors.New("Discord ist nicht erreichbar. Internetverbindung prüfen und erneut starten")
	}
	defer response.Body.Close()
	if response.StatusCode == 401 || response.StatusCode == 403 {
		return botIdentity{}, errors.New("Discord lehnt den Bot-Token aus dem ENV-Block ab. Den vollständigen Export mit dem gültigen Token verwenden")
	}
	if response.StatusCode != 200 {
		return botIdentity{}, fmt.Errorf("Discord-Prüfung derzeit nicht möglich (HTTP %d). Später erneut versuchen", response.StatusCode)
	}
	var data struct {
		Name  string `json:"name"`
		ID    string `json:"id"`
		Owner struct {
			ID string `json:"id"`
		} `json:"owner"`
		Team *struct {
			Owner string `json:"owner_user_id"`
		} `json:"team"`
	}
	if json.NewDecoder(io.LimitReader(response.Body, 256*1024)).Decode(&data) != nil || !idPattern.MatchString(data.ID) {
		return botIdentity{}, errors.New("Discord hat keine gültigen Bot-Informationen geliefert")
	}
	owner := data.Owner.ID
	if data.Team != nil {
		owner = data.Team.Owner
	}
	return botIdentity{Name: data.Name, ID: data.ID, Owner: owner}, nil
}
