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

func (a *App) checkDistro() error {
	name, err := wslOutput("--distribution", distro, "--user", "root", "--exec", "cat", "/etc/cloudtix-desktop")
	if err != nil || !strings.HasPrefix(name, "CloudTIX Desktop v1") {
		return errors.New("Eine WSL-Distribution namens CloudTIX-PC existiert bereits ohne CloudTIX-Kennung. Sie wird nicht verändert. Bitte einen freien Namen verwenden lassen")
	}
	return nil
}

func (a *App) install() error {
	a.mu.Lock()
	dashboard := a.config.Dashboard
	a.installed = false
	a.mu.Unlock()
	listed, err := wslOutput("--list", "--quiet")
	if err != nil {
		return errors.New("WSL ist noch nicht bereit. Klicke auf „WSL für Windows aktivieren“, bestätige Windows und starte den PC bei Bedarf neu. Danach diese EXE erneut öffnen")
	}
	found := false
	for _, name := range strings.Split(listed, "\n") {
		if strings.TrimSpace(name) == distro {
			found = true
		}
	}
	if !found {
		a.log("Eigene Ubuntu-Umgebung herunterladen (etwa 371 MiB); SHA256 wird geprüft …")
		var runtime struct {
			URL string `json:"ubuntu_url"`
			SHA string `json:"ubuntu_sha256"`
		}
		if err = json.Unmarshal([]byte(mustRead("runtimes.json")), &runtime); err != nil {
			return err
		}
		archive := filepath.Join(a.root, "ubuntu.wsl")
		if err = a.download(runtime.URL, runtime.SHA, archive); err != nil {
			return err
		}
		a.log("Geprüftes Ubuntu für die automatische Einrichtung vorbereiten …")
		prepared := filepath.Join(a.root, "ubuntu-cloudtix.tar.gz")
		if err = prepareRootfs(archive, prepared); err != nil {
			return errors.New("Ubuntu-Umgebung konnte nicht vorbereitet werden. Download und freien Speicher prüfen")
		}
		location := filepath.Join(a.root, "linux")
		if err = os.MkdirAll(location, 0700); err != nil {
			return err
		}
		a.log("Eigene WSL-2-Distribution importieren. Andere Linux-Installationen bleiben erhalten …")
		if err = a.run(wslPath(), "--import", distro, location, prepared, "--version", "2"); err != nil {
			return errors.New("WSL-Import fehlgeschlagen. WSL 2 und Hardware-Virtualisierung müssen verfügbar sein. Nach Windows-Neustart erneut versuchen")
		}
		// Claim only a distribution just created successfully by this invocation.
		if err = a.run(wslPath(), "--distribution", distro, "--user", "root", "--exec", "/bin/sh", "-c", "umask 077; printf 'CloudTIX Desktop v1\\n' > /etc/cloudtix-desktop"); err != nil {
			return errors.New("Neue WSL-Umgebung konnte nicht initialisiert werden")
		}
	}
	if err = a.checkDistro(); err != nil {
		return err
	}
	if err = atomicWrite(filepath.Join(a.root, "app.zip"), payloadBytes()); err != nil {
		return err
	}
	if err = atomicWrite(filepath.Join(a.root, "install.sh"), []byte(strings.ReplaceAll(mustRead("host/install.sh"), "\r\n", "\n"))); err != nil {
		return err
	}
	zipPath, err := wslOutput("--distribution", distro, "--user", "root", "--exec", "wslpath", "-u", filepath.Join(a.root, "app.zip"))
	if err != nil {
		return errors.New("Windows-Pfad konnte nicht in WSL geöffnet werden")
	}
	scriptPath, err := wslOutput("--distribution", distro, "--user", "root", "--exec", "wslpath", "-u", filepath.Join(a.root, "install.sh"))
	if err != nil {
		return errors.New("Installationsskript ist in WSL nicht erreichbar")
	}
	if err = a.run(wslPath(), "--distribution", distro, "--user", "root", "--exec", "/bin/bash", scriptPath, zipPath, fmt.Sprint(dashboard)); err != nil {
		return errors.New("Einrichtung fehlgeschlagen. Siehe Protokoll. Daten und Secrets bleiben erhalten; Einrichtung kann erneut gestartet werden")
	}
	if err = atomicWrite(filepath.Join(a.root, "installed.txt"), []byte(a.installStamp(dashboard))); err != nil {
		return err
	}
	a.mu.Lock()
	a.installed = true
	a.message = "Einrichtung fertig. Secrets speichern und „Bot starten“ drücken."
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
		return errors.New("WSL-Bot-Prozess konnte nicht gestartet werden")
	}
	if _, err = input.Write(append(packet, '\n')); err != nil {
		input.Close()
		cmd.Process.Kill()
		cmd.Wait()
		writer.Close()
		reader.Close()
		return errors.New("Secrets konnten nicht an den Bot übergeben werden")
	}
	done := make(chan struct{})
	a.mu.Lock()
	a.worker = cmd
	a.input = input
	a.workerDone = done
	a.running = true
	a.ready = false
	a.responsive = false
	a.message = "Bot startet … Die Anzeige „Verbunden“ erscheint erst nach bestätigter Discord-Verbindung."
	a.mu.Unlock()
	go func() {
		scanned := make(chan struct{})
		go func() { defer close(scanned); a.scan(reader) }()
		err := cmd.Wait()
		input.Close()
		writer.Close()
		<-scanned
		reader.Close()
		a.mu.Lock()
		a.running = false
		a.ready = false
		a.responsive = false
		a.worker = nil
		a.input = nil
		if err != nil {
			a.message = "Bot-Host beendet. Protokoll prüfen und gegebenenfalls erneut starten."
		} else {
			a.message = "Bot gestoppt. Deine Daten bleiben gespeichert."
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
