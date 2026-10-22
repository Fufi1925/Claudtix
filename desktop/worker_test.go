package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"testing"
	"time"
)

func TestWorkerIOHelper(t *testing.T) {
	if os.Getenv("CLOUDTIX_TEST_WORKER_IO") != "1" {
		t.Skip("child process fixture")
	}
	// Fill stdout before consuming a block larger than the stdin pipe. The old
	// write-first/read-later sequence deadlocks on this realistic startup pattern.
	fmt.Println(strings.Repeat("startup-output ", 20000))
	reader := bufio.NewReader(os.Stdin)
	line, err := reader.ReadBytes('\n')
	if err != nil {
		os.Exit(2)
	}
	var packet Config
	if json.Unmarshal(line, &packet) != nil || len(packet.Values) < 100 {
		os.Exit(3)
	}
	fmt.Println(`{"cloudtix_event":true,"bot_ready":true,"bot_responsive":true,"guild_count":4}`)
	for {
		line, err = reader.ReadBytes('\n')
		if err != nil {
			os.Exit(0)
		}
		if strings.Contains(string(line), "stop") {
			os.Exit(0)
		}
	}
}

func TestLargeCompleteENVAndStartupOutputCannotDeadlock(t *testing.T) {
	a := testApp(t)
	values := map[string]string{}
	for i := 0; i < 100; i++ {
		values[fmt.Sprintf("FIXTURE_%d", i)] = strings.Repeat("safe-test-value", 150)
	}
	packet, _ := json.Marshal(Config{Values: values, Mode: "local"})
	command := exec.Command(os.Args[0], "-test.run=^TestWorkerIOHelper$")
	command.Env = append(os.Environ(), "CLOUDTIX_TEST_WORKER_IO=1")
	if err := a.runHostProcess(command, packet); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(a.stop)
	end := time.Now().Add(5 * time.Second)
	for time.Now().Before(end) {
		a.mu.Lock()
		ready := a.ready && a.responsive && a.guilds == 4
		a.mu.Unlock()
		if ready {
			a.stop()
			return
		}
		time.Sleep(10 * time.Millisecond)
	}
	t.Fatal("large ENV/startup stream failed to report confirmed readiness")
}
