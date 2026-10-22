package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestWindowsSetupReportRequiresConfirmedResult(t *testing.T) {
	path := filepath.Join(t.TempDir(), "report.jsonl")
	raw := "{\"message\":\"Prüfung läuft\"}\n{\"status\":\"ready\",\"message\":\"Bereit\"}\n"
	if err := os.WriteFile(path, []byte(raw+`{"message":"partial`), 0600); err != nil {
		t.Fatal(err)
	}
	events, err := readSetupReport(path)
	if err != nil || len(events) != 2 || events[0].Message != "Prüfung läuft" {
		t.Fatal("UTF8/partial report handling", events, err)
	}
	if err := setupResult(0, events); err != nil {
		t.Fatal(err)
	}
	if setupResult(1, events) == nil || setupResult(0, nil) == nil {
		t.Fatal("unconfirmed activation accepted")
	}
	restart := []setupEvent{{Status: "restart", Message: "feature restart required"}}
	if !errors.Is(setupResult(3010, restart), errWindowsRestart) || errors.Is(setupResult(1, restart), errWindowsRestart) || errors.Is(setupResult(3010, nil), errWindowsRestart) {
		t.Fatal("reboot inferred without actual feature/MSI confirmation")
	}
	err = setupResult(1, []setupEvent{{Status: "error", Message: "DISM 0x800f081f: Quelldateien fehlen"}})
	if err == nil || !strings.Contains(err.Error(), "0x800f081f") || !strings.Contains(err.Error(), "Prozesscode 1") || errors.Is(err, errWindowsRestart) {
		t.Fatal("real error lost or wrongly classified as reboot", err)
	}
	if err := os.WriteFile(path, []byte(strings.Repeat("x", 256*1024+1)), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := readSetupReport(path); err == nil {
		t.Fatal("oversized report accepted")
	}
}
