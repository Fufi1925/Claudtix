package main

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestCompleteENVExportAndAutomaticConfiguration(t *testing.T) {
	raw := "\ufeff# Railway export\r\nTOKEN=valid-test-token\r\nADMIN_IDS=1303627964734246944\r\nPORT=8080\r\nNODE_OPTIONS=ignored\r\nAIVEN_DATABASE_URL=postgres://fixture\r\nDASHBOARD_API_KEY=original-key\r\nNEXTAUTH_SECRET=original-session\r\nAIVEN_CA_CERT=\"-----BEGIN CERTIFICATE-----\r\nfixture-body\r\n-----END CERTIFICATE-----\"\r\n"
	for i := 0; i < 100; i++ {
		raw += fmt.Sprintf("EXTRA_%d=value-%d\n", i, i)
	}
	values, skipped, err := parseENV(raw)
	if err != nil {
		t.Fatal(err)
	}
	if skipped != 2 || len(values) != 106 {
		t.Fatal("not all fields classified", skipped, len(values))
	}
	if !strings.Contains(values["AIVEN_CA_CERT"], "\nfixture-body\n") {
		t.Fatal("multiline certificate lost")
	}
	c, err := normalizeConfig(values, Config{})
	if err != nil {
		t.Fatal(err)
	}
	if c.Mode != "aiven" || !c.Dashboard || c.Values["OWNER_IDS"] != "1303627964734246944" {
		t.Fatal("automatic setup failed")
	}
	// Railway's automatically injected metadata is absent in a raw export; the
	// PC must discover its actual existing scope instead of requiring typed IDs.
	c.Values["DISCORD_CLIENT_ID"], c.Values["DISCORD_CLIENT_SECRET"] = "123456789012345678", "oauth-fixture"
	if err := validateStart(c); err != nil {
		t.Fatal(err)
	}
}

func TestInvalidBlocksAreAtomicAndDoNotEchoValues(t *testing.T) {
	for _, raw := range []string{"TOKEN=private-value\nBAD LINE", "TOKEN='unterminated-secret", "TOKEN=secret-one\nTOKEN=secret-two", "BAD-NAME=private-value", "KEY=\"secret\"trailing"} {
		values, _, err := parseENV(raw)
		if err == nil || values != nil {
			t.Fatal("partial or invalid import accepted")
		}
		if strings.Contains(err.Error(), "private-value") || strings.Contains(err.Error(), "secret-one") {
			t.Fatal("error echoed a value")
		}
	}
	var tooMany strings.Builder
	for i := 0; i < 251; i++ {
		fmt.Fprintf(&tooMany, "KEY_%d=value\n", i)
	}
	if _, _, err := parseENV(tooMany.String()); err == nil {
		t.Fatal("over limit accepted")
	}
}

func TestWholeBlockReplacementAndDataProtection(t *testing.T) {
	old := Config{Values: map[string]string{"TOKEN": "old-token", "OLD_KEY": "remove-this", "DASHBOARD_API_KEY": "retain-local-key"}, Mode: "local"}
	values, _, err := parseENV("BOT_TOKEN=Bot new-token\nOWNER_IDS=\"[1303627964734246944, 1033826242270609449]\"\nEXAMPLE=\"quoted \\\"text\\\" # value\"\n")
	if err != nil {
		t.Fatal(err)
	}
	c, err := normalizeConfig(values, old)
	if err != nil {
		t.Fatal(err)
	}
	if c.Values["OLD_KEY"] != "" || c.Values["TOKEN"] != "new-token" || c.Values["DASHBOARD_API_KEY"] != "retain-local-key" {
		t.Fatal("whole-block replacement or local key preservation failed")
	}
	if c.Values["OWNER_IDS"] != "1303627964734246944,1033826242270609449" {
		t.Fatal("owner IDs not normalized")
	}
	if _, err := normalizeConfig(map[string]string{"TOKEN": "new-token"}, Config{Mode: "aiven"}); err == nil {
		t.Fatal("old remote data silently replaced with empty local data")
	}
	if _, err := normalizeConfig(map[string]string{"TOKEN": "new-token", "AIVEN_DATABASE_URL": "postgres://fixture"}, Config{}); err == nil {
		t.Fatal("partial Aiven credentials accepted")
	}
}

func TestRotatedDatabaseURIReplacesSavedValueThroughLaunch(t *testing.T) {
	for _, uri := range []string{
		"postgresql://fixture:new-password@fixture.invalid:17003/defaultdb?sslmode=require",
		"postgres://fixture:P%40ss%3A%25%23%2F%5C%6E@fixture.invalid:17003/defaultdb?sslmode=require",
	} {
		a := testApp(t)
		a.config = Config{Mode: "aiven", Values: map[string]string{"TOKEN": "fixture", "AIVEN_DATABASE_URL": "postgresql://stale:old@old.invalid:1234/old"}}
		raw := "TOKEN=fixture-token\nOWNER_IDS=1303627964734246944\nAIVEN_DATABASE_URL=\"" + uri + "\"\nAIVEN_CA_CERT=fixture-ca\nDASHBOARD_API_KEY=fixture-key\nNEXTAUTH_SECRET=fixture-session\n"
		config, skipped, err := a.prepareENV(raw)
		if err != nil {
			t.Fatal(err)
		}
		config.Values["DISCORD_CLIENT_ID"], config.Values["DISCORD_CLIENT_SECRET"] = "123456789012345678", "oauth-fixture"
		a.probeIdentity = func(map[string]string) (botIdentity, error) {
			return botIdentity{ID: "123456789012345678", Owner: "1303627964734246944"}, nil
		}
		persisted, started := false, false
		a.persistConfig = func(c Config) error {
			if c.Values["AIVEN_DATABASE_URL"] != uri {
				t.Fatal("new URI changed before persistence")
			}
			persisted = true
			return nil
		}
		a.installEnv = func() error { return nil }
		a.startHost = func() error {
			if a.config.Values["AIVEN_DATABASE_URL"] != uri {
				t.Fatal("start reused stale or changed credentials")
			}
			started = true
			return nil
		}
		if err := a.launch(config, skipped); err != nil {
			t.Fatal(err)
		}
		if !persisted || !started {
			t.Fatal("updated configuration did not reach persistence and start")
		}
	}
}

func TestSetupAutomaticallyInstallsThenStartsAndResumesAfterRestart(t *testing.T) {
	a := testApp(t)
	var order []string
	a.probeIdentity = func(map[string]string) (botIdentity, error) {
		order = append(order, "probe")
		return botIdentity{ID: "123456789012345678", Name: "Test Bot", Owner: "1303627964734246944"}, nil
	}
	a.persistConfig = func(Config) error { order = append(order, "save"); return nil }
	a.installEnv = func() error { order = append(order, "install"); return errWindowsRestart }
	a.startHost = func() error { order = append(order, "start"); return nil }
	c, err := normalizeConfig(map[string]string{"TOKEN": "fixture-token"}, Config{})
	if err != nil {
		t.Fatal(err)
	}
	c.Values["DISCORD_CLIENT_ID"], c.Values["DISCORD_CLIENT_SECRET"] = "123456789012345678", "oauth-fixture"
	if err := a.launch(c, 0); !errors.Is(err, errWindowsRestart) {
		t.Fatal("restart not distinguished", err)
	}
	if _, err := os.Stat(filepath.Join(a.root, "start.pending")); err != nil {
		t.Fatal("resume intent lost")
	}
	if strings.Join(order, ",") != "probe,save,install" {
		t.Fatal(order)
	}
	order = nil
	a.installEnv = func() error { order = append(order, "install"); return nil }
	resumed, _, err := a.prepareENV("")
	if err != nil {
		t.Fatal(err)
	}
	if err = a.launch(resumed, 0); err != nil {
		t.Fatal(err)
	}
	if strings.Join(order, ",") != "probe,save,install,start" {
		t.Fatal("automatic start missing", order)
	}
	if _, err = os.Stat(filepath.Join(a.root, "start.pending")); !os.IsNotExist(err) {
		t.Fatal("stale auto-start intent retained")
	}
	if a.config.Values["OWNER_IDS"] != "1303627964734246944" {
		t.Fatal("owner not discovered")
	}
}

func TestIndividualConfigurationEndpointRemoved(t *testing.T) {
	a := testApp(t)
	w := request(a, "/api/config", "POST", `{"values":{"TOKEN":"individual-value"}}`, a.token, a.origin, "127.0.0.1:31991")
	if w.Code != 404 {
		t.Fatal("legacy individual-secret route is still available")
	}
	w = request(a, "/api/launch", "POST", `{"env":"BAD LINE"}`, a.token, a.origin, "127.0.0.1:31991")
	if w.Code != 400 || a.busy {
		t.Fatal("bad ENV started setup")
	}
}

func TestSavedBotOnlyProfileEnablesDashboardWithoutChangingSecrets(t *testing.T) {
	a := testApp(t)
	a.config.Dashboard = false
	a.config.Mode = "local"
	a.config.Values["DISCORD_CLIENT_ID"] = "123456789012345678"
	a.config.Values["DISCORD_CLIENT_SECRET"] = "saved-oauth-secret"
	config, _, err := a.prepareENV("")
	if err != nil || !config.Dashboard || config.Values["TOKEN"] != a.config.Values["TOKEN"] || config.Values["DISCORD_CLIENT_SECRET"] != "saved-oauth-secret" {
		t.Fatal("saved bot-only profile not safely upgraded", err)
	}
	if err := validateStart(config); err != nil {
		t.Fatal(err)
	}
}
