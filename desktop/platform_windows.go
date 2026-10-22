//go:build windows

package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

var crypt32 = syscall.NewLazyDLL("crypt32.dll")
var kernel32 = syscall.NewLazyDLL("kernel32.dll")
var shell32 = syscall.NewLazyDLL("shell32.dll")
var user32 = syscall.NewLazyDLL("user32.dll")

type dataBlob struct {
	Size uint32
	Data *byte
}

func dpapi(data []byte, decrypt bool) ([]byte, error) {
	if len(data) == 0 {
		return nil, errors.New("Leere Secrets-Datei")
	}
	in := dataBlob{uint32(len(data)), &data[0]}
	var out dataBlob
	name := "CryptProtectData"
	if decrypt {
		name = "CryptUnprotectData"
	}
	// CRYPTPROTECT_UI_FORBIDDEN; no machine-wide flag: current user only.
	r, _, err := crypt32.NewProc(name).Call(uintptr(unsafe.Pointer(&in)), 0, 0, 0, 0, 1, uintptr(unsafe.Pointer(&out)))
	runtime.KeepAlive(data)
	if r == 0 {
		return nil, err
	}
	defer kernel32.NewProc("LocalFree").Call(uintptr(unsafe.Pointer(out.Data)))
	return append([]byte(nil), unsafe.Slice(out.Data, int(out.Size))...), nil
}
func protect(data []byte) ([]byte, error)   { return dpapi(data, false) }
func unprotect(data []byte) ([]byte, error) { return dpapi(data, true) }
func hideWindow(cmd *exec.Cmd) {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x08000000}
}
func systemDirectory() string {
	buffer := make([]uint16, 32768)
	n, _, _ := kernel32.NewProc("GetSystemDirectoryW").Call(uintptr(unsafe.Pointer(&buffer[0])), uintptr(len(buffer)))
	if n == 0 || n >= uintptr(len(buffer)) {
		return `C:\Windows\System32`
	}
	return syscall.UTF16ToString(buffer[:n])
}
func wslPath() string { return filepath.Join(systemDirectory(), "wsl.exe") }
func shell(verb, path, args string) error {
	v, _ := syscall.UTF16PtrFromString(verb)
	p, _ := syscall.UTF16PtrFromString(path)
	a, _ := syscall.UTF16PtrFromString(args)
	r, _, err := shell32.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(v)), uintptr(unsafe.Pointer(p)), uintptr(unsafe.Pointer(a)), 0, 1)
	if r <= 32 {
		return err
	}
	return nil
}
func openBrowser(url string) error { return shell("open", url, "") }

type shellExecuteInfo struct {
	Size       uint32
	Mask       uint32
	Window     uintptr
	Verb       *uint16
	File       *uint16
	Parameters *uint16
	Directory  *uint16
	Show       int32
	Instance   uintptr
	IDList     uintptr
	Class      *uint16
	ClassKey   uintptr
	HotKey     uint32
	Icon       uintptr
	Process    syscall.Handle
}

func enableWSL(root string, log func(string)) error {
	// Only this credential-free helper is elevated. Distro import and all bot
	// processes stay in the original Windows user's profile.
	folder, err := os.MkdirTemp(root, "windows-setup-")
	if err != nil {
		return err
	}
	defer os.RemoveAll(folder)
	scriptPath := filepath.Join(folder, "enable_wsl.ps1")
	reportPath := filepath.Join(folder, "report.jsonl")
	if err := os.WriteFile(scriptPath, windowsSetupScript, 0600); err != nil {
		return err
	}
	if err := os.WriteFile(reportPath, nil, 0600); err != nil {
		return err
	}
	verb, _ := syscall.UTF16PtrFromString("runas")
	file, _ := syscall.UTF16PtrFromString(filepath.Join(systemDirectory(), "WindowsPowerShell", "v1.0", "powershell.exe"))
	args, _ := syscall.UTF16PtrFromString("-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File " + syscall.EscapeArg(scriptPath) + " -ReportPath " + syscall.EscapeArg(reportPath))
	info := shellExecuteInfo{Mask: 0x40, Verb: verb, File: file, Parameters: args, Show: 0}
	info.Size = uint32(unsafe.Sizeof(info))
	result, _, err := shell32.NewProc("ShellExecuteExW").Call(uintptr(unsafe.Pointer(&info)))
	if result == 0 {
		if err == syscall.Errno(1223) {
			return errors.New("Windows-Aktivierung wurde abgebrochen. Erneut starten und die Windows-Abfrage bestätigen")
		}
		return fmt.Errorf("Windows konnte den WSL-Assistenten nicht mit Administratorrechten öffnen: %v", err)
	}
	if info.Process == 0 {
		return errors.New("Windows hat keinen WSL-Installationsprozess bestätigt")
	}
	defer syscall.CloseHandle(info.Process)
	deadline := time.Now().Add(35 * time.Minute)
	printed := 0
	var events []setupEvent
	readReport := func() error {
		parsed, err := readSetupReport(reportPath)
		if err != nil {
			return err
		}
		events = parsed
		for printed < len(events) {
			log(events[printed].Message)
			printed++
		}
		return nil
	}
	for time.Now().Before(deadline) {
		status, err := syscall.WaitForSingleObject(info.Process, 1000)
		if err != nil {
			return errors.New("Windows-WSL-Aktivierung konnte nicht überwacht werden")
		}
		if err := readReport(); err != nil {
			return err
		}
		if status == syscall.WAIT_OBJECT_0 {
			var exit uint32
			if syscall.GetExitCodeProcess(info.Process, &exit) != nil {
				return errors.New("Windows-Installationsstatus konnte nicht gelesen werden")
			}
			return setupResult(exit, events)
		}
	}
	return errors.New("Windows-WSL-Einrichtung nach 35 Minuten noch nicht abgeschlossen. Protokoll speichern und den laufenden Windows-Installer prüfen; keinen zweiten Installer starten")
}

func ownedWSLDistribution(location string) bool {
	// Read only HKCU metadata. A matching name alone never authorizes touching a
	// pre-existing distro; its registered BasePath must match our private folder.
	ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancel()
	command := `$OutputEncoding = [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); Get-ChildItem -LiteralPath 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss' -ErrorAction Stop | ForEach-Object { Get-ItemProperty -LiteralPath $_.PSPath } | Select-Object DistributionName,BasePath | ConvertTo-Json -Compress`
	process := exec.CommandContext(ctx, filepath.Join(systemDirectory(), "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command)
	hideWindow(process)
	raw, err := process.Output()
	if err != nil {
		return false
	}
	var rows []struct {
		Name string `json:"DistributionName"`
		Path string `json:"BasePath"`
	}
	rawString := strings.TrimSpace(decodeWSL(raw))
	if strings.HasPrefix(rawString, "{") {
		rawString = "[" + rawString + "]"
	}
	if json.Unmarshal([]byte(rawString), &rows) != nil {
		return false
	}
	clean := func(path string) string {
		return strings.TrimRight(strings.ToLower(filepath.Clean(strings.TrimPrefix(path, `\\?\`))), `\/`)
	}
	for _, row := range rows {
		if row.Name == distro && clean(row.Path) == clean(location) {
			return true
		}
	}
	return false
}
func showError(message string) {
	m, _ := syscall.UTF16PtrFromString(message)
	t, _ := syscall.UTF16PtrFromString("CloudTIX PC Host")
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x40)
}
func instanceLock(path string) (func(), error) {
	p, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return nil, err
	}
	h, err := syscall.CreateFile(p, syscall.GENERIC_READ|syscall.GENERIC_WRITE, 0, nil, syscall.OPEN_ALWAYS, syscall.FILE_ATTRIBUTE_NORMAL, 0)
	if err != nil {
		return nil, err
	}
	return func() { syscall.CloseHandle(h) }, nil
}
