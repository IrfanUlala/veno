// Alat yang menurut otaknya kurang. Dicatat di sini, lalu pengguna yang memutuskan lewat "Perbaikan Veno" apakah Veno membuatnya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {S, T} from './def.js';

const MOST = 30;
const line = (t, max) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, max), same = t => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export class Wants {
    constructor(path = null) {
        Object.assign(this, {path, items: [], changed: null});
        try { if (path) this.items = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(path)[1])).filter(i => i?.id && i.alat && i.guna); } catch { /* belum ada */ }
    }
    // Yang diabaikan tetap diingat, supaya tidak muncul lagi setiap kali dilaporkan.
    get open() { return this.items.filter(i => !i.abai); }
    add({alat, guna, kurang = ''}) {
        const want = {alat: line(alat, 60), guna: line(guna, 300), kurang: line(kurang, 300)}, old = this.items.find(i => same(i.alat) === same(want.alat)), at = new Date().toISOString();
        const item = old ? {...old, ...want, kali: old.kali + 1, akhir: at} : {id: GLib.uuid_string_random().slice(0, 8), ...want, kali: 1, akhir: at};
        this._save([...this.items.filter(i => i !== old), item].slice(-MOST));
        return item;
    }
    ignore(id) { this._save(this.items.map(i => i.id === id ? {...i, abai: true} : i)); }
    remove(id) { this._save(this.items.filter(i => i.id !== id)); }
    _save(items) {
        if (this.path) { GLib.mkdir_with_parents(GLib.path_get_dirname(this.path), 0o700); Gio.File.new_for_path(this.path).replace_contents(new TextEncoder().encode(JSON.stringify(items)), null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null); }
        this.items = items; this.changed?.();
    }
}
// Permintaan perbaikan untuk care.fix.
export const order = i => ({ingin: i.id, jejak: [], keluhan: `Veno kekurangan alat "${i.alat}". Gunanya: ${i.guna}${i.kurang ? ` Kenapa alat yang ada tidak cukup: ${i.kurang}` : ''} Periksa dulu apakah alat yang ada bisa diperluas; bila tidak, tambahkan alat baru di apps/gnome/agent dengan pintu izin yang sama.`});

export const tools = ({app}) => app?.wants ? [T('lapor_kurang', 'Mencatat alat yang kamu butuhkan tetapi tidak ada, atau alat yang ada tetapi tidak cukup, supaya bisa ditambahkan ke Veno. Hanya mencatat; alatnya belum bisa dipakai sekarang.',
    {alat: S('Nama pendek alat yang kurang, misalnya "potret halaman web"'), guna: S('Satu kalimat: apa yang harus bisa dilakukannya. Umum saja, tanpa isi berkas, nama orang, atau data pengguna'), kurang: S('Kenapa alat yang ada tidak cukup')}, ['alat', 'guna'])] : [];
export const say = {lapor_kurang: a => `Mencatat alat yang kurang: ${line(a.alat, 60)}`};
export const aim = {};
export const run = {async lapor_kurang(args, {app}, {yes, no}) {
    if (!same(args.alat) || !line(args.guna, 300)) return no('Isi "alat" dan "guna".');
    app.wants.add(args);
    return yes('Tercatat di "Perbaikan Veno"; pengguna yang memutuskan kapan dibuat. Sekarang lanjutkan dengan cara terbaik yang ada, dan sebutkan kekurangan ini di jawabanmu.');
}};
