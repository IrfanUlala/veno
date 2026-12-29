"""Indeks pencarian lokal (SQLite FTS5) untuk dokumen pilihan pengguna dan obrolan Veno. Tidak ada yang dikirim ke jaringan.

Masukan (stdin): {"db", "aksi": "cari" | "buka" | "segarkan", "sumber": "dokumen" | "obrolan", "folder": [...], "obrolan": folder, "kata", "kecuali", "letak", "bagian"}
Keluaran: {"hasil": [...], "berkas": int, "sisa": int, "gagal": [...]}
"""
import json
import os
import re
import sqlite3
import subprocess
import sys
import time

KINDS = {".txt", ".md", ".markdown", ".rst", ".org", ".pdf"}
SKIP = {"node_modules", "target", "dist", "build", "__pycache__", "venv"}
SECRET = re.compile(r"(^\.env|\.(pem|key|p12|kdbx)$|^id_(rsa|ed25519|ecdsa)|credentials|secret|sandi|password)", re.I)
LARGEST, SECONDS, PIECE = 20_000_000, 40, 1200
end = time.monotonic() + SECONDS


def connect(path):
    os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
    os.close(os.open(path, os.O_CREAT | os.O_RDWR, 0o600))
    db = sqlite3.connect(path, timeout=10)
    db.execute("pragma secure_delete = on")  # yang dihapus pengguna tidak tertinggal di berkasnya
    db.execute("create table if not exists berkas (letak text primary key, sumber text, waktu real, ukuran int)")
    db.execute("create virtual table if not exists potongan using fts5(isi, judul, letak unindexed, sumber unindexed, bagian unindexed, tanggal unindexed, tokenize = 'unicode61 remove_diacritics 2')")
    return db


def pieces(text):
    """Potongan sekitar 1200 huruf yang diakhiri di batas paragraf bila bisa."""
    out, now = [], ""
    for para in re.split(r"\n\s*\n", text):
        para = para.strip()
        while len(para) > PIECE * 2:
            cut = para.rfind(" ", 0, PIECE) if " " in para[:PIECE] else PIECE
            out.append((now + "\n\n" + para[:cut]).strip())
            now, para = "", para[cut:].strip()
        if now and len(now) + len(para) > PIECE:
            out.append(now)
            now = ""
        now = f"{now}\n\n{para}".strip()
    return [p for p in [*out, now] if p]


def documents(folders):
    for root in folders:
        for here, dirs, names in os.walk(root):
            dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in SKIP and not os.path.islink(os.path.join(here, d)))
            for n in sorted(names):
                path = os.path.join(here, n)
                if n.startswith(".") or os.path.splitext(n)[1].lower() not in KINDS or SECRET.search(n) or os.path.islink(path):
                    continue
                yield path


def read_document(path):
    if path.lower().endswith(".pdf"):
        r = subprocess.run(["pdftotext", "-q", "-enc", "UTF-8", "--", path, "-"], capture_output=True, timeout=25, check=True)
        pages = r.stdout.decode("utf-8", "replace").split("\f")
        return [(p, f"halaman {i + 1}") for i, page in enumerate(pages) for p in pieces(page)]
    with open(path, "rb") as f:
        raw = f.read()
    if b"\0" in raw[:8000]:
        return []
    return [(p, "") for p in pieces(raw.decode("utf-8", "replace"))]


def read_chat(path):
    with open(path, encoding="utf-8") as f:
        c = json.load(f)
    day = time.strftime("%Y-%m-%d", time.localtime(c.get("at", 0) / 1000))
    where = f" · {os.path.basename(c['folder'])}" if c.get("folder") else ""
    who = {"user": "Pengguna", "assistant": "Veno"}
    said = "\n\n".join(f"{who[m['role']]}: {m['text']}" for m in c.get("messages", []) if m.get("role") in who and m.get("text") and not m.get("auto"))
    return f"{c.get('title', '')}{where}", day, [(p, "") for p in pieces(said)]


def refresh(db, ask):
    source = ask["sumber"]
    found = list(documents(ask.get("folder", []))) if source == "dokumen" else sorted(os.path.join(ask["obrolan"], n) for n in (os.listdir(ask["obrolan"]) if os.path.isdir(ask["obrolan"]) else []) if n.endswith(".json"))
    known = {p: (t, s) for p, t, s in db.execute("select letak, waktu, ukuran from berkas where sumber = ?", (source,))}
    bad, left, here = [], 0, set(found)
    for gone in known.keys() - here:
        db.execute("delete from potongan where letak = ?", (gone,))
        db.execute("delete from berkas where letak = ?", (gone,))
    for path in found:
        try:
            s = os.stat(path)
            if known.get(path) == (s.st_mtime, s.st_size):
                continue
            if time.monotonic() > end:
                left += 1
                continue
            if s.st_size > LARGEST:
                raise ValueError("terlalu besar")
            title, day, parts = read_chat(path) if source == "obrolan" else (os.path.basename(path), time.strftime("%Y-%m-%d", time.localtime(s.st_mtime)), read_document(path))
            db.execute("delete from potongan where letak = ?", (path,))
            db.executemany("insert into potongan values (?, ?, ?, ?, ?, ?)", [(text, f"{title} {extra}".strip(), path, source, i, day) for i, (text, extra) in enumerate(parts)])
            db.execute("insert or replace into berkas values (?, ?, ?, ?)", (path, source, s.st_mtime, s.st_size))
        except (OSError, ValueError, KeyError, TypeError, AttributeError, subprocess.SubprocessError) as e:
            bad.append(f"{os.path.basename(path)}: {e if isinstance(e, ValueError) and str(e) == 'terlalu besar' else 'tidak terbaca'}")
    db.commit()
    return {"berkas": len(found), "sisa": left, "gagal": bad[:10]}


def search(db, ask):
    words = [w for w in re.findall(r"\w+", ask["kata"].lower()) if len(w) > 1][:12]
    if not words:
        return []
    query = " or ".join(f'"{w}"*' if len(w) > 3 else f'"{w}"' for w in words).replace(" or ", " OR ")
    rows = db.execute("select isi, judul, letak, bagian, tanggal from potongan where potongan match ? and sumber = ? order by bm25(potongan, 1.0, 3.0) limit 60", (query, ask["sumber"])).fetchall()
    # Yang memuat lebih banyak kata berbeda didahulukan; paling banyak dua potongan per berkas.
    rows.sort(key=lambda r: -sum(w in f"{r[0]} {r[1]}".lower() for w in words))
    out, per = [], {}
    for text, title, path, part, day in rows:
        if ask.get("kecuali") and ask["kecuali"] in path or per.get(path, 0) >= 2:
            continue
        per[path] = per.get(path, 0) + 1
        out.append({"isi": text[:PIECE * 2], "judul": title, "letak": path, "bagian": part, "tanggal": day})
        if len(out) == 6:
            break
    return out


def main():
    ask = json.load(sys.stdin)
    db = connect(ask["db"])
    info = refresh(db, ask)
    hits = []
    if ask["aksi"] == "cari":
        hits = search(db, ask)
    elif ask["aksi"] == "buka":
        n = int(ask.get("bagian", 0))
        rows = db.execute("select isi, judul, letak, bagian, tanggal from potongan where letak = ? and sumber = ? and bagian between ? and ? order by bagian", (ask["letak"], ask["sumber"], n - 1, n + 4)).fetchall()
        hits = [dict(zip(("isi", "judul", "letak", "bagian", "tanggal"), r)) for r in rows]
    return {"hasil": hits, **info}


json.dump(main(), sys.stdout)
