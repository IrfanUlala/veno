// Riwayat obrolan: satu berkas per obrolan, hanya bisa dibaca pemiliknya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const newChat = (mode, folder = '') => ({id: GLib.uuid_string_random(), mode, folder, title: '', at: Date.now(), messages: []});
const good = c => typeof c?.id === 'string' && /^[\w-]+$/.test(c.id) && Array.isArray(c.messages);

export class Chats {
    constructor(dir = null) { this.dir = dir; this.kept = new Map(); }
    _path(id) { return `${this.dir}/${id}.json`; }
    list(mode) {
        const all = [];
        if (!this.dir) all.push(...this.kept.values());
        else try {
            const e = Gio.File.new_for_path(this.dir).enumerate_children('standard::name', 0, null);
            for (let i; (i = e.next_file(null));) if (i.get_name().endsWith('.json')) { const c = this.load(i.get_name().slice(0, -5)); if (c) all.push(c); }
        } catch { /* belum ada obrolan */ }
        return all.filter(c => c.mode === mode).sort((a, b) => b.at - a.at);
    }
    load(id) {
        if (!this.dir) return this.kept.get(id) ?? null;
        try { const c = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(this._path(id))[1])); return good(c) ? c : null; } catch { return null; }
    }
    // Dipanggil juga di tengah tugas, jadi potret dan blok pikiran yang masih ada di memori disaring di sini.
    save(c, touch = true) {
        if (c.gone) return; // sudah dihapus pengguna
        if (touch) c.at = Date.now();
        c.title ||= (c.messages.find(m => m.role === 'user')?.tampil ?? c.messages.find(m => m.role === 'user')?.text ?? '').replace(/\s+/g, ' ').slice(0, 60);
        if (!this.dir) { this.kept.set(c.id, c); return; }
        GLib.mkdir_with_parents(this.dir, 0o700);
        Gio.File.new_for_path(this._path(c.id)).replace_contents(new TextEncoder().encode(JSON.stringify({...c, session: undefined, messages: c.messages.map(({raw: _r, image: _i, images: _j, ...m}) => m)})), null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    }
    remove(id) { if (this.dir) GLib.unlink(this._path(id)); else this.kept.delete(id); }
}
