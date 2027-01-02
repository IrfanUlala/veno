"""Membaca isi jendela lewat layanan aksesibilitas (AT-SPI). Hanya membaca; mengklik dan mengetik dilakukan desktop.

Masukan (stdin): {"pid": int, "judul": str}. Keluaran: {"ada": bool, "isi": [...], "sisa": bool, "dok": bool, "web": int, "muat": bool}
dok: ada halaman web di jendela ini; web: banyaknya isi halaman yang terbaca; muat: halamannya masih dimuat; bawah: nama isian halaman web yang ada tetapi belum tergulir ke layar; kanal: ID kanal dari alamat YouTube Studio yang sedang terbuka. Alamat lain tidak dilaporkan.
"""
import json
import re
import sys
import time

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi  # noqa: E402

R, S = Atspi.Role, Atspi.StateType
ROLES = {
    R.BUTTON: "tombol", R.TOGGLE_BUTTON: "tombol", R.CHECK_BOX: "centang", R.RADIO_BUTTON: "pilihan", R.SWITCH: "sakelar", R.LINK: "tautan", R.ENTRY: "kolom", R.PASSWORD_TEXT: "kolom sandi",
    R.COMBO_BOX: "kotak pilihan", R.MENU: "menu", R.MENU_ITEM: "menu", R.CHECK_MENU_ITEM: "menu", R.RADIO_MENU_ITEM: "menu", R.PAGE_TAB: "tab", R.LIST_ITEM: "butir", R.SLIDER: "geser", R.SPIN_BUTTON: "angka",
    R.TREE_ITEM: "butir", R.TABLE_CELL: "sel", R.PUSH_BUTTON_MENU: "tombol",
}
WEAK = {R.LIST_ITEM, R.TREE_ITEM, R.TABLE_CELL}  # hanya bisa diklik bila memang punya aksi
FIELDS = {R.ENTRY, R.PASSWORD_TEXT, R.COMBO_BOX, R.CHECK_BOX, R.RADIO_BUTTON, R.DATE_EDITOR}
MAX_NODES, MAX_ITEMS, SECONDS = 4000, 260, 5
end = time.monotonic() + SECONDS


def text_of(a):
    """Teks milik unsur ini sendiri; isi kolom sandi tidak pernah dibaca."""
    if not a.is_text():
        return ""
    n = a.get_character_count()
    return " ".join(Atspi.Text.get_text(a, 0, min(n, 2000)).replace("\ufffc", " ").split()) if n else ""


def deep_name(a, depth=3):
    """Sebagian tombol dan menu menaruh namanya di label anaknya."""
    for i in range(min(a.get_child_count(), 6)):
        c = a.get_child_at_index(i)
        if not c:
            continue
        name = " ".join((c.get_name() or "").split()) or text_of(c) or (deep_name(c, depth - 1) if depth else "")
        if name:
            return name
    return ""


def channel_of(doc):
    """ID kanal di alamat YouTube Studio, atau kosong. Firefox dan Chrome memakai nama atribut yang berbeda."""
    for key in ("DocURL", "URI"):
        try:
            m = re.match(r"https://studio\.youtube\.com/channel/(UC[\w-]{22})(?![\w-])", Atspi.Document.get_document_attribute_value(doc, key) or "")
        except gi.repository.GLib.Error:
            continue
        if m:
            return m[1]
    return ""


def is_window(a):
    return a.get_role() in (R.FRAME, R.DIALOG, R.WINDOW, R.ALERT, R.FILE_CHOOSER)


def find(pid, title):
    desk, close = Atspi.get_desktop(0), []
    for i in range(desk.get_child_count()):
        app = desk.get_child_at_index(i)
        try:
            same = app and app.get_process_id() == pid
            frames = [f for f in (app.get_child_at_index(k) for k in range(app.get_child_count())) if f and is_window(f)] if app else []
        except gi.repository.GLib.Error:
            continue  # aplikasi yang tidak menjawab
        for f in frames:
            named = (f.get_name() or "") == title
            if same and named:
                return f
            if same or named and title:
                close.append((not same, not f.get_state_set().contains(S.ACTIVE), len(close), f))
    return min(close)[3] if close else None


def main():
    ask = json.load(sys.stdin)
    Atspi.init()
    Atspi.set_timeout(700, 1500)
    win = find(ask["pid"], ask["judul"])
    if not win:
        return {"ada": False, "isi": [], "sisa": False, "dok": False, "web": 0, "muat": False, "bawah": []}
    try:  # Firefox menghitung letak dari tepi bayangan jendelanya, GTK dari tepi jendelanya; samakan ke tepi jendela
        edge = win.get_extents(Atspi.CoordType.WINDOW)
        left, top = edge.x, edge.y
    except gi.repository.GLib.Error:
        left = top = 0
    out, seen, more = [], 0, False
    page = {"dok": False, "web": 0, "muat": False, "bawah": [], "kanal": ""}
    stack = [(win, False, False)]
    while stack:
        a, inside, web = stack.pop()
        seen += 1
        if seen > MAX_NODES or len(out) >= MAX_ITEMS or time.monotonic() > end:
            more = True
            break
        try:
            states, role = a.get_state_set(), a.get_role()
            shown = a is win or states.contains(S.SHOWING)
            if not shown and not web:
                continue
            if role == R.DOCUMENT_WEB and shown:
                page["dok"] = True
                page["kanal"] = page["kanal"] or channel_of(a)
                page["muat"] = page["muat"] or states.contains(S.BUSY)
            web = web or role == R.DOCUMENT_WEB
            many = len(out)
            kind, name = ROLES.get(role), " ".join((a.get_name() or "").split())
            if role == R.PASSWORD_TEXT:
                kind, own = "kolom sandi", ""
            else:
                own = text_of(a)
                if states.contains(S.EDITABLE) and role != R.TERMINAL:
                    kind = "kolom"
            if kind and role in WEAK and not (a.is_action() and a.get_n_actions() and "Ancestor" not in (Atspi.Action.get_action_name(a, 0) or "")):
                kind = None
            box = a.get_extents(Atspi.CoordType.WINDOW) if a.is_component() else None
            if box:
                box.x, box.y = box.x - left, box.y - top
            seen_box = box and box.width > 1 and box.height > 1 and box.x > -box.width and box.y > -box.height
            if not shown:
                if role in FIELDS and box and box.x + box.width > 0 and box.width > 1 and len(page["bawah"]) < 40:
                    page["bawah"].append(name[:60] or "tanpa nama")
            elif kind and seen_box:
                if not name and not own and kind != "kolom sandi":
                    keys = (a.get_attributes() or {}).get("keyshortcuts", "").split(" ")[0]  # menu GTK tidak menyebut namanya
                    name = deep_name(a) or (f"pintasan {keys}" if keys else "")
                marks = [w for s, w in ((S.CHECKED, "aktif"), (S.PRESSED, "ditekan"), (S.SELECTED, "terpilih"), (S.FOCUSED, "fokus"), (S.EXPANDED, "terbuka")) if states.contains(s)]
                if not states.contains(S.ENABLED) and not states.contains(S.SENSITIVE):
                    marks.append("mati")
                out.append({"jenis": kind, "nama": name[:120] or ("" if kind == "kolom" else own[:120]), "nilai": own[:300] if kind == "kolom" else "", "tanda": marks, "kotak": [box.x, box.y, box.width, box.height]})
            elif not inside and role != R.FRAME:
                said = own or (name if role in (R.LABEL, R.STATIC, R.HEADING, R.IMAGE, R.PARAGRAPH, R.STATUS_BAR, R.NOTIFICATION, R.ALERT) else "")
                if said and (not out or out[-1].get("nama") != said):
                    out.append({"jenis": "judul" if role == R.HEADING else "teks", "nama": said[-1500:] if role == R.TERMINAL else said[:600]})
            page["web"] += web and len(out) > many
            kids = min(a.get_child_count(), 400)
            stack.extend((c, inside or shown and kind in ("tombol", "tautan", "tab", "menu"), web) for c in (a.get_child_at_index(k) for k in range(kids - 1, -1, -1)) if c)
        except gi.repository.GLib.Error:
            continue  # unsurnya keburu hilang
    return {"ada": True, "isi": out, "sisa": more, **page}


if __name__ == "__main__":
    json.dump(main(), sys.stdout)
