"""Menyambungkan stdin/stdout (transport MCP) ke soket Veno."""
import os
import socket
import sys
import threading

s = socket.socket(socket.AF_UNIX)
s.connect(sys.argv[1])


def back():
    while data := s.recv(65536):
        os.write(1, data)
    os._exit(0)


threading.Thread(target=back, daemon=True).start()
while data := os.read(0, 65536):
    s.sendall(data)
