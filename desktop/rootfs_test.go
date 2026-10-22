package main

import (
	"archive/tar"
	"compress/gzip"
	"io"
	"os"
	"testing"
)

func TestRootfsRemovesInteractiveWizardAndPreservesLinuxMetadata(t *testing.T) {
	dir := t.TempDir()
	source := dir + "/ubuntu.gz"
	destination := dir + "/prepared.gz"
	file, err := os.Create(source)
	if err != nil {
		t.Fatal(err)
	}
	zipped := gzip.NewWriter(file)
	archive := tar.NewWriter(zipped)
	for _, entry := range []struct {
		name, value string
		kind        byte
		link        string
	}{
		{"./etc/wsl-distribution.conf", "interactive-oobe", tar.TypeReg, ""},
		{"usr/bin/example", "#!/bin/sh\necho ok\n", tar.TypeReg, ""},
		{"bin", "", tar.TypeSymlink, "usr/bin"},
	} {
		header := &tar.Header{Name: entry.name, Mode: 0755, Uid: 1000, Gid: 1000, Typeflag: entry.kind, Linkname: entry.link, Size: int64(len(entry.value))}
		if err := archive.WriteHeader(header); err != nil {
			t.Fatal(err)
		}
		if _, err := io.WriteString(archive, entry.value); err != nil {
			t.Fatal(err)
		}
	}
	archive.Close()
	zipped.Close()
	file.Close()
	if err := prepareRootfs(source, destination); err != nil {
		t.Fatal(err)
	}
	file, err = os.Open(destination)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	unzip, err := gzip.NewReader(file)
	if err != nil {
		t.Fatal(err)
	}
	defer unzip.Close()
	reader := tar.NewReader(unzip)
	count := 0
	for {
		header, err := reader.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		count++
		if header.Name == "./etc/wsl-distribution.conf" {
			t.Fatal("interactive first-boot wizard retained")
		}
		if header.Uid != 1000 || header.Mode != 0755 {
			t.Fatal("Linux metadata lost")
		}
		if header.Typeflag == tar.TypeSymlink && header.Linkname != "usr/bin" {
			t.Fatal("Linux symlink changed")
		}
	}
	if count != 2 {
		t.Fatal("unexpected rootfs entries", count)
	}
}

func TestFullUbuntuImage(t *testing.T) {
	source := os.Getenv("CLOUDTIX_ROOTFS_TEST")
	if source == "" {
		t.Skip("optional full verified image integration test")
	}
	destination := t.TempDir() + "/ubuntu-cloudtix.gz"
	if err := prepareRootfs(source, destination); err != nil {
		t.Fatal(err)
	}
	file, err := os.Open(destination)
	if err != nil {
		t.Fatal(err)
	}
	defer file.Close()
	unzip, err := gzip.NewReader(file)
	if err != nil {
		t.Fatal(err)
	}
	defer unzip.Close()
	reader := tar.NewReader(unzip)
	count := 0
	for {
		header, err := reader.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		count++
		if header.Name == "./etc/wsl-distribution.conf" || header.Name == "etc/wsl-distribution.conf" {
			t.Fatal("interactive wizard retained")
		}
	}
	if count < 40000 {
		t.Fatal("unexpectedly incomplete image", count)
	}
	t.Logf("Prepared and read %d Linux entries successfully", count)
}
