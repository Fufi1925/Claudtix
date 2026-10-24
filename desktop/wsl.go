package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
	"unicode/utf16"
)

const distro = "CloudTIX-PC"

func decodeWSL(b []byte) string {
	if bytes.Contains(b, []byte{0}) || bytes.HasPrefix(b, []byte{255, 254}) {
		if bytes.HasPrefix(b, []byte{255, 254}) {
			b = b[2:]
		}
		var words []uint16
		for i := 0; i+1 < len(b); i += 2 {
			words = append(words, uint16(b[i])|uint16(b[i+1])<<8)
		}
		return string(utf16.Decode(words))
	}
	return string(b)
}

func wslOutput(args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, wslPath(), args...)
	hideWindow(cmd)
	b, err := cmd.CombinedOutput()
	return strings.TrimSpace(decodeWSL(b)), err
}

func (a *App) download(address, digest, destination string) error {
	if raw, err := os.Open(destination); err == nil {
		h := sha256.New()
		_, err = io.Copy(h, raw)
		raw.Close()
		if err == nil && hex.EncodeToString(h.Sum(nil)) == digest {
			a.log("Geprüfter Download wird wiederverwendet.")
			return nil
		}
	}
	client := &http.Client{Timeout: 30 * time.Minute, CheckRedirect: func(r *http.Request, via []*http.Request) error {
		if r.URL.Scheme != "https" || len(via) > 5 {
			return errors.New("Unsichere Download-Weiterleitung")
		}
		return nil
	}}
	response, err := client.Get(address)
	if err != nil {
		return errors.New("Download nicht erreichbar. Internetverbindung prüfen und Einrichtung erneut starten")
	}
	defer response.Body.Close()
	if response.StatusCode != 200 {
		return fmt.Errorf("Download nicht verfügbar (HTTP %d)", response.StatusCode)
	}
	tmp, err := os.CreateTemp(a.root, "download-*.part")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	h := sha256.New()
	writer := io.MultiWriter(tmp, h)
	buf := make([]byte, 256*1024)
	var total, last int64
	for {
		n, readErr := response.Body.Read(buf)
		if n > 0 {
			total += int64(n)
			if total > 2*1024*1024*1024 {
				tmp.Close()
				return errors.New("Download überschreitet das Größenlimit")
			}
			if _, err = writer.Write(buf[:n]); err != nil {
				tmp.Close()
				return err
			}
			if total-last >= 8*1024*1024 {
				a.log(fmt.Sprintf("Ubuntu-Download: %d MiB geladen …", total/(1024*1024)))
				last = total
			}
		}
		if readErr == io.EOF {
			break
		}
		if readErr != nil {
			tmp.Close()
			return errors.New("Download unterbrochen. Einrichtung erneut starten")
		}
	}
	if err = tmp.Close(); err != nil {
		return err
	}
	if hex.EncodeToString(h.Sum(nil)) != digest {
		return errors.New("Download-Prüfsumme stimmt nicht. Die Datei wurde verworfen")
	}
	os.Remove(destination) // Only a failed, verified-as-different download cache; never user data.
	return os.Rename(tmp.Name(), destination)
}

func (a *App) query(args ...string) (string, error) {
	if a.queryWSL != nil {
		return a.queryWSL(args...)
	}
	return wslOutput(args...)
}
func (a *App) execWSL(args ...string) error {
	if a.executeWSL != nil {
		return a.executeWSL(args...)
	}
	return a.run(wslPath(), args...)
}
func (a *App) activate() error {
	if a.activateWSL != nil {
		return a.activateWSL()
	}
	return enableWSL(a.root, a.log)
}
func (a *App) checkDistro() error {
	name, err := a.query("--distribution", distro, "--user", "root", "--exec", "/bin/sh", "-c", "if test -f /etc/cloudtix-desktop; then cat /etc/cloudtix-desktop; else printf __CLOUDTIX_NO_MARKER__; fi")
	if err != nil {
		if name != "" {
			a.log(name)
		}
		return errors.New("Die CloudTIX-Linux-Umgebung konnte nicht geöffnet werden. Der Windows-/WSL-Fehler steht im Protokoll; Installation erneut ausführen")
	}
	if strings.HasPrefix(name, "CloudTIX Desktop v1") {
		return nil
	}
	owns := a.ownsDistro
	if owns == nil {
		owns = ownedWSLDistribution
	}
	if owns(filepath.Join(a.root, "linux")) {
		a.log("Unterbrochene eigene CloudTIX-Installation erkannt; Einrichtung wird fortgesetzt.")
		return a.execWSL("--distribution", distro, "--user", "root", "--exec", "/bin/sh", "-c", "umask 077; printf 'CloudTIX Desktop v1\\n' > /etc/cloudtix-desktop")
	}
	return errOtherDistribution
}

func (a *App) prepareImage() (string, error) {
	if a.imagePath != nil {
		return a.imagePath()
	}
	a.stage("setup", "Eigene Ubuntu-Umgebung herunterladen und prüfen (etwa 371 MiB) …")
	var runtime struct {
		URL string `json:"ubuntu_url"`
		SHA string `json:"ubuntu_sha256"`
	}
	if err := json.Unmarshal([]byte(mustRead("runtimes.json")), &runtime); err != nil {
		return "", err
	}
	archive := filepath.Join(a.root, "ubuntu.wsl")
	if err := a.download(runtime.URL, runtime.SHA, archive); err != nil {
		return "", err
	}
	a.stage("setup", "Geprüftes Ubuntu ohne interaktive Benutzerabfrage vorbereiten …")
	prepared := filepath.Join(a.root, "ubuntu-cloudtix.tar.gz")
	if err := prepareRootfs(archive, prepared); err != nil {
		return "", errors.New("Ubuntu-Archiv konnte nicht vorbereitet werden. Freien Speicher und Protokoll prüfen")
	}
	return prepared, nil
}

func (a *App) ensureDistribution() error {
	// --list may fail when WSL has no installed distribution. That is exactly
	// the case import handles; it must never be treated as a readiness gate.
	listed, listErr := a.query("--list", "--quiet")
	found := false
	for _, name := range strings.Split(listed, "\n") {
		if strings.TrimSpace(name) == distro {
			found = true
		}
	}
	if listErr != nil {
		a.log("WSL meldet noch keine verwendbare Distributionsliste. Die eigene Distribution wird direkt geprüft/importiert.")
		if listed != "" {
			a.log(listed)
		}
		owns := a.ownsDistro
		if owns == nil {
			owns = ownedWSLDistribution
		}
		found = owns(filepath.Join(a.root, "linux"))
	}
	if !found {
		// Missing wsl.exe or the optional component can be fixed before the
		// large download. A version command does not require a default distro.
		if _, err := a.query("--version"); err != nil {
			if _, statusErr := a.query("--status"); statusErr != nil {
				a.stage("setup", "Windows-Komponenten für WSL aktivieren. Bitte die Windows-Abfrage bestätigen …")
				if err = a.activate(); err != nil {
					return err
				}
			}
		}
		image, err := a.prepareImage()
		if err != nil {
			return err
		}
		location := filepath.Join(a.root, "linux")
		if err = os.MkdirAll(location, 0700); err != nil {
			return err
		}
		a.stage("setup", "Eigene WSL-2-Umgebung importieren …")
		if err = a.execWSL("--import", distro, location, image, "--version", "2"); err != nil {
			// An installed WSL package can still have inactive Windows features.
			// Try component activation once, honor restart, then retry import.
			a.stage("setup", "WSL-Import noch nicht möglich. Windows-Komponenten prüfen und aktivieren …")
			if activationErr := a.activate(); activationErr != nil {
				return activationErr
			}
			if retryErr := a.execWSL("--import", distro, location, image, "--version", "2"); retryErr != nil {
				return errors.New("Windows konnte die WSL-2-Umgebung nicht importieren. Das genaue Ergebnis steht im Protokoll. Hardware-Virtualisierung und einen eventuell ausstehenden Windows-Neustart prüfen")
			}
		}
		if err = a.execWSL("--distribution", distro, "--user", "root", "--exec", "/bin/sh", "-c", "umask 077; printf 'CloudTIX Desktop v1\\n' > /etc/cloudtix-desktop"); err != nil {
			return errors.New("Die eigene WSL-Umgebung wurde importiert, konnte aber noch nicht geöffnet werden. Windows-Neustart prüfen; anschließend erneut starten")
		}
	}
	err := a.checkDistro()
	if err == nil || errors.Is(err, errOtherDistribution) {
		return err
	}
	a.stage("setup", "Vorhandene eigene Linux-Umgebung ist noch nicht startbereit. Windows-Komponenten aktivieren …")
	if err = a.activate(); err != nil {
		return err
	}
	return a.checkDistro()
}

func (a *App) install() error {
	a.mu.Lock()
	dashboard := a.config.Dashboard
	a.installed = false
	a.mu.Unlock()
	if err := a.ensureDistribution(); err != nil {
		return err
	}
	stamp := a.installStamp(dashboard)
	if _, err := a.query("--distribution", distro, "--user", "cloudtix", "--exec", "/opt/cloudtix/venv/bin/python", "/opt/cloudtix/app/desktop/host/check_install.py", stamp); err == nil {
		a.mu.Lock()
		a.installed = true
		a.mu.Unlock()
		return nil
	}
	a.stage("install", "Bot-Dateien und Abhängigkeiten automatisch installieren/reparieren …")
	if err := atomicWrite(filepath.Join(a.root, "app.zip"), payloadBytes()); err != nil {
		return err
	}
	if err := atomicWrite(filepath.Join(a.root, "install.sh"), []byte(strings.ReplaceAll(mustRead("host/install.sh"), "\r\n", "\n"))); err != nil {
		return err
	}
	zipPath, err := a.query("--distribution", distro, "--user", "root", "--exec", "wslpath", "-u", filepath.Join(a.root, "app.zip"))
	if err != nil {
		return errors.New("Bot-Paket ist aus WSL nicht erreichbar. Windows-Laufwerkseinbindung prüfen")
	}
	scriptPath, err := a.query("--distribution", distro, "--user", "root", "--exec", "wslpath", "-u", filepath.Join(a.root, "install.sh"))
	if err != nil {
		return errors.New("Einrichtungsskript ist aus WSL nicht erreichbar")
	}
	if err = a.execWSL("--distribution", distro, "--user", "root", "--exec", "/bin/bash", "--noprofile", "--norc", scriptPath, zipPath, fmt.Sprint(dashboard), stamp); err != nil {
		return errors.New("Die Bot-Installation ist fehlgeschlagen. Den konkreten Paket-/Windows-Fehler im Protokoll prüfen. Mit demselben ENV-Block kann die Einrichtung fortgesetzt werden")
	}
	if output, checkErr := a.query("--distribution", distro, "--user", "cloudtix", "--exec", "/opt/cloudtix/venv/bin/python", "/opt/cloudtix/app/desktop/host/check_install.py", stamp); checkErr != nil {
		if strings.TrimSpace(output) != "" {
			a.log(output)
		}
		return errors.New("Die Installation wurde noch nicht vollständig bestätigt. Bot startet erst nach erfolgreicher Prüfung; Protokoll speichern und Einrichtung erneut starten")
	}
	if err = atomicWrite(filepath.Join(a.root, "installed.txt"), []byte(stamp)); err != nil {
		return err
	}
	a.mu.Lock()
	a.installed = true
	a.mu.Unlock()
	return nil
}

func (a *App) start() error {
	if err := a.checkDistro(); err != nil {
		return err
	}
	a.mu.Lock()
	c := clone(a.config)
	a.mu.Unlock()
	if err := validateStart(c); err != nil {
		return err
	}
	packet, err := json.Marshal(c)
	if err != nil {
		return err
	}
	cmd := exec.Command(wslPath(), "--distribution", distro, "--user", "cloudtix", "--exec", "/opt/cloudtix/venv/bin/python", "-u", "/opt/cloudtix/app/desktop/host/runtime.py")
	return a.runHostProcess(cmd, packet)
}

func (a *App) runHostProcess(cmd *exec.Cmd, packet []byte) error {
	a.mu.Lock()
	a.ready = false
	a.responsive = false
	a.dashboardReady = false
	a.guilds = 0
	a.phase = "storage"
	a.mu.Unlock()
	hideWindow(cmd)
	input, err := cmd.StdinPipe()
	if err != nil {
		return err
	}
	reader, writer := io.Pipe()
	cmd.Stdout, cmd.Stderr = writer, writer
	if err = cmd.Start(); err != nil {
		input.Close()
		writer.Close()
		reader.Close()
		return errors.New("WSL-Host-Prozess konnte nicht gestartet werden")
	}
	scanned := make(chan struct{})
	go func() { defer close(scanned); a.scan(reader) }()
	sent := make(chan error, 1)
	go func() { _, writeErr := input.Write(append(packet, '\n')); sent <- writeErr }()
	select {
	case err = <-sent:
	case <-time.After(45 * time.Second):
		err = errors.New("WSL hat die Startdaten nicht angenommen")
	}
	if err != nil {
		input.Close()
		cmd.Process.Kill()
		cmd.Wait()
		writer.Close()
		<-scanned
		reader.Close()
		return errors.New("Secrets konnten nicht an den Bot übergeben werden")
	}
	done := make(chan struct{})
	a.mu.Lock()
	a.worker = cmd
	a.input = input
	a.workerDone = done
	a.running = true
	if !a.ready {
		a.message = "Vorhandene Serverdaten werden automatisch geprüft; Discord-Verbindung wird aufgebaut …"
		a.phase = "storage"
	}
	a.mu.Unlock()
	go func() {
		err := cmd.Wait()
		input.Close()
		writer.Close()
		<-scanned
		reader.Close()
		a.mu.Lock()
		a.running = false
		a.ready = false
		a.responsive = false
		a.dashboardReady = false
		a.worker = nil
		a.input = nil
		if err != nil {
			a.message = "Bot-/Website-Start fehlgeschlagen. Den konkreten Fehler im Protokoll prüfen und den vollständigen ENV-Block gegebenenfalls ersetzen."
			a.phase = "error"
		} else {
			a.message = "Bot und Website gestoppt. Deine Daten bleiben gespeichert."
			a.phase = "stopped"
		}
		a.mu.Unlock()
		close(done)
	}()
	go func() {
		timer := time.NewTicker(5 * time.Second)
		defer timer.Stop()
		for {
			select {
			case <-done:
				return
			case <-timer.C:
				if _, err := io.WriteString(input, "{\"command\":\"ping\"}\n"); err != nil {
					return
				}
			}
		}
	}()
	return nil
}

func (a *App) stop() {
	a.mu.Lock()
	input, worker, done := a.input, a.worker, a.workerDone
	a.mu.Unlock()
	if input == nil || worker == nil {
		return
	}
	io.WriteString(input, "{\"command\":\"stop\"}\n")
	select {
	case <-done:
	case <-time.After(25 * time.Second):
		input.Close() // EOF / missing heartbeat makes the Linux supervisor kill its process groups.
		worker.Process.Kill()
		select {
		case <-done:
		case <-time.After(5 * time.Second):
		}
	}
}
