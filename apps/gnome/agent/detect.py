"""Mencari otak yang sudah dikonfigurasi di komputer ini.

  detect.py          -> daftar temuan (JSON). Nilai kunci tidak pernah ikut.
  detect.py take ID  -> kunci satu temuan ke stdout, hanya saat pengguna memilih mengimpornya.
"""
import glob
import json
import os
import re
import shutil
import socket
import sqlite3
import sys
import urllib.request

HOME = os.path.expanduser("~")
VARS = {
    "ANTHROPIC_API_KEY": "anthropic", "OPENAI_API_KEY": "gpt", "GEMINI_API_KEY": "gemini", "GOOGLE_API_KEY": "gemini",
}
NAMES = {"anthropic": "Anthropic", "gpt": "GPT", "gemini": "Gemini"}
FILES = [".bashrc", ".bash_profile", ".profile", ".zshrc", ".config/environment.d/*.conf", ".env", ".gemini/.env", ".codex/.env", ".hermes/.env"]
ROUTER = os.path.join(HOME, ".9router/db/data.sqlite")
LINE = re.compile(r"""^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s#]*))""")


def program(name):
    """Program di PATH, atau di folder pemasangan yang tidak dilihat aplikasi desktop."""
    found = shutil.which(name)
    if found:
        return found
    spots = [f"{HOME}/.local/bin/{name}", *sorted(glob.glob(f"{HOME}/.nvm/versions/node/*/bin/{name}"), reverse=True),
             f"{HOME}/.local/share/pnpm/bin/{name}", f"{HOME}/.npm-global/bin/{name}", f"/usr/local/bin/{name}"]
    return next((p for p in spots if os.access(p, os.X_OK)), None)


def listening(port):
    with socket.socket() as s:
        s.settimeout(.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def router():
    return sqlite3.connect(f"file:{ROUTER}?mode=ro", uri=True, timeout=2)


def router_key(c):
    cols = {r[1] for r in c.execute("pragma table_info(apiKeys)")}
    order = "coalesce(accessRestricted, 0)," if "accessRestricted" in cols else ""
    return c.execute(f"select key from apiKeys where isActive = 1 order by {order} createdAt limit 1").fetchone()


def router_secrets(c):
    """Kunci API langsung milik penyedia yang juga dikenal Veno."""
    for kind, brain in (("gemini", "gemini"), ("anthropic", "anthropic"), ("openai", "gpt")):
        for (data,) in c.execute("select data from providerConnections where provider = ? and authType = 'apikey' and isActive = 1 order by priority", (kind,)):
            try:
                key = json.loads(data).get("apiKey")
            except ValueError:
                continue
            if isinstance(key, str) and key.strip():
                yield brain, key.strip()
                break


def variables():
    """(id, otak, sumber, nilai) dari lingkungan dan berkas pengaturan shell."""
    for var, brain in VARS.items():
        if os.environ.get(var, "").strip():
            yield f"env:{var}", brain, f"variabel {var}", os.environ[var].strip()
    for pattern in FILES:
        for path in glob.glob(os.path.join(HOME, pattern)):
            try:
                lines = open(path, encoding="utf-8", errors="replace").read().splitlines()
            except OSError:
                continue
            for text in lines:
                m = LINE.match(text)
                value = next((g for g in m.groups()[1:] if g), "") if m else ""
                if m and m[1] in VARS and value and "$" not in value:
                    short = os.path.relpath(path, HOME)
                    yield f"file:{short}:{m[1]}", VARS[m[1]], f"{m[1]} di ~/{short}", value


def codex():
    try:
        return json.load(open(f"{HOME}/.codex/auth.json", encoding="utf-8"))
    except (OSError, ValueError):
        return None


def scan():
    found, programs = [], {n: program(n) for n in ("9router", "claude", "ollama")}

    def add(ident, brain, title, detail, **more):
        found.append({"id": ident, "brain": brain, "title": title, "detail": detail, "key": False, "usable": True, "running": None, "suggest": [], **more})

    if os.path.exists(ROUTER) or programs["9router"]:
        detail, key, suggest = "Terpasang, belum ada pengaturannya", False, []
        try:
            c = router()
            count = lambda t: c.execute(f"select count(*) from {t}").fetchone()[0]
            combos = [r[0] for r in c.execute("select name from combos order by name")]
            key = router_key(c) is not None
            detail = f"{count('providerConnections')} koneksi, {len(combos)} combo, {count('apiKeys')} kunci"
            suggest = combos
        except sqlite3.Error:
            pass
        add("9router", "9router", "9router", detail, key=key, suggest=suggest, running=listening(20128))
    if programs["claude"]:
        login = os.path.exists(f"{HOME}/.claude/.credentials.json")
        add("claude", "claude", "Claude", "Login Claude Code ditemukan" if login else "Claude Code terpasang, belum login", usable=login)
    if programs["ollama"] or listening(11434):
        models = []
        try:
            with urllib.request.urlopen("http://127.0.0.1:11434/api/tags", timeout=2) as r:
                models = [m["name"] for m in json.load(r).get("models", [])]
        except (OSError, ValueError, KeyError):
            pass
        add("ollama", "ollama", "Ollama", f"{len(models)} model lokal" if models else "Terpasang", running=listening(11434), suggest=models)
    seen = set()
    for ident, brain, where, value in variables():
        if (brain, value) not in seen:
            seen.add((brain, value))
            add(ident, brain, NAMES[brain], f"Kunci dari {where}", key=True)
    try:
        for brain, value in router_secrets(router()) if os.path.exists(ROUTER) else ():
            if (brain, value) not in seen:
                seen.add((brain, value))
                add(f"9router:{brain}", brain, NAMES[brain], "Kunci yang tersimpan di 9router", key=True)
    except sqlite3.Error:
        pass
    login = codex()
    if login and login.get("OPENAI_API_KEY"):
        add("codex", "gpt", "GPT", "Kunci dari Codex", key=True)
    elif login:
        add("codex", "gpt", "GPT", "Codex memakai login ChatGPT, bukan kunci API. Pakai lewat 9router.", usable=False)
    return {"found": found, "programs": programs}


def take(ident):
    if ident == "9router":
        row = router_key(router())
        return row and row[0]
    if ident.startswith("9router:"):
        return next((v for b, v in router_secrets(router()) if b == ident[8:]), None)
    if ident == "codex":
        return (codex() or {}).get("OPENAI_API_KEY")
    return next((v for i, _b, _w, v in variables() if i == ident), None)


if __name__ == "__main__":
    if sys.argv[1:2] == ["take"]:
        value = take(sys.argv[2])
        if not value:
            sys.exit("Kuncinya tidak ditemukan lagi")
        sys.stdout.write(value)
    else:
        json.dump(scan(), sys.stdout)
