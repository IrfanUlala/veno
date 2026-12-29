"""Formulir di halaman web lewat layanan aksesibilitas (AT-SPI): semua isian, termasuk yang di luar layar.

Masukan (stdin): {"pid", "judul", "aksi": "baca" | "isi" | "fokus", "situs": str, "isian": [{"urut", "nama", "jenis", "nilai"}]}
Keluaran: {"ada", "situs", "kolom": [...], "tombol": [...], "sisa": bool, "hasil": [{"urut", "ok", "pesan", "ketik"}]}
ketik: isian ini sudah difokuskan dan tinggal diketik oleh desktop. Kolom kata sandi tidak pernah dibaca atau diisi.
"""
import json
import os
import re
import sys
import time
from urllib.parse import urlsplit

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from screen import Atspi, R, S, find, gi, text_of  # noqa: E402

GONE = gi.repository.GLib.Error
KINDS = {R.PASSWORD_TEXT: "kolom sandi", R.COMBO_BOX: "kotak pilihan", R.RADIO_BUTTON: "pilihan", R.CHECK_BOX: "centang", R.SWITCH: "centang", R.TOGGLE_BUTTON: None, R.DATE_EDITOR: "tanggal", R.SPIN_BUTTON: "kolom", R.ENTRY: "kolom"}
MAX_NODES, MAX_FIELDS, SECONDS = 12000, 150, 7
YEAR, MONTH, DAY = (re.compile(p, re.I) for p in (r"^(year|tahun|taun)", r"^(month|bulan|sasi)", r"^(day|hari|tanggal|dina)"))
YES = re.compile(r"^(ya|y|yes|true|1|centang|pilih|aktif|on)$", re.I)


def clean(s):
    return " ".join((s or "").replace("\ufffc", " ").split())


def site_of(doc):
    try:
        url = urlsplit(Atspi.Document.get_document_attribute_value(doc, "DocURL") or "")
        return url.netloc or url.path
    except GONE:
        return ""


def value_of(a, kind):
    states = a.get_state_set()
    if kind == "kolom sandi":
        return ""
    if kind in ("centang", "pilihan"):
        return "ya" if states.contains(S.CHECKED) else ""
    if kind == "tanggal":
        parts = [(p.get_attributes() or {}).get("valuetext", "") for p in date_parts(a)]
        order = date_order(date_parts(a))
        if not all(parts) or not order:
            return "/".join(parts) if all(parts) else ""
        y, m, d = (parts[order.index(k)] for k in "ymd")
        return f"{y.zfill(4)}-{m.zfill(2)}-{d.zfill(2)}"
    if kind == "kotak pilihan":
        return clean((a.get_attributes() or {}).get("valuetext", "")) or text_of(a)
    return text_of(a)


def date_parts(a):
    kids = (a.get_child_at_index(i) for i in range(a.get_child_count()))
    return [k for k in kids if k and k.get_role() == R.SPIN_BUTTON]


def date_order(parts):
    """Misalnya "mdy". Firefox tidak memberi nilai terbesarnya, jadi dikenali dari namanya. None: tidak dikenali."""
    if len(parts) != 3:
        return None
    order = "".join("y" if YEAR.search(n) else "m" if MONTH.search(n) else "d" if DAY.search(n) else "?" for n in (p.get_name() or "" for p in parts))
    return order if sorted(order) == ["d", "m", "y"] else None


def collect(win):
    """Semua isian di halaman yang sedang tampil, dengan urutan yang sama setiap kali dibaca."""
    end, seen, fields, buttons, site, more, before = time.monotonic() + SECONDS, 0, [], [], "", False, ""
    stack = [(win, False, "", False)]  # unsur, di dalam halaman web, nama kelompok, di dalam formulir atau dialog
    while stack:
        a, web, group, form = stack.pop()
        seen += 1
        if seen > MAX_NODES or len(fields) >= MAX_FIELDS or time.monotonic() > end:
            more = True
            break
        try:
            states, role = a.get_state_set(), a.get_role()
            shown = a is win or states.contains(S.SHOWING)
            if not shown and not web:
                continue  # termasuk halaman di tab yang tidak sedang dibuka
            if role == R.DOCUMENT_WEB and not web:
                web, site = True, site or site_of(a)
            name = clean(a.get_name())
            if web and role in (R.DIALOG, R.FORM, R.GROUPING, R.PANEL, R.ALERT) and name:
                group = name[:80]
            form = form or web and role in (R.DIALOG, R.FORM)
            kind = KINDS.get(role) if web else None
            attrs = (a.get_attributes() or {}) if kind or web and states.contains(S.EDITABLE) else {}
            if web and not kind and states.contains(S.EDITABLE) and states.contains(S.FOCUSABLE) and role != R.DOCUMENT_WEB:
                kind = "kolom"
            if kind == "kotak pilihan" and states.contains(S.EDITABLE):
                kind = "kolom"
            if kind:
                box = a.get_extents(Atspi.CoordType.WINDOW)
                # Kolom jebakan untuk robot ditaruh jauh di kiri atau dibuat tak kasatmata. Itu bukan untuk diisi.
                if box.x + box.width > 0 and box.width > 1 and box.height > 1 or kind in ("centang", "pilihan"):
                    label = name or clean(attrs.get("placeholder-text")) or clean(a.get_description()) or (f"(tanpa nama, setelah \"{before[:60]}\")" if before else "(tanpa nama)")
                    fields.append((a, {"urut": len(fields) + 1, "jenis": kind, "nama": label[:120], "nilai": value_of(a, kind)[:300], "wajib": states.contains(S.REQUIRED), "tampak": shown, "asli": attrs.get("tag") == "select",
                                       "mati": not states.contains(S.ENABLED) and not states.contains(S.SENSITIVE) or states.contains(S.READ_ONLY), "kelompok": group, "salah": states.contains(S.INVALID_ENTRY)}))
                continue
            if form and role == R.BUTTON and name:
                buttons.append(name[:60])
            if web and role in (R.LABEL, R.STATIC, R.PARAGRAPH, R.HEADING):
                before = name or text_of(a) or before
            stack.extend((c, web, group, form) for c in (a.get_child_at_index(k) for k in range(min(a.get_child_count(), 600) - 1, -1, -1)) if c)
        except GONE:
            continue
    return fields, buttons, site, more


def keys_for_date(a, value):
    """Angka yang diketik mengikuti urutan bagian di layar, yang berbeda menurut bahasa peramban."""
    m, order = re.fullmatch(r"(\d{4})-(\d\d)-(\d\d)", value.strip()), date_order(date_parts(a))
    if not m or not order:
        return None, None
    return date_parts(a)[0], "".join(m["ymd".index(p) + 1] for p in order)


def fill(a, info, value, focus):
    kind, bad = info["jenis"], lambda t: {"ok": False, "pesan": t}
    if kind == "kolom sandi":
        return bad("kolom kata sandi hanya diisi pengguna")
    if info["mati"]:
        return bad("isiannya terkunci")
    a.scroll_to(Atspi.ScrollType.ANYWHERE)
    if kind in ("centang", "pilihan"):
        want, now = bool(YES.match(value.strip())), a.get_state_set().contains(S.CHECKED)
        if want == now:
            return {"ok": True}
        if kind == "pilihan" and not want:
            return bad("pilihan ini hanya bisa dilepas dengan memilih yang lain")
        return {"ok": bool(a.do_action(0))}
    if kind == "tanggal":
        first, keys = keys_for_date(a, value)
        if not keys:
            return bad("tanggalnya harus YYYY-MM-DD, atau jenis isian ini belum didukung; coba lewat \"klik\" dan \"ketik\"")
        return {"ok": bool(first.grab_focus()), "ketik": keys}
    if kind == "kotak pilihan" and not info["asli"]:
        return bad("kotak pilihan buatan situsnya; buka dengan \"klik\", lalu pilih dari daftarnya")
    if kind == "kotak pilihan" or focus:
        return {"ok": bool(a.grab_focus()), "ketik": value}
    return {"ok": bool(Atspi.EditableText.set_text_contents(a, value))}


def main():
    ask = json.load(sys.stdin)
    Atspi.init()
    Atspi.set_timeout(1000, 1500)
    win = find(ask["pid"], ask["judul"])
    if not win:
        return {"ada": False, "situs": "", "kolom": [], "tombol": [], "sisa": False, "hasil": []}
    fields, buttons, site, more = collect(win)
    done = []
    if ask["aksi"] != "baca" and ask.get("situs", "") == site:
        for want in ask["isian"]:
            same = [f for f in fields if f[1]["nama"] == want["nama"] and f[1]["jenis"] == want["jenis"]]
            hit = next((f for f in same if f[1]["urut"] == want["urut"]), same[0] if len(same) == 1 else None)
            try:
                r = fill(*hit, want["nilai"], ask["aksi"] == "fokus") if hit else {"ok": False, "pesan": "isiannya sudah tidak ada atau berpindah"}
            except GONE:
                r = {"ok": False, "pesan": "halamannya tidak menerima isian ini"}
            done.append({"urut": want["urut"], "pesan": "", "ketik": "", **r})
    elif ask["aksi"] != "baca":
        done = [{"urut": w["urut"], "ok": False, "pesan": "halamannya sudah berganti", "ketik": ""} for w in ask["isian"]]
    return {"ada": True, "situs": site, "kolom": [f[1] for f in fields], "tombol": buttons[:20], "sisa": more, "hasil": done}


if __name__ == "__main__":
    json.dump(main(), sys.stdout)
