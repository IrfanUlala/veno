"""Membaca percakapan Claude Code di komputer ini, tanpa pernah mengubahnya.

Masukan (stdin): {"rumah": folder projects milik Claude Code, "aksi": "daftar" | "ambil", "id": [...]}
Keluaran "daftar": {"sesi": [{"id", "judul", "folder", "waktu"}]}, terbaru dulu.
Keluaran "ambil": satu baris JSON per sesi: {"id", "judul", "folder", "waktu", "pesan": [{"role", "text"}]}
Yang diambil hanya tulisan pengguna dan jawaban Claude. Keluaran alat, isi berkas, dan pikiran model tidak ikut.
"""
import glob
import json
import os
import re
import sys

LONGEST = 20_000
TAIL = 200_000
SELF = re.compile(r"/veno/claude/?$|^/tmp/|/veno-bengkel/")  # percakapan yang dibuat Veno sendiri dan folder percobaan
NOISE = re.compile(r"^\s*(<task-notification|<command-name|<command-message|<local-command|\[Request interrupted|Caveat: The messages below)")
ROBOT = re.compile(r"^\s*Below is a conversation log from a Claude Code")  # ditulis pengaya, bukan pengguna
REMIND = re.compile(r"<system-reminder>.*?</system-reminder>", re.S)
KEYS = [
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----.*?(-----END [A-Z ]*PRIVATE KEY-----|\Z)", re.S),
    re.compile(r"\b(?:sk-|sk_live_|sk_test_|rk_live_|gh[pousr]_|github_pat_|glpat-|xox[a-z]-|AIza|AKIA|npm_)[\w-]{8,}"),
    re.compile(r"\beyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]*"),
    re.compile(r"(?<=://)[^\s/:@]+:[^\s/@]+(?=@)"),
]
NAMED = re.compile(r"(?i)(\b[\w-]*(?:password|passwd|kata sandi|sandi|secret|token|api[ _-]?key|kunci api)[\"'`*]*\s*(?::|=|adalah\b)\s*[\"'`]?)([^\s\"'`,;]{4,})")


def clean(text):
    for k in KEYS:
        text = k.sub("[rahasia dihapus]", text)
    return NAMED.sub(r"\1[rahasia dihapus]", text)


def said(record):
    """Teks yang ditulis pengguna atau Claude, atau '' bila bukan bagian percakapan."""
    if record.get("isSidechain") or record.get("isMeta") or record.get("isCompactSummary"):
        return ""
    if (record.get("origin") or {}).get("kind", "human") != "human":
        return ""
    content = (record.get("message") or {}).get("content")
    if isinstance(content, list):
        content = "\n\n".join(b.get("text") or "" for b in content if isinstance(b, dict) and b.get("type") == "text")
    if not isinstance(content, str) or NOISE.match(content):
        return ""
    return REMIND.sub("", content).strip()


def records(lines):
    for line in lines:
        try:
            r = json.loads(line)
        except ValueError:
            continue  # baris terakhir bisa terpotong bila sesinya masih berjalan
        if isinstance(r, dict):
            yield r


def title_in(path):
    """Judul terakhir ada di ekor berkas; berkasnya bisa ratusan MB, jadi tidak dibaca seluruhnya."""
    with open(path, "rb") as f:
        f.seek(max(0, os.path.getsize(path) - TAIL))
        lines = [x for x in f.read().split(b"\n") if b'"ai-title"' in x or b'"custom-title"' in x]
    found = {r.get("type"): r.get("customTitle") or r.get("aiTitle") for r in records(lines)}
    return found.get("custom-title") or found.get("ai-title") or ""


def head(path):
    folder, first = "", ""
    with open(path, encoding="utf-8", errors="replace") as f:
        for r in records(f):
            folder = folder or r.get("cwd") or ""
            if r.get("type") == "user":
                first = said(r)
            if folder and first:
                break
    return folder, first


def label(title, first):
    return clean(re.sub(r"\s+", " ", title or first)).strip()[:60]


def sessions(home):
    out = []
    for path in glob.glob(os.path.join(glob.escape(home), "*", "*.jsonl")):
        if os.path.islink(path):
            continue
        try:
            folder, first = head(path)
            if not first or SELF.search(folder) or ROBOT.match(first):
                continue
            out.append({"id": os.path.basename(path)[:-6], "judul": label(title_in(path), first), "folder": folder, "waktu": int(os.path.getmtime(path) * 1000), "letak": path})
        except OSError:
            continue
    return sorted(out, key=lambda s: -s["waktu"])


def take(session):
    messages, seen, files = [], set(), []

    def close():
        if files and messages and messages[-1]["role"] == "assistant":
            messages[-1]["text"] += "\n\n(Berkas yang diubah: " + ", ".join(dict.fromkeys(files)) + ")"
        files.clear()

    with open(session["letak"], encoding="utf-8", errors="replace") as f:
        for r in records(f):
            role = r.get("type")
            if role not in ("user", "assistant") or r.get("uuid") in seen:
                continue
            seen.add(r.get("uuid"))
            text = clean(said(r))
            if len(text) > LONGEST:
                text = text[:LONGEST] + "\n… (dipotong)"
            if role == "user" and text:
                close()
            if text:
                if messages and messages[-1]["role"] == role:
                    messages[-1]["text"] += "\n\n" + text
                else:
                    messages.append({"role": role, "text": text})
            if role == "assistant" and not r.get("isSidechain"):
                for b in (r.get("message") or {}).get("content") or []:
                    if isinstance(b, dict) and b.get("type") == "tool_use" and b.get("name") in ("Edit", "Write", "MultiEdit", "NotebookEdit"):
                        at = str((b.get("input") or {}).get("file_path") or (b.get("input") or {}).get("notebook_path") or "")
                        if at:
                            files.append(os.path.relpath(at, session["folder"]) if session["folder"] and at.startswith(session["folder"] + "/") else at)
    close()
    return {k: session[k] for k in ("id", "judul", "folder", "waktu")} | {"pesan": messages}


def main():
    ask = json.load(sys.stdin)
    found = sessions(ask["rumah"])
    if ask["aksi"] == "daftar":
        print(json.dumps({"sesi": [{k: s[k] for k in ("id", "judul", "folder", "waktu")} for s in found]}))
        return
    want = set(ask["id"])
    for s in found:
        if s["id"] in want:
            print(json.dumps(take(s)), flush=True)


main()
