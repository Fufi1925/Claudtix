package main

import (
	"bytes"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
)

//go:embed windows/enable_wsl.ps1
var windowsSetupScript []byte

type setupEvent struct {
	Status  string `json:"status"`
	Message string `json:"message"`
}

func readSetupReport(path string) ([]setupEvent, error) {
	f, err := os.Open(path)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	const limit = 256 * 1024
	raw, err := io.ReadAll(io.LimitReader(f, limit+1))
	if err != nil || len(raw) > limit {
		return nil, errors.New("Windows-Diagnose überschreitet das Größenlimit")
	}
	var events []setupEvent
	lines := bytes.Split(raw, []byte{'\n'})
	// An elevated helper may currently be appending the last JSON line.
	for _, line := range lines[:len(lines)-1] {
		var event setupEvent
		if json.Unmarshal(line, &event) != nil || event.Message == "" {
			return nil, errors.New("Windows-Diagnose ist ungültig")
		}
		events = append(events, event)
	}
	return events, nil
}

func setupResult(exit uint32, events []setupEvent) error {
	if len(events) > 0 {
		last := events[len(events)-1]
		if last.Status == "ready" && exit == 0 {
			return nil
		}
		if last.Status == "restart" && (exit == 3010 || exit == 1641) {
			return errWindowsRestart
		}
		if last.Status == "error" {
			return fmt.Errorf("WSL-Einrichtung: %s (Windows-Prozesscode %d / 0x%08X)", last.Message, exit, exit)
		}
	}
	return fmt.Errorf("Windows-WSL-Einrichtung ohne bestätigtes Ergebnis beendet (Exitcode %d / 0x%08X). Protokoll speichern; ein weiterer Neustart ist dadurch nicht bestätigt", exit, exit)
}
