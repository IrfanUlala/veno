"""Membaca berkas SQLite tanpa bisa mengubahnya. Masukan (stdin): {"letak", "sql"}. Tanpa sql: skemanya saja."""
import json
import sqlite3
import sys
import time
from urllib.parse import quote

ROWS, CELL, SECONDS = 200, 500, 10
OK = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_RECURSIVE}


def guard(action, one, two, _db, _trigger):
    if action in OK or action == sqlite3.SQLITE_FUNCTION and two != "load_extension":
        return sqlite3.SQLITE_OK
    return sqlite3.SQLITE_DENY  # ATTACH, PRAGMA, dan semua yang mengubah


def cell(v):
    return f"(biner {len(v)} bita)" if isinstance(v, bytes) else "" if v is None else str(v)[:CELL]


def main():
    ask, end = json.load(sys.stdin), time.monotonic() + SECONDS
    db = sqlite3.connect(f"file:{quote(ask['letak'])}?mode=ro", uri=True, timeout=3)
    db.set_progress_handler(lambda: time.monotonic() > end, 10000)
    db.set_authorizer(guard)
    sql = ask.get("sql", "").strip()
    if not sql:
        rows = db.execute("select sql from sqlite_master where sql is not null order by type desc, name").fetchall()
        return {"teks": "\n".join(r[0] for r in rows) or "(kosong)"}
    cur = db.execute(sql)
    rows = cur.fetchmany(ROWS + 1)
    head = " | ".join(d[0] for d in cur.description or [])
    more = f"\n(hanya {ROWS} baris pertama)" if len(rows) > ROWS else ""
    return {"teks": "\n".join([head, *(" | ".join(map(cell, r)) for r in rows[:ROWS])]) + more}


try:
    print(json.dumps(main()))
except sqlite3.Error as e:
    why = "Hanya perintah SELECT yang diizinkan." if "not authorized" in str(e) or "prohibited" in str(e) else "Kuerinya terlalu lama." if "interrupted" in str(e) else str(e)
    print(json.dumps({"salah": why}))
