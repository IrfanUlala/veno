// Riwayat obrolan: satu berkas per obrolan, hanya bisa dibaca pemiliknya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const newChat = (mode, folder = '') => ({id: GLib.uuid_string_random(), mode, folder, title: '', at: Date.now(), messages: []});
export const ROOM = 120000; // huruf percakapan yang dibawa sebelum bagian awalnya diringkas otomatis
// Keluaran alat yang lama hanya dibawa bagian awalnya.
export const trim = m => m.role === 'tool' && m.text?.length > 3000 ? {...m, text: `${m.text.slice(0, 3000)}\n… (dipotong)`} : m;
// Pesan yang masih dibawa ke model, tanpa yang sudah diringkas.
export const carried = c => c.messages.slice(c.ringkas?.upto ?? 0).filter(Boolean).map(({raw: _r, image: _i, images: _j, ...m}) => trim(m));
// Seberapa penuh percakapannya, 0 sampai 100.
export const fullness = list => list.length ? Math.min(100, Math.ceil(JSON.stringify(list).length / ROOM * 100)) : 0;
// Yang perlu diketahui tentang sebuah percakapan tanpa membuka isinya.
const head = c => { const {id, mode, folder, title, at, state, salinan, proyek, asal} = c; return {id, mode, folder, title, at, state, salinan, proyek, asal, isi: fullness(carried(c))}; };
const good = c => typeof c?.id === 'string' && /^[\w-]+$/.test(c.id) && Array.isArray(c.messages);

export class Chats {
    // changed: dipanggil setiap kali ada percakapan yang disimpan atau dihapus.
    constructor(dir = null) { Object.assign(this, {dir, kept: new Map(), seen: new Map(), changed: null}); }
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
    // Kepala semua percakapan. Berkas yang tidak berubah tidak dibaca lagi.
    heads() {
        if (!this.dir) return [...this.kept.values()].map(head);
        const seen = new Map();
        try {
            const e = Gio.File.new_for_path(this.dir).enumerate_children('standard::name,standard::size,time::modified,time::modified-usec', 0, null);
            for (let i; (i = e.next_file(null));) {
                const name = i.get_name();
                if (!name.endsWith('.json')) continue;
                const mark = `${i.get_size()} ${i.get_attribute_uint64('time::modified')} ${i.get_attribute_uint32('time::modified-usec')}`, was = this.seen.get(name);
                if (was?.mark === mark) { seen.set(name, was); continue; }
                const c = this.load(name.slice(0, -5));
                seen.set(name, {mark, head: c && head(c)});
            }
        } catch { /* belum ada obrolan */ }
        this.seen = seen;
        return [...seen.values()].map(s => s.head).filter(Boolean);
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
        if (!this.dir) { this.kept.set(c.id, c); this.changed?.(); return; }
        GLib.mkdir_with_parents(this.dir, 0o700);
        Gio.File.new_for_path(this._path(c.id)).replace_contents(new TextEncoder().encode(JSON.stringify({...c, session: undefined, messages: c.messages.map(({raw: _r, image: _i, images: _j, ...m}) => m)})), null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        this.changed?.();
    }
    remove(id) { if (this.dir) GLib.unlink(this._path(id)); else this.kept.delete(id); this.changed?.(); }
}
