"""Server MCP Veno lewat stdin/stdout. Menyalakan Veno di latar bila belum berjalan.

    claude mcp add veno -- python3 ~/.local/share/veno-app/apps/gnome/agent/kendali.py
"""
import os
import socket
import subprocess
import sys
import threading
import time

PATH = os.path.join(os.environ.get("XDG_RUNTIME_DIR") or f"/run/user/{os.getuid()}", "veno-kendali", "soket")


def connect():
    s = socket.socket(socket.AF_UNIX)
    try:
        s.connect(PATH)
        return s
    except OSError:
        s.close()
        return None


s = connect()
if not s:
    veno = os.path.expanduser("~/.local/bin/veno")
    if os.path.exists(veno):
        subprocess.Popen([veno, "--latar"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
        for _ in range(60):
            time.sleep(0.25)
            s = connect()
            if s:
                break
if not s:
    sys.exit('Veno tidak bisa dihubungi. Nyalakan "Kendali dari luar" di halaman Sambungan.')


def back():
    while data := s.recv(65536):
        os.write(1, data)
    os._exit(0)


threading.Thread(target=back, daemon=True).start()
while data := os.read(0, 65536):
    s.sendall(data)
