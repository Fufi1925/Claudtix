//go:build !windows

package main

import (
	"errors"
	"os/exec"
)

// The distributable is Windows only. Tests inject protect/unprotect data via
// the real platform-independent validation functions; no plaintext fallback.
func protect([]byte) ([]byte, error)       { return nil, errors.New("Windows DPAPI erforderlich") }
func unprotect([]byte) ([]byte, error)     { return nil, errors.New("Windows DPAPI erforderlich") }
func hideWindow(*exec.Cmd)                 {}
func wslPath() string                      { return "wsl.exe" }
func openBrowser(string) error             { return errors.New("Windows erforderlich") }
func enableWSL(string, func(string)) error { return errors.New("Windows 10/11 erforderlich") }
func ownedWSLDistribution(string) bool     { return false }
func showError(string)                     {}
func instanceLock(string) (func(), error)  { return nil, errors.New("Windows erforderlich") }
