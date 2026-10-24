package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func testApp(t *testing.T) *App {
	t.Helper()
	a := &App{root: t.TempDir(), token: strings.Repeat("a", 64), origin: "http://127.0.0.1:31991", config: Config{Values: map[string]string{"TOKEN": "private-test-token-do-not-leak", "OWNER_IDS": "1303627964734246944"}}, quit: make(chan struct{})}
	json.Unmarshal([]byte(mustRead("payload/fields.json")), &a.fields)
	return a
}

func request(a *App, path, method, body, token, origin, host string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, a.origin+path, strings.NewReader(body))
	r.Host = host
	if token != "" {
		r.Header.Set("Authorization", "Bearer "+token)
	}
	if origin != "" {
		r.Header.Set("Origin", origin)
	}
	w := httptest.NewRecorder()
	a.handler().ServeHTTP(w, r)
	return w
}

func TestLocalAPIAuthenticationAndSecretIsolation(t *testing.T) {
	a := testApp(t)
	for _, test := range []struct {
		token, origin, host string
		code                int
	}{
		{"", "", "127.0.0.1:31991", 403},
		{a.token, "https://attacker.example", "127.0.0.1:31991", 403},
		{a.token, "", "attacker.example", 403},
		{a.token, a.origin, "127.0.0.1:31991", 200},
	} {
		w := request(a, "/api/state", "GET", "", test.token, test.origin, test.host)
		if w.Code != test.code {
			t.Fatalf("got %d expected %d", w.Code, test.code)
		}
		if strings.Contains(w.Body.String(), a.config.Values["TOKEN"]) {
			t.Fatal("secret exposed")
		}
	}
	w := request(a, "/", "GET", "", "", "", "127.0.0.1:31991")
	if w.Code != 200 || !strings.Contains(w.Header().Get("Content-Security-Policy"), "frame-ancestors 'none'") {
		t.Fatal("UI or browser protection missing")
	}
	if w.Header().Get("Cache-Control") != "no-store" {
		t.Fatal("private response cached")
	}
	if !strings.Contains(w.Body.String(), "Nur Bot") && !strings.Contains(w.Body.String(), "DEIN BOT") {
		t.Fatal("UI not bundled")
	}
}

func TestValidationProtectsApplicationBoundary(t *testing.T) {
	for _, key := range []string{"PATH", "path", "NODE_OPTIONS", "PYTHONSTARTUP", "LD_PRELOAD", "PORT", "DATA_DIR", "NEXT_PUBLIC_DISCORD_CLIENT_SECRET", "CUSTOM_BOT_SOCKET", "NEXT_PUBLIC_DASHBOARD_API_KEY"} {
		if validValues(map[string]string{key: "danger"}) == nil {
			t.Fatal("accepted reserved key", key)
		}
	}
	if err := validValues(map[string]string{"TOKEN": "abc", "AIVEN_CA_CERT": "multi\nline", "GROQ_API_KEY": "local-only"}); err != nil {
		t.Fatal(err)
	}
	c := Config{Values: map[string]string{"TOKEN": "test-token", "OWNER_IDS": "1303627964734246944"}, Mode: "local"}
	if err := validateStart(c); err != nil {
		t.Fatal(err)
	}
	c.Mode = "aiven"
	if validateStart(c) == nil {
		t.Fatal("Aiven allowed missing original keys")
	}
	for _, key := range []string{"AIVEN_DATABASE_URL", "AIVEN_CA_CERT", "RAILWAY_SERVICE_ID", "RAILWAY_ENVIRONMENT_ID", "DASHBOARD_API_KEY", "NEXTAUTH_SECRET"} {
		c.Values[key] = "dummy-original"
	}
	if err := validateStart(c); err != nil {
		t.Fatal(err)
	}
	c.Dashboard = true
	if validateStart(c) == nil {
		t.Fatal("dashboard allowed without OAuth")
	}
	c.Values["DISCORD_CLIENT_ID"] = "123"
	c.Values["DISCORD_CLIENT_SECRET"] = "private"
	if err := validateStart(c); err != nil {
		t.Fatal(err)
	}
}

func TestRedactionAndBoundedLogs(t *testing.T) {
	a := testApp(t)
	a.config.Values["AIVEN_DATABASE_URL"] = "postgres://name:password@host/db"
	a.config.Values["AIVEN_CA_CERT"] = "-----BEGIN CERTIFICATE-----\nprivate-certificate-material\n-----END CERTIFICATE-----"
	line := a.config.Values["TOKEN"] + " postgres://other:secret@host/db private-certificate-material https://discord.com/api/webhooks/123/SECRET"
	clean := redact(line, a.config.Values)
	for _, secret := range []string{"private-test", "password", "other:secret", "private-certificate", "/123/SECRET"} {
		if strings.Contains(clean, secret) {
			t.Fatal("secret leaked", clean)
		}
	}
	for i := 0; i < 900; i++ {
		a.log(line)
	}
	if len(a.logs) != 450 {
		t.Fatal("log is not bounded")
	}
	// A noisy child must not deadlock when one line exceeds the scanner limit.
	r, w := io.Pipe()
	done := make(chan struct{})
	go func() { a.scan(r); close(done) }()
	go func() { w.Write(bytes.Repeat([]byte("x"), 2*1024*1024)); w.Close() }()
	select {
	case <-done:
	case <-time.After(5 * time.Second):
		t.Fatal("oversize output deadlocked")
	}
}

func TestWSLUTF16AndSafeAtomicReplacement(t *testing.T) {
	if got := decodeWSL([]byte{255, 254, 'C', 0, 'l', 0, 'o', 0, 'u', 0, 'd', 0, 'T', 0, 'I', 0, 'X', 0, '-', 0, 'P', 0, 'C', 0, 13, 0, 10, 0}); strings.TrimSpace(got) != distro {
		t.Fatal(got)
	}
	path := t.TempDir() + "/config"
	if err := atomicWrite(path, []byte("first")); err != nil {
		t.Fatal(err)
	}
	if err := atomicWrite(path, []byte("second")); err != nil {
		t.Fatal(err)
	}
	raw, err := os.ReadFile(path)
	if err != nil || string(raw) != "second" {
		t.Fatal("atomic replacement failed", err)
	}
}

func TestStructuredHealthIsRequiredForOnlineStatus(t *testing.T) {
	a := testApp(t)
	a.scan(strings.NewReader("Bot online\n{\"cloudtix_event\":true,\"bot_ready\":true,\"bot_responsive\":true}\n"))
	if !a.ready || !a.responsive {
		t.Fatal("confirmed health not propagated")
	}
	w := request(a, "/api/state", "GET", "", a.token, a.origin, "127.0.0.1:31991")
	var state map[string]any
	if json.Unmarshal(w.Body.Bytes(), &state) != nil || state["bot_ready"] != true {
		t.Fatal("health not visible")
	}
}

func TestDownloadsRequireMatchingChecksumAndReuseVerifiedCache(t *testing.T) {
	a := testApp(t)
	content := []byte("public runtime download fixture")
	hash := fmt.Sprintf("%x", sha256.Sum256(content))
	requests := 0
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requests++
		w.Write(content)
	}))
	defer server.Close()
	path := a.root + "/runtime.wsl"
	if err := a.download(server.URL, strings.Repeat("0", 64), path); err == nil {
		t.Fatal("corrupt runtime accepted")
	}
	if _, err := os.Stat(path); !os.IsNotExist(err) {
		t.Fatal("unverified runtime published")
	}
	if err := a.download(server.URL, hash, path); err != nil {
		t.Fatal(err)
	}
	if err := a.download(server.URL, hash, path); err != nil {
		t.Fatal(err)
	}
	if requests != 2 {
		t.Fatal("verified cache was downloaded again")
	}
}

func TestUIBrowserFixture(t *testing.T) {
	address := os.Getenv("CLOUDTIX_UI_TEST_ADDRESS")
	if address == "" {
		t.Skip("interactive browser fixture only")
	}
	a := testApp(t)
	a.origin = "http://" + address
	a.installed = true
	a.message = "Testoberfläche – keine echten Zugangsdaten"
	server := httptest.NewUnstartedServer(a.handler())
	server.Listener.Close()
	listener, err := listenForTest(address)
	if err != nil {
		t.Fatal(err)
	}
	server.Listener = listener
	server.Start()
	defer server.Close()
	t.Log(a.origin + "/#" + a.token)
	<-time.After(120 * time.Second)
}

func TestWebsiteHealthEventsDoNotChangeDiscordReadiness(t *testing.T) {
	a := testApp(t)
	a.scan(strings.NewReader(`{"cloudtix_event":true,"bot_ready":true,"bot_responsive":true,"guild_count":7}` + "\n"))
	a.scan(strings.NewReader(`{"cloudtix_event":true,"dashboard_ready":true}` + "\n"))
	if !a.ready || !a.responsive || a.guilds != 7 || !a.dashboardReady {
		t.Fatal("website health erased Discord state")
	}
	a.scan(strings.NewReader(`{"cloudtix_event":true,"dashboard_ready":false}` + "\n"))
	if !a.ready || a.dashboardReady {
		t.Fatal("website failure hid bot status")
	}
}
