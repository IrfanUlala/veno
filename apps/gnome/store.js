// Ingatan Veno: satu berkas JSON yang hanya bisa dibaca pemiliknya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const KINDS = {anda: 'Tentang Anda', kebiasaan: 'Kebiasaan', keputusan: 'Keputusan', lain: 'Lainnya'};
const SECRET = /\b(sk-|ghp_|xox[a-z]-|AIza|AKIA)[\w-]{8,}|-----BEGIN|\b(password|passwd|kata sandi|sandi|pin|token|api[ _-]?key|kunci api)\b\s*(ku|saya|nya)?\s*(:|=|adalah|is)\s*\S/i;
export const looksSecret = text => SECRET.test(text);

export class Store {
    // path null: hanya di memori, untuk contoh tampilan dan tes.
    constructor(path = null) {
        Object.assign(this, {path, items: [], damaged: null, watchers: new Set()});
        if (path && GLib.file_test(path, GLib.FileTest.EXISTS)) this._load();
    }

    _load() {
        const text = new TextDecoder().decode(GLib.file_get_contents(this.path)[1]);
        try {
            const {items} = JSON.parse(text);
            if (!Array.isArray(items) || !items.every(i => typeof i.id === 'string' && typeof i.text === 'string')) throw new Error('bentuknya salah');
            this.items = items.map(i => ({id: i.id, text: i.text, kind: Object.hasOwn(KINDS, i.kind) ? i.kind : 'lain', at: Number(i.at) || 0,
                ...typeof i.scope === 'string' && i.scope ? {scope: i.scope} : {}, ...i.by === 'veno' ? {by: 'veno'} : {}, ...typeof i.old === 'string' ? {old: i.old} : {}}));
        } catch { // jangan pernah menimpa ingatan yang tidak terbaca
            this.damaged = `${this.path}.rusak-${GLib.DateTime.new_now_local().format('%Y%m%d-%H%M%S')}`;
            Gio.File.new_for_path(this.path).move(Gio.File.new_for_path(this.damaged), Gio.FileCopyFlags.NONE, null, null);
        }
    }

    // Disimpan dulu; daftar di layar baru berubah bila penulisannya berhasil.
    _commit(items) {
        if (this.path) {
            GLib.mkdir_with_parents(GLib.path_get_dirname(this.path), 0o700);
            Gio.File.new_for_path(this.path).replace_contents(new TextEncoder().encode(`${JSON.stringify({version: 1, items}, null, 1)}\n`),
                null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
        }
        this.items = items;
        for (const f of this.watchers) f();
    }

    _check(text) {
        const t = text.trim();
        if (!t) throw new Error('Tulis dulu apa yang perlu diingat.');
        if (looksSecret(t)) throw new Error('Ini tampak seperti kata sandi atau kunci. Veno tidak menyimpannya.');
        return t;
    }

    watch(f) { this.watchers.add(f); }
    // scope: folder proyeknya; kosong berarti berlaku di mana saja. by: 'veno' bila dicatat dari obrolan. replaces: id ingatan yang digantikan.
    add(text, kind = 'lain', {scope = '', by = '', replaces = null} = {}) {
        const was = this.items.find(i => i.id === replaces);
        const item = {id: GLib.uuid_string_random(), text: this._check(text), kind, at: Math.floor(Date.now() / 1000), ...scope ? {scope} : {}, ...by ? {by} : {}, ...was ? {old: was.text} : {}};
        this._commit([item, ...this.items.filter(i => i !== was)]);
        return item;
    }
    // Hasil: fungsi untuk membatalkan add, termasuk mengembalikan yang digantikan.
    put(...args) {
        const was = this.items.find(i => i.id === args[2]?.replaces), item = this.add(...args);
        return () => { if (this.items.some(i => i.id === item.id)) this._commit([...was ? [was] : [], ...this.items.filter(i => i.id !== item.id)]); };
    }
    // Yang berlaku di sebuah folder kerja; di obrolan biasa semuanya berlaku.
    within(folder) { return this.items.filter(i => !folder || !i.scope || i.scope === folder); }
    edit(id, text, kind) { const t = this._check(text); this._commit(this.items.map(i => i.id === id ? {...i, text: t, kind} : i)); }
    // Hasil: fungsi untuk membatalkan.
    remove(id) {
        const at = this.items.findIndex(i => i.id === id), item = this.items[at];
        if (!item) return () => {};
        this._commit(this.items.filter(i => i.id !== id));
        return () => { if (!this.items.some(i => i.id === id)) this._commit(this.items.toSpliced(at, 0, item)); };
    }
    clear() { this._commit([]); }
    search(q) { const w = q.trim().toLowerCase().split(/\s+/); return this.items.filter(i => w.every(x => i.text.toLowerCase().includes(x))); }
}
