//go:build windows

package main

import (
	"bytes"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"unsafe"
)

func TestWindowsActivationPowerShellScenarios(t *testing.T) {
	cmd := exec.Command(filepath.Join(systemDirectory(), "WindowsPowerShell", "v1.0", "powershell.exe"), "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", "windows/test_enable_wsl.ps1")
	output, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("PowerShell activation scenarios: %v\n%s", err, output)
	}
	t.Log(string(output))
}

func TestWindowsDPAPIAndExclusiveLock(t *testing.T) {
	if unsafe.Sizeof(shellExecuteInfo{}) != 112 || unsafe.Offsetof(shellExecuteInfo{}.Process) != 104 {
		t.Fatal("ShellExecuteExW structure does not match Windows x64")
	}
	plain := []byte("test-only-secret-with-unicode-äöü")
	encrypted, err := protect(plain)
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(encrypted, plain) {
		t.Fatal("DPAPI returned plaintext")
	}
	decoded, err := unprotect(encrypted)
	if err != nil || !bytes.Equal(decoded, plain) {
		t.Fatal("DPAPI roundtrip failed", err)
	}
	encrypted[len(encrypted)/2] ^= 0xff
	if _, err := unprotect(encrypted); err == nil {
		t.Fatal("tampered ciphertext accepted")
	}
	path := t.TempDir() + "/host.lock"
	release, err := instanceLock(path)
	if err != nil {
		t.Fatal(err)
	}
	if duplicate, err := instanceLock(path); err == nil {
		duplicate()
		t.Fatal("duplicate instance accepted")
	}
	release()
	second, err := instanceLock(path)
	if err != nil {
		t.Fatal(err)
	}
	second()
}

func TestWindowsConfigPersistsWithoutSecretDisclosure(t *testing.T) {
	a := testApp(t)
	c, _, err := a.prepareENV("TOKEN=new-private-token-for-windows\nOWNER_IDS=1303627964734246944")
	if err != nil {
		t.Fatal(err)
	}
	if err = a.saveConfig(c); err != nil {
		t.Fatal(err)
	}
	a.config = c
	raw, err := os.ReadFile(a.root + "/secrets.dpapi")
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte("new-private-token")) {
		t.Fatal("plaintext persisted")
	}
	resumed, _, err := a.prepareENV("")
	if err != nil || !strings.HasPrefix(resumed.Values["TOKEN"], "new-private-token") {
		t.Fatal("saved complete ENV could not resume")
	}
	if len(a.config.Values["DASHBOARD_API_KEY"]) < 32 {
		t.Fatal("local session key not generated")
	}
	state := request(a, "/api/state", "GET", "", a.token, a.origin, "127.0.0.1:31991")
	if strings.Contains(state.Body.String(), "new-private-token") {
		t.Fatal("saved secret in API response")
	}
}
