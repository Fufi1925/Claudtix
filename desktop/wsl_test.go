package main

import (
	"errors"
	"strings"
	"testing"
)

func TestNoDistributionsDoesNotPreventWSLImport(t *testing.T) {
	a := testApp(t)
	imports := 0
	a.ownsDistro = func(string) bool { return false }
	a.imagePath = func() (string, error) { return "verified-fixture.tar.gz", nil }
	a.activateWSL = func() error { t.Fatal("working WSL package was mistaken for disabled WSL"); return nil }
	a.queryWSL = func(args ...string) (string, error) {
		if args[0] == "--list" {
			return "No distributions installed", errors.New("exit 1")
		}
		if args[0] == "--version" {
			return "WSL version fixture", nil
		}
		return "CloudTIX Desktop v1", nil
	}
	a.executeWSL = func(args ...string) error {
		if args[0] == "--import" {
			imports++
		}
		return nil
	}
	if err := a.ensureDistribution(); err != nil {
		t.Fatal(err)
	}
	if imports != 1 {
		t.Fatal("empty WSL never imported", imports)
	}
}

func TestBrokenOwnDistroCanResumeButUnrelatedDistroIsUntouched(t *testing.T) {
	a := testApp(t)
	repairs := 0
	a.queryWSL = func(...string) (string, error) { return "__CLOUDTIX_NO_MARKER__", nil }
	a.executeWSL = func(...string) error { repairs++; return nil }
	a.ownsDistro = func(string) bool { return false }
	if a.checkDistro() == nil || repairs != 0 {
		t.Fatal("unrelated distro was modified")
	}
	a.ownsDistro = func(string) bool { return true }
	if err := a.checkDistro(); err != nil || repairs != 1 {
		t.Fatal("own interrupted install not resumed", err)
	}
}

func TestStartRequiresActualLinuxInstallationProof(t *testing.T) {
	for _, complete := range []bool{false, true} {
		t.Run(map[bool]string{false: "incomplete", true: "complete"}[complete], func(t *testing.T) {
			a := testApp(t)
			a.installed = true
			installed := false
			a.queryWSL = func(args ...string) (string, error) {
				all := strings.Join(args, " ")
				if args[0] == "--list" {
					return distro, nil
				}
				if strings.Contains(all, "check_install.py") {
					if installed && complete {
						return "verified", nil
					}
					return "LOCAL_ACCESS: fixture unreadable marker", errors.New("missing package")
				}
				if strings.Contains(all, "wslpath") {
					return "/mnt/c/fixture", nil
				}
				return "CloudTIX Desktop v1", nil
			}
			a.executeWSL = func(args ...string) error {
				if strings.Contains(strings.Join(args, " "), "/bin/bash") {
					installed = true
				}
				return nil
			}
			err := a.install()
			if !installed {
				t.Fatal("unverified Windows stamp skipped actual Linux setup")
			}
			if complete && (err != nil || !a.installed) {
				t.Fatal("complete installation rejected", err)
			}
			if !complete && (err == nil || a.installed) {
				t.Fatal("incomplete install allowed to start")
			}
			if !complete && !strings.Contains(strings.Join(a.logs, "\n"), "LOCAL_ACCESS") {
				t.Fatal("final Linux failure detail was discarded")
			}
		})
	}
}

func TestWSLActivationRestartIsNotAnInfiniteGenericError(t *testing.T) {
	a := testApp(t)
	activations := 0
	a.queryWSL = func(...string) (string, error) { return "Windows component inactive", errors.New("not ready") }
	a.ownsDistro = func(string) bool { return false }
	a.activateWSL = func() error { activations++; return errWindowsRestart }
	a.imagePath = func() (string, error) { t.Fatal("download started despite required Windows restart"); return "", nil }
	if err := a.ensureDistribution(); !errors.Is(err, errWindowsRestart) {
		t.Fatal(err)
	}
	if activations != 1 {
		t.Fatal("activation loop", activations)
	}
}

func TestExistingOwnDistroAlsoGetsWindowsFeatureActivation(t *testing.T) {
	a := testApp(t)
	activations := 0
	a.queryWSL = func(args ...string) (string, error) {
		if args[0] == "--list" {
			return distro, nil
		}
		return "Windows component is inactive", errors.New("not ready")
	}
	a.activateWSL = func() error { activations++; return errWindowsRestart }
	if err := a.ensureDistribution(); !errors.Is(err, errWindowsRestart) {
		t.Fatal("existing distro skipped required Windows activation", err)
	}
	if activations != 1 {
		t.Fatal("activation loop")
	}
}
