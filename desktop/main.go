package main

import (
	"bufio"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"
)

//go:embed ui/* payload/app.zip payload/fields.json payload/version.txt host/install.sh runtimes.json
var assets embed.FS

type Config struct {
	Values    map[string]string `json:"values"`
	Dashboard bool              `json:"dashboard"`
	Mode      string            `json:"mode"`
}

type App struct {
	mu             sync.Mutex
	root           string
	token          string
	origin         string
	config         Config
	fields         []string
	logs           []string
	message        string
	busy           bool
	installed      bool
	running        bool
	ready          bool
	responsive     bool
	dashboardReady bool
	worker         *exec.Cmd
	input          io.WriteCloser
	workerDone     chan struct{}
	quit           chan struct{}
	quitOnce       sync.Once
	phase          string
	revision       int64
	guilds         int
	botName        string
	needsRestart   bool
	queryWSL       func(...string) (string, error)
	executeWSL     func(...string) error
	imagePath      func() (string, error)
	ownsDistro     func(string) bool
	persistConfig  func(Config) error
	probeIdentity  func(map[string]string) (botIdentity, error)
	installEnv     func() error
	startHost      func() error
	activateWSL    func() error
}

var keyPattern = regexp.MustCompile(`^[A-Za-z_][A-Za-z_0-9]{0,99}$`)
var idPattern = regexp.MustCompile(`^[0-9]{15,22}(,[0-9]{15,22})*$`)
var forbidden = map[string]bool{
	"PATH": true, "HOME": true, "SHELL": true, "ENV": true, "BASH_ENV": true,
	"NODE_OPTIONS": true, "PYTHONPATH": true, "PYTHONHOME": true, "LD_PRELOAD": true,
	"LD_LIBRARY_PATH": true, "DATA_DIR": true, "PORT": true, "API_PORT": true,
	"API_HOST": true, "API_ENABLED": true, "API_BASE_URL": true, "CUSTOM_BOT_WORKER": true,
	"CUSTOM_BOT_GUILD_ID": true, "CUSTOM_BOT_SOCKET": true, "CUSTOM_BOT_TOKEN_STDIN": true,
	"NEXT_PUBLIC_DASHBOARD_API_KEY": true,
}

func randomSecret() string {
	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}

func (a *App) log(line string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	line = redact(line, a.config.Values)
	if len(line) > 4000 {
		line = line[:4000] + " …"
	}
	a.logs = append(a.logs, time.Now().Format("15:04:05")+"  "+line)
	if len(a.logs) > 450 {
		a.logs = a.logs[len(a.logs)-450:]
	}
}

var tokenPattern = regexp.MustCompile(`(?:mfa\.[\w-]{20,}|[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{20,})`)
var credentialURL = regexp.MustCompile(`(?i)(postgres(?:ql)?://)[^\s]+`)
var webhookURL = regexp.MustCompile(`https://(?:\w+\.)?discord(?:app)?\.com/api/webhooks/[^\s]+`)
var ansi = regexp.MustCompile("\x1b\\[[0-9;]*[a-zA-Z]")

func redact(line string, values map[string]string) string {
	line = ansi.ReplaceAllString(line, "")
	// Replace longer values first so a contained value cannot expose a suffix.
	var secrets []string
	for _, v := range values {
		if len(v) >= 8 {
			secrets = append(secrets, v)
			for _, part := range strings.Split(v, "\n") {
				if len(part) >= 8 {
					secrets = append(secrets, part)
				}
			}
		}
	}
	sort.Slice(secrets, func(i, j int) bool { return len(secrets[i]) > len(secrets[j]) })
	for _, v := range secrets {
		line = strings.ReplaceAll(line, v, "[VERBORGEN]")
	}
	line = tokenPattern.ReplaceAllString(line, "[TOKEN VERBORGEN]")
	line = credentialURL.ReplaceAllString(line, "[DATENBANK-URL VERBORGEN]")
	return webhookURL.ReplaceAllString(line, "[WEBHOOK VERBORGEN]")
}

func atomicWrite(path string, content []byte) error {
	f, err := os.CreateTemp(filepath.Dir(path), ".cloudtix-*")
	if err != nil {
		return err
	}
	name := f.Name()
	defer os.Remove(name)
	if err = f.Chmod(0600); err == nil {
		_, err = f.Write(content)
	}
	if closeErr := f.Close(); err == nil {
		err = closeErr
	}
	if err == nil {
		err = os.Rename(name, path)
	}
	return err
}

func (a *App) saveConfig(c Config) error {
	data, err := json.Marshal(c)
	if err != nil {
		return err
	}
	sealed, err := protect(data)
	if err != nil {
		return errors.New("Windows konnte die Secrets nicht verschlüsseln")
	}
	return atomicWrite(filepath.Join(a.root, "secrets.dpapi"), sealed)
}

func validValues(values map[string]string) error {
	if len(values) > 250 {
		return errors.New("Zu viele Variablen")
	}
	for k, v := range values {
		if !keyPattern.MatchString(k) || forbidden[strings.ToUpper(k)] || strings.HasPrefix(strings.ToUpper(k), "LD_") || strings.HasPrefix(strings.ToUpper(k), "PYTHON") || strings.ContainsRune(v, 0) || len(v) > 128*1024 {
			return errors.New("Ungültige oder vom lokalen Starter verwaltete Variable: " + safeKey(k))
		}
		if strings.HasPrefix(k, "NEXT_PUBLIC_") && !map[string]bool{"NEXT_PUBLIC_ADMIN_IDS": true, "NEXT_PUBLIC_BRAND_NAME": true, "NEXT_PUBLIC_BRAND_NAME_WORD": true}[k] {
			return errors.New("Öffentliche Browservariablen sind hier aus Sicherheitsgründen auf Branding und Admin-IDs begrenzt")
		}
	}
	return nil
}

func safeKey(k string) string {
	if keyPattern.MatchString(k) {
		return k
	}
	return "(Name ungültig)"
}

func validateStart(c Config) error {
	if err := validValues(c.Values); err != nil {
		return err
	}
	if strings.TrimSpace(c.Values["TOKEN"]) == "" {
		return errors.New("Discord-Bot-Token fehlt")
	}
	if !idPattern.MatchString(c.Values["OWNER_IDS"]) {
		return errors.New("OWNER_IDS: mindestens eine gültige Discord-Nutzer-ID eintragen")
	}
	if c.Mode != "aiven" && c.Mode != "local" {
		return errors.New("Bitte vorhandenen Aiven-Speicher oder bewusst eine neue lokale Datenbank auswählen")
	}
	if c.Mode == "aiven" {
		for _, k := range []string{"AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "DASHBOARD_API_KEY", "NEXTAUTH_SECRET"} {
			if strings.TrimSpace(c.Values[k]) == "" {
				return errors.New("Im vollständigen ENV-Block fehlt für vorhandene Daten: " + k)
			}
		}
	}
	if c.Dashboard && (firstValue(c.Values, "UNIVERSITY_DISCORD_CLIENT_ID", "MAIN_BOT_CLIENT_ID", "DISCORD_CLIENT_ID") == "" || firstValue(c.Values, "UNIVERSITY_DISCORD_CLIENT_SECRET", "MAIN_BOT_CLIENT_SECRET", "DISCORD_CLIENT_SECRET") == "") {
		return errors.New("Für die Website fehlen Discord-Client-ID und Client-Secret im vollständigen ENV-Block (UNIVERSITY_DISCORD_CLIENT_ID/SECRET, MAIN_BOT_CLIENT_ID/SECRET oder DISCORD_CLIENT_ID/SECRET). In Discord außerdem http://localhost:3000/api/auth/callback/discord als OAuth2-Redirect erlauben")
	}
	return nil
}

func firstValue(values map[string]string, keys ...string) string {
	for _, k := range keys {
		if v := strings.TrimSpace(values[k]); v != "" {
			return v
		}
	}
	return ""
}

func clone(c Config) Config {
	copy := Config{Values: map[string]string{}, Dashboard: c.Dashboard, Mode: c.Mode}
	for k, v := range c.Values {
		copy.Values[k] = v
	}
	return copy
}

func (a *App) run(name string, args ...string) error {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.WaitDelay = 5 * time.Second
	hideWindow(cmd)
	reader, writer := io.Pipe()
	cmd.Stdout, cmd.Stderr = writer, writer
	done := make(chan struct{})
	go func() { defer close(done); a.scan(reader) }()
	err := cmd.Run()
	writer.Close()
	<-done
	return err
}

func (a *App) scan(reader io.Reader) {
	scanner := bufio.NewScanner(reader)
	scanner.Buffer(make([]byte, 8192), 1024*1024)
	for scanner.Scan() {
		line := scanner.Text()
		var event struct {
			Event          bool   `json:"cloudtix_event"`
			Ready          *bool  `json:"bot_ready"`
			Guilds         *int   `json:"guild_count"`
			Phase          string `json:"phase"`
			Responsive     *bool  `json:"bot_responsive"`
			DashboardReady *bool  `json:"dashboard_ready"`
			Message        string `json:"message"`
		}
		if json.Unmarshal([]byte(line), &event) == nil && event.Event {
			a.mu.Lock()
			if event.Ready != nil {
				a.ready = *event.Ready
			}
			if event.Responsive != nil {
				a.responsive = *event.Responsive
			}
			if event.DashboardReady != nil {
				a.dashboardReady = *event.DashboardReady
			}
			if event.Guilds != nil && *event.Guilds >= 0 {
				a.guilds = *event.Guilds
			}
			if event.Phase != "" {
				a.phase = event.Phase
			}
			if a.ready && a.responsive {
				a.phase = "online"
				a.message = "Der Bot ist verbunden. Seine Discord-Server wurden automatisch erkannt."
			}
			a.mu.Unlock()
			if event.Message != "" {
				a.log(event.Message)
			}
		} else {
			a.log(line)
		}
	}
	if scanner.Err() != nil {
		a.log("Eine überlange Protokollzeile wurde verworfen.")
		io.Copy(io.Discard, reader) // A verbose child must not block on a full pipe.
	}
}

func (a *App) action(message string, fn func() error) error {
	a.mu.Lock()
	if a.busy || a.running {
		a.mu.Unlock()
		return errors.New("Es läuft bereits eine Aktion oder der Bot. Erst stoppen")
	}
	a.busy, a.message = true, message
	a.mu.Unlock()
	go func() {
		err := fn()
		a.mu.Lock()
		a.busy = false
		if err != nil {
			a.message = err.Error()
			a.phase = "error"
			if errors.Is(err, errWindowsRestart) {
				a.phase = "restart"
				a.needsRestart = true
			}
		}
		a.mu.Unlock()
		if err != nil {
			a.log(err.Error())
		}
	}()
	return nil
}

func (a *App) handler() http.Handler {
	mux := http.NewServeMux()
	ui, _ := fs.Sub(assets, "ui")
	mux.Handle("/", http.FileServer(http.FS(ui)))
	mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		if r.Host != strings.TrimPrefix(a.origin, "http://") || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != a.origin) || subtle.ConstantTimeCompare([]byte(strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")), []byte(a.token)) != 1 {
			http.Error(w, `{"error":"Keine Berechtigung"}`, 403)
			return
		}
		if r.URL.Path == "/api/state" && r.Method == "GET" {
			a.mu.Lock()
			defer a.mu.Unlock()
			var names []string
			for k, v := range a.config.Values {
				if v != "" {
					names = append(names, k)
				}
			}
			sort.Strings(names)
			json.NewEncoder(w).Encode(map[string]any{"message": redact(a.message, a.config.Values), "busy": a.busy, "installed": a.installed, "running": a.running, "bot_ready": a.ready, "bot_responsive": a.responsive, "dashboard_enabled": true, "dashboard_ready": a.dashboardReady, "dashboard_url": "http://localhost:3000", "guild_count": a.guilds, "phase": a.phase, "needs_restart": a.needsRestart, "logs": a.logs, "saved_count": len(names), "has_config": a.config.Values["TOKEN"] != "", "revision": a.revision, "bot_name": a.botName, "version": strings.TrimSpace(mustRead("payload/version.txt"))})
			return
		}
		if r.URL.Path == "/api/logs" && r.Method == "GET" {
			a.mu.Lock()
			content := strings.Join(a.logs, "\n")
			a.mu.Unlock()
			w.Header().Set("Content-Type", "text/plain; charset=utf-8")
			w.Header().Set("Content-Disposition", `attachment; filename="cloudtix-pc-host.log.txt"`)
			io.WriteString(w, content)
			return
		}
		if r.Method != "POST" {
			http.Error(w, `{"error":"Methode nicht erlaubt"}`, 405)
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 3*1024*1024)
		var err error
		switch r.URL.Path {
		case "/api/launch":
			var packet struct {
				ENV string `json:"env"`
			}
			if json.NewDecoder(r.Body).Decode(&packet) != nil {
				err = errors.New("Den vollständigen ENV-Block einfügen")
				break
			}
			var config Config
			var skipped int
			config, skipped, err = a.prepareENV(packet.ENV)
			if err == nil {
				err = a.action("ENV prüfen und Bot/Website einrichten …", func() error { return a.launch(config, skipped) })
			}

		case "/api/stop":
			go func() { os.Remove(filepath.Join(a.root, "start.pending")); a.stop() }()
			a.mu.Lock()
			a.message = "Bot und Website werden gestoppt …"
			a.mu.Unlock()
		case "/api/quit":
			a.mu.Lock()
			busy := a.busy
			a.mu.Unlock()
			if busy {
				err = errors.New("Bitte die laufende Einrichtung abwarten")
				break
			}
			go func() {
				a.mu.Lock()
				waiting := a.needsRestart
				a.mu.Unlock()
				if !waiting {
					os.Remove(filepath.Join(a.root, "start.pending"))
				}
				a.stop()
				a.quitOnce.Do(func() { close(a.quit) })
			}()
		default:
			http.NotFound(w, r)
			return
		}
		if err != nil {
			a.mu.Lock()
			message := redact(err.Error(), a.config.Values)
			a.mu.Unlock()
			w.WriteHeader(400)
			json.NewEncoder(w).Encode(map[string]string{"error": message})
			return
		}
		io.WriteString(w, `{"ok":true}`)
	})
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		mux.ServeHTTP(w, r)
	})
}

func mustRead(name string) string {
	b, err := assets.ReadFile(name)
	if err != nil {
		panic(err)
	}
	return string(b)
}

func runningVersion(link string) (string, error) {
	address, err := url.Parse(link)
	if err != nil || address.Scheme != "http" || address.Hostname() != "127.0.0.1" || address.User != nil {
		return "", errors.New("Ungültige lokale Starter-Adresse")
	}
	token := address.Fragment
	address.Fragment = ""
	address.Path = "/api/state"
	address.RawQuery = ""
	request, err := http.NewRequest("GET", address.String(), nil)
	if err != nil {
		return "", err
	}
	request.Header.Set("Authorization", "Bearer "+token)
	client := &http.Client{Timeout: 3 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Do(request)
	if err != nil {
		return "", err
	}
	defer response.Body.Close()
	var state struct {
		Version string `json:"version"`
	}
	if response.StatusCode != 200 || json.NewDecoder(io.LimitReader(response.Body, 2*1024*1024)).Decode(&state) != nil {
		return "", errors.New("Starter antwortet nicht")
	}
	return state.Version, nil
}

func main() {
	root, err := os.UserCacheDir()
	if err != nil {
		showError("Windows-Benutzerverzeichnis fehlt.")
		return
	}
	root = filepath.Join(root, "CloudTIX-PC-Host")
	if err = os.MkdirAll(root, 0700); err != nil {
		showError("CloudTIX-Ordner konnte nicht erstellt werden.")
		return
	}
	release, err := instanceLock(filepath.Join(root, "host.lock"))
	if err != nil {
		if encrypted, readErr := os.ReadFile(filepath.Join(root, "window.dpapi")); readErr == nil {
			if link, decryptErr := unprotect(encrypted); decryptErr == nil && strings.HasPrefix(string(link), "http://127.0.0.1:") {
				version, versionErr := runningVersion(string(link))
				if versionErr == nil && version != strings.TrimSpace(mustRead("payload/version.txt")) {
					showError("Es läuft noch eine ältere CloudTIX-Starter-Version. Dort zuerst „Starter beenden“ drücken oder den alten Starter im Task-Manager schließen. Anschließend die neue EXE erneut öffnen. Gespeicherte Daten bleiben erhalten.")
					return
				}
				if versionErr == nil && openBrowser(string(link)) == nil {
					return
				}
			}
		}
		showError("CloudTIX PC Host läuft bereits. Öffne das vorhandene Starter-Fenster.")
		return
	}
	defer release()
	a := &App{root: root, token: randomSecret(), config: Config{Values: map[string]string{}}, quit: make(chan struct{}), message: "Den vollständigen ENV-Block einfügen. Einrichtung, Datenbestand und Bot-Start werden automatisch geprüft.", phase: "env"}
	json.Unmarshal([]byte(mustRead("payload/fields.json")), &a.fields)
	if raw, err := os.ReadFile(filepath.Join(root, "secrets.dpapi")); err == nil {
		if plain, err := unprotect(raw); err == nil {
			if json.Unmarshal(plain, &a.config) != nil {
				showError("Gespeicherte Konfiguration ist beschädigt.")
				return
			}
		} else {
			showError("Die Secrets gehören zu einem anderen Windows-Konto oder sind beschädigt. Starte mit dem ursprünglichen Konto.")
			return
		}
	}
	if a.config.Values == nil {
		a.config.Values = map[string]string{}
	}
	stamp, _ := os.ReadFile(filepath.Join(root, "installed.txt"))
	a.installed = string(stamp) == a.installStamp(a.config.Dashboard)
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		showError("Lokaler Einrichtungsserver konnte nicht gestartet werden.")
		return
	}
	a.origin = "http://" + listener.Addr().String()
	server := &http.Server{Handler: a.handler(), ReadHeaderTimeout: 10 * time.Second, ReadTimeout: 30 * time.Second, WriteTimeout: 30 * time.Second, IdleTimeout: 60 * time.Second}
	go server.Serve(listener)
	url := a.origin + "/#" + a.token
	if encrypted, encryptErr := protect([]byte(url)); encryptErr == nil {
		atomicWrite(filepath.Join(root, "window.dpapi"), encrypted)
	}
	if err = openBrowser(url); err != nil {
		showError("Öffne im Browser: " + url)
	}
	if _, err := os.Stat(filepath.Join(a.root, "start.pending")); err == nil && a.config.Values["TOKEN"] != "" {
		c, skipped, err := a.prepareENV("")
		if err == nil {
			a.action("Einrichtung nach Windows-Neustart fortsetzen …", func() error { return a.launch(c, skipped) })
		}
	}
	<-a.quit
	server.Close()
}

func payloadBytes() []byte { b, _ := assets.ReadFile("payload/app.zip"); return b }
func (a *App) installStamp(dashboard bool) string {
	hash := sha256.Sum256(payloadBytes())
	return fmt.Sprintf("v2-%x-%t", hash, dashboard)
}
