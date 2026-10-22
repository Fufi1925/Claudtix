//go:build windows

package main

import (
	"bytes"
	"os"
	"strings"
	"testing"
)

func TestWindowsDPAPIAndExclusiveLock(t *testing.T) {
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
	body := `{"values":{"TOKEN":"new-private-token-for-windows"},"mode":"local","dashboard":false}`
	response := request(a, "/api/config", "POST", body, a.token, a.origin, "127.0.0.1:31991")
	if response.Code != 200 {
		t.Fatal(response.Body.String())
	}
	raw, err := os.ReadFile(a.root + "/secrets.dpapi")
	if err != nil {
		t.Fatal(err)
	}
	if bytes.Contains(raw, []byte("new-private-token")) {
		t.Fatal("plaintext persisted")
	}
	response = request(a, "/api/config", "POST", `{"values":{"TOKEN":""},"mode":"local","dashboard":false}`, a.token, a.origin, "127.0.0.1:31991")
	if response.Code != 200 || !strings.HasPrefix(a.config.Values["TOKEN"], "new-private-token") {
		t.Fatal("blank field erased saved secret")
	}
	if len(a.config.Values["DASHBOARD_API_KEY"]) < 32 {
		t.Fatal("local session key not generated")
	}
	state := request(a, "/api/state", "GET", "", a.token, a.origin, "127.0.0.1:31991")
	if strings.Contains(state.Body.String(), "new-private-token") {
		t.Fatal("saved secret in API response")
	}
}
