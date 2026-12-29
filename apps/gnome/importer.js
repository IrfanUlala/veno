// Dialog untuk memilih percakapan Claude Code yang dibawa ke riwayat Veno.
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {bring, sessions} from './agent/import.js';
import {textRow} from './row.js';
import {boxed, padded, sheet, small} from './sheet.js';

const SHOWN = 80;

// app: VenoWindow. home: folder riwayat Claude Code, hanya diisi oleh tes.
export function importer(app, home = undefined) {
    const search = new Gtk.SearchEntry({placeholder_text: 'Saring menurut judul atau proyek'}), status = small('Membaca riwayat Claude Code…'), hold = new Adw.Bin(), about = small('Yang dibawa hanya percakapannya, bukan keluaran alat. Yang tampak seperti kunci atau kata sandi dihapus. Aslinya tidak berubah.');
    const s = sheet('Impor dari Claude Code', padded(about, search, status, new Gtk.ScrolledWindow({child: hold, vexpand: true, hscrollbar_policy: Gtk.PolicyType.NEVER})), 'Impor semua', () => { s.done = take(shown(), false); });
    Object.assign(s.dialog, {content_width: 560, content_height: 620}); s.ok.sensitive = false;
    let all = [], busy = false;
    const shown = () => { const q = search.text.trim().toLowerCase(); return all.filter(x => !q || `${x.judul} ${x.folder}`.toLowerCase().includes(q)); };
    const draw = () => {
        const list = shown();
        s.ok.sensitive = !busy && list.length > 0; s.ok.label = search.text.trim() ? `Impor ${list.length}` : 'Impor semua';
        status.label = !list.length ? 'Tidak ada percakapan yang cocok.' : `${list.length} percakapan${list.length > SHOWN ? `, ${SHOWN} terbaru ditampilkan` : ''}. Pilih satu untuk membukanya.`;
        const box = boxed(...list.slice(0, SHOWN).map(x => {
            const row = textRow(Adw.ActionRow, {title: x.judul, subtitle: `${GLib.DateTime.new_from_unix_local(Math.floor(x.waktu / 1000)).format('%d/%m/%Y %H:%M')} · ${GLib.path_get_basename(x.folder)}`, title_lines: 1, activatable: true});
            row.connect('activated', () => { s.done = take([x], true); });
            return row;
        }));
        box.visible = list.length > 0; hold.child = box;
    };
    const take = async (list, open) => {
        if (busy) return;
        busy = true; s.ok.sensitive = hold.sensitive = false; status.label = `Mengimpor ${list.length} percakapan…`;
        try {
            const r = await bring(app.chats, list.map(x => x.id), home), c = open && r.ids[0] ? app.chats.load(r.ids[0]) : null;
            s.close();
            if (c && !app[c.mode].cancel) { app.go(c.mode); app[c.mode].open(c.id); } // tugas yang sedang berjalan tidak digusur
            else app.toast(`${r.baru} percakapan diimpor${r.lama ? `, ${r.lama} sudah ada` : ''}. Lihat di Riwayat.`);
        } catch (e) { busy = false; hold.sensitive = true; draw(); status.label = e.message; }
    };
    search.connect('search-changed', () => { if (!busy) draw(); });
    s.ready = sessions(home).then(l => { all = l; draw(); }, e => { status.label = e.message; });
    s.dialog.present(app.win);
    return Object.assign(s, {search, status, hold});
}
