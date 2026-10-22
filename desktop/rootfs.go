package main

import (
	"archive/tar"
	"compress/gzip"
	"errors"
	"io"
	"os"
	"strings"
)

// Repack the already verified Ubuntu image without its interactive first-user
// wizard. Importing this dedicated image must not wait for terminal input.
// Tar links, permissions and ownership stay in the Linux archive, never on NTFS.
func prepareRootfs(source, destination string) (result error) {
	in, err := os.Open(source)
	if err != nil {
		return err
	}
	defer in.Close()
	zipped, err := gzip.NewReader(in)
	if err != nil {
		return err
	}
	defer zipped.Close()
	out, err := os.Create(destination)
	if err != nil {
		return err
	}
	defer func() {
		if result != nil {
			out.Close()
			os.Remove(destination)
		}
	}()
	compressed, err := gzip.NewWriterLevel(out, gzip.BestSpeed)
	if err != nil {
		return err
	}
	writer := tar.NewWriter(compressed)
	reader := tar.NewReader(zipped)
	for {
		header, err := reader.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			return err
		}
		if strings.TrimPrefix(header.Name, "./") == "etc/wsl-distribution.conf" {
			continue
		}
		if err = writer.WriteHeader(header); err != nil {
			return err
		}
		if _, err = io.Copy(writer, reader); err != nil {
			return err
		}
	}
	// Read through gzip's checksum trailer, including any trailing tar padding.
	if _, err = io.Copy(io.Discard, zipped); err != nil {
		return errors.New("Ubuntu-Archiv ist unvollständig")
	}
	if err = writer.Close(); err != nil {
		return err
	}
	if err = compressed.Close(); err != nil {
		return err
	}
	return out.Close()
}
