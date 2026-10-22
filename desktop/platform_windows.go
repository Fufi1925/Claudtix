//go:build windows

package main

import (
	"errors"
	"os/exec"
	"path/filepath"
	"runtime"
	"syscall"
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
func enableWSL() error             { return shell("runas", wslPath(), "--install --no-distribution") }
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
