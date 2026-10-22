package main

import (
	"errors"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var errWindowsRestart = errors.New("Windows muss neu gestartet werden, um WSL fertig zu aktivieren. Im Windows-Startmenü „Neu starten“ wählen und danach diese EXE wieder öffnen. Die Einrichtung wird automatisch fortgesetzt; den ENV-Block brauchst du nicht erneut einzugeben")
var errOtherDistribution = errors.New("Die vorhandene Distribution CloudTIX-PC gehört nicht zu diesem Starter. Sie wird zum Schutz ihrer Daten nicht verändert")

func (a *App) stage(phase, message string) {
	a.mu.Lock()
	a.phase = phase
	a.message = message
	a.mu.Unlock()
	a.log(message)
}

func (a *App) prepareENV(raw string) (Config, int, error) {
	a.mu.Lock()
	previous := clone(a.config)
	busy := a.busy || a.running
	a.mu.Unlock()
	if busy {
		return Config{}, 0, errors.New("Zuerst den laufenden Bot stoppen oder die Einrichtung abwarten")
	}
	if strings.TrimSpace(raw) == "" {
		if previous.Values["TOKEN"] == "" {
			return Config{}, 0, errors.New("Zuerst den vollständigen ENV-Block einfügen")
		}
		c, err := normalizeConfig(clone(previous).Values, previous)
		return c, 0, err
	}
	values, skipped, err := parseENV(raw)
	if err != nil {
		return Config{}, 0, err
	}
	c, err := normalizeConfig(values, previous)
	return c, skipped, err
}

// One action owns the full lifecycle, including resuming after WSL activation.
// Test hooks replace external operations; production always uses DPAPI and WSL.
func (a *App) launch(c Config, skipped int) (err error) {
	a.stage("check", "ENV erkannt. Bot-Zugang und Besitzer automatisch prüfen …")
	probe := a.probeIdentity
	if probe == nil {
		probe = probeBot
	}
	identity, err := probe(c.Values)
	if err != nil {
		return err
	}
	if c.Values["OWNER_IDS"] == "" {
		c.Values["OWNER_IDS"] = identity.Owner
	}
	if err = validateStart(c); err != nil {
		return err
	}
	save := a.persistConfig
	if save == nil {
		save = a.saveConfig
	}
	if err = save(c); err != nil {
		return err
	}
	a.mu.Lock()
	a.config = c
	a.botName = identity.Name
	a.revision = time.Now().UnixNano()
	a.needsRestart = false
	a.mu.Unlock()
	if skipped > 0 {
		a.log("Lokale Ports und Prozessvorgaben wurden automatisch übernommen; passende Railway-Prozessvariablen wurden übersprungen.")
	}
	pending := filepath.Join(a.root, "start.pending")
	if err = atomicWrite(pending, []byte("resume setup only\n")); err != nil {
		return err
	}
	defer func() {
		if !errors.Is(err, errWindowsRestart) {
			os.Remove(pending)
		}
	}()
	a.stage("setup", "Windows-/Linux-Umgebung prüfen und fehlende Komponenten automatisch einrichten …")
	install := a.installEnv
	if install == nil {
		install = a.install
	}
	if err = install(); err != nil {
		return err
	}
	a.stage("storage", "Installation abgeschlossen. Vorhandene Daten und Discord-Server laden …")
	start := a.startHost
	if start == nil {
		start = a.start
	}
	return start()
}
