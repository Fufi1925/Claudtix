package main

import "net"

func listenForTest(address string) (net.Listener, error) { return net.Listen("tcp4", address) }
