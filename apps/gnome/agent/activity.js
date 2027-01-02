// Log aktivitas: satu baris JSON per kejadian, ditulis saat itu juga, dan hanya ada di komputer ini.
// Yang dicatat adalah apa yang dilakukan, bukan isinya: teks ketikan, isi jendela, isi berkas, dan kunci tidak pernah masuk.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {looksSecret} from '../store.js';
import {hostOf} from './web.js';

const DAYS = 30, MAX = 20e6;
const SUB = /^(git|npm|pnpm|yarn|cargo|dnf|flatpak|systemctl|docker|podman|gh|pip3?|make)$/;

export class Activity {
    // path null: hanya di memori, untuk tes.
    constructor(path = null, max = MAX) { Object.assign(this, {path, max, kept: [], size: 0}); if (path) try { this._trim(); } catch (e) { logError(e, 'Veno'); } }

    add(entry) {
        const line = JSON.stringify({waktu: new Date().toISOString(), ...entry});
        if (!this.path) { this.kept.push(JSON.parse(line)); return; }
        try { // log yang gagal ditulis tidak boleh menghentikan tugas pengguna
            GLib.mkdir_with_parents(GLib.path_get_dirname(this.path), 0o700);
            const bytes = new TextEncoder().encode(`${line}\n`), out = Gio.File.new_for_path(this.path).append_to(Gio.FileCreateFlags.PRIVATE, null);
            try { out.write_all(bytes, null); } finally { out.close(null); }
            this.size += bytes.length;
            if (this.size > this.max) this._trim();
        } catch (e) { logError(e, 'Veno'); }
    }

    clear() { this.kept = []; this.size = 0; if (this.path && GLib.file_test(this.path, GLib.FileTest.EXISTS)) Gio.File.new_for_path(this.path).delete(null); }

    list() {
        if (!this.path) return this.kept;
        if (!GLib.file_test(this.path, GLib.FileTest.EXISTS)) return [];
        return new TextDecoder().decode(GLib.file_get_contents(this.path)[1]).split('\n').flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } }); // baris terakhir bisa terpotong saat mati mendadak
    }

    // Membuang yang lebih tua dari 30 hari; bila masih terlalu besar, yang tertua lebih dulu.
    _trim() {
        const all = this.list(), since = new Date(Date.now() - DAYS * 864e5).toISOString();
        if (!all.length) return;
        const lines = all.filter(e => e.waktu >= since).map(e => `${JSON.stringify(e)}\n`);
        let size = lines.reduce((t, l) => t + new TextEncoder().encode(l).length, 0);
        if (size > this.max) while (lines.length && size > this.max / 2) size -= new TextEncoder().encode(lines.shift()).length;
        this.size = size;
        Gio.File.new_for_path(this.path).replace_contents(new TextEncoder().encode(lines.join('')), null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null);
    }
}

const size = t => `${String(t ?? '').length} huruf`;
// Nama programnya saja; isian perintah bisa memuat kunci atau data pribadi.
function program(command) {
    const words = String(command ?? '').trim().split(/\s+/).filter((w, i, all) => !(/^\w+=/.test(w) && all.slice(0, i).every(p => /^\w+=/.test(p))));
    const name = GLib.path_get_basename(words[0] ?? '').replace(/[^\w.-]/g, '').slice(0, 40);
    const sub = (words[1] ?? '').replace(/[;&|].*$/, '');
    return SUB.test(name) && /^[a-z][a-z-]{0,20}$/.test(sub) ? `${name} ${sub}` : name;
}

// Sasaran yang aman dicatat. item: unsur yang diklik, bila dikenal; app: nama aplikasinya.
// own: penulis sasaran milik kelompok alatnya sendiri.
export function target(name, args, {view = null, hits = []} = {}, own = null) {
    const a = args ?? {}, item = view?.isi?.[a.nomor - 1], on = view?.app || 'jendela';
    const host = u => { try { return hostOf(hits[Number(u) - 1] ?? (/^https?:/i.test(u) ? u : `https://${u}`)) || 'alamat tidak sah'; } catch { return 'alamat tidak sah'; } };
    const t = {
        buka_aplikasi: () => a.nama, cari_web: () => `kata pencarian ${size(a.kata)}`, baca_web: () => host(a.alamat), buka_web: () => host(a.alamat),
        klik: () => `${item ? item.jenis : a.nama ? 'unsur' : 'titik'} di ${on}`, gulir: () => on, ketik: () => `${size(a.teks)}${a.enter ? ' lalu Enter' : ''}`, tekan: () => /\+|^\w{2,}$/.test(a.tombol ?? '') ? a.tombol : 'satu huruf',
        pindah_workspace: () => a.ke, tubuh: () => a.aksi, ubah_pengaturan: () => `${a.nama}=${a.nilai}`, ingat: () => a.jenis, pakai_skill: () => a.nama,
        daftar_berkas: () => a.folder, baca_berkas: () => a.letak, tulis_berkas: () => a.letak, ubah_berkas: () => a.letak, jalankan: () => program(a.perintah), jalankan_latar: () => program(a.perintah), baca_pilihan: () => a.dari, beruntun: () => (Array.isArray(a.langkah) ? a.langkah : []).map(s => s?.alat).join(' '), rencana: () => `${Array.isArray(a.langkah) ? a.langkah.length : 0} langkah`,
    }[name] ?? (own && (() => own(a)));
    const text = String(t?.() ?? '').replace(/\s+/g, ' ').slice(0, 120);
    return looksSecret(text) ? '(disembunyikan)' : text;
}
