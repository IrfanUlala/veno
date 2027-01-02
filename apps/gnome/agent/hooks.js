// Hook: perintah yang ditulis pengguna sendiri untuk sebuah proyek, dan dijalankan aplikasinya, bukan diingat-ingat modelnya.
// Daftarnya di data Veno, bukan di folder proyek: repo yang diunduh tidak bisa menitipkan perintah, dan model tidak bisa mengubahnya dari dalam kurungan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {SECRET, Tail, caged, needsRoot, shell} from './run.js';

export const WHEN = {ubah: 'Setelah berkas diubah', tutup: 'Sebelum tugas ditutup'};
const SECS = {ubah: 60, tutup: 600}, TRIES = 2, ROOM = 6000;

const globs = text => String(text ?? '').split(/[,\s]+/).filter(Boolean);
// Pola tanpa garis miring dicocokkan dengan nama berkasnya, selain itu dengan letaknya dari folder kerja. Tanpa pola berarti semua berkas.
export const fits = (pola, name) => { const all = globs(pola); return !all.length || all.some(g => GLib.pattern_match_simple(g, g.includes('/') ? name : GLib.path_get_basename(name))); };

export class Hooks {
    // path null: hanya di memori.
    constructor(path = null) {
        this.path = path; this.items = [];
        if (path) try { const all = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(path)[1])); if (Array.isArray(all)) this.items = all.filter(h => ['id', 'proyek', 'perintah'].every(k => typeof h?.[k] === 'string') && Object.hasOwn(WHEN, h.kapan)); } catch { /* belum ada */ }
    }
    _save() { if (!this.path) return; GLib.mkdir_with_parents(GLib.path_get_dirname(this.path), 0o700); GLib.file_set_contents_full(this.path, new TextEncoder().encode(JSON.stringify(this.items)), GLib.FileSetContentsFlags.CONSISTENT, 0o600); }
    of(proyek) { return this.items.filter(h => h.proyek === proyek); }
    add(proyek, kapan, perintah, pola = '') {
        const cmd = String(perintah ?? '').trim(), only = kapan === 'ubah' ? globs(pola).join(', ') : '';
        if (!proyek || !Object.hasOwn(WHEN, kapan)) throw new Error('Pilih dulu proyek dan kapan perintahnya dijalankan.');
        if (!cmd || cmd.includes('\0')) throw new Error('Perintahnya belum diisi.');
        if (needsRoot(cmd)) throw new Error('Perintah administrator (sudo dan sejenisnya) tidak bisa dijadikan hook.');
        if (/[{}[\]]/.test(only)) throw new Error('Pola berkasnya hanya mengenal * dan ?. Pisahkan dengan koma, misalnya *.js, *.ts');
        if (this.of(proyek).some(h => h.kapan === kapan && h.perintah === cmd && h.pola === only)) throw new Error('Hook itu sudah ada.');
        const item = {id: GLib.uuid_string_random().slice(0, 8), proyek, kapan, perintah: cmd, pola: only, aktif: true};
        this.items.push(item); this._save();
        return item;
    }
    toggle(id, on) { const h = this.items.find(i => i.id === id); if (h) { h.aktif = on; this._save(); } }
    // Hasil: fungsi yang mengembalikannya.
    remove(id) { const at = this.items.findIndex(h => h.id === id); if (at < 0) return () => {}; const [h] = this.items.splice(at, 1); this._save(); return () => { this.items.splice(at, 0, h); this._save(); }; }
}

const told = bad => `[Pemeriksaan otomatis Veno, bukan pesan pengguna] Sebelum tugas ini ditutup, perintah yang dipasang pengguna untuk proyek ini dijalankan, dan gagal:\n${bad.map(({h, r}) => `<hook perintah=${JSON.stringify(h.perintah)} kode="${r.code}">\n${r.text.trim().slice(-ROOM / bad.length) || '(tanpa keluaran)'}\n</hook>`).join('\n')}\nPerbaiki penyebabnya bila itu akibat perubahanmu; perintahnya dijalankan lagi sesudahnya. Jangan melonggarkan aturannya atau mengubah tesnya hanya supaya lolos. Bila penyebabnya sudah ada sebelum perubahanmu atau bukan di kodenya, jangan diperbaiki; katakan terus terang. Bila kamu sedang menunggu jawaban pengguna, ulangi pertanyaanmu. Setelah itu tulis ringkasan untuk pengguna, tanpa menyebut pemeriksaan otomatis ini.`;

// Hook selama satu pesan. where(): {root: proyeknya, cwd: folder kerjanya, hide: berkas yang ditutup} atau null bila tidak ada folder kerja.
export class Runner {
    constructor(hooks, where, ctx, ui) { Object.assign(this, {hooks, where, ctx, ui, failed: false, tries: 0, at: 0}); }
    _due(kapan) { const spot = this.hooks ? this.where() : null; return spot ? this.hooks.of(spot.root).filter(h => h.aktif && h.kapan === kapan).map(h => ({h, spot})) : []; }

    // Kode proyeknya bisa saja baru ditulis model, jadi perintahnya ikut terkurung dan tanpa internet, sama seperti "jalankan".
    async _fire({h, spot}, file = '') {
        const {ctx, ui} = this, t0 = GLib.get_monotonic_time(), tail = new Tail(), skip = new Gio.Cancellable();
        const env = Object.entries({VENO_HOOK: h.kapan, VENO_BERKAS: file}).map(([k, v]) => `export ${k}=${GLib.shell_quote(v)}\n`).join('');
        const hide = ui.live?.(`Hook: ${h.perintah}`.slice(0, 160), {get text() { return tail.text; }, stop: () => skip.cancel()});
        let r;
        try { r = await shell(env + h.perintah, spot.cwd, {tail, skip, cancel: ctx.cancel, inside: ctx.settings.get_boolean('sandbox') && caged(), hide: spot.hide ?? [], secs: SECS[h.kapan]}); }
        catch (e) { r = {code: -1, text: e.message}; } finally { hide?.(); }
        const off = !!ctx.cancel?.is_cancelled();
        ctx.activity?.add({tahap: 'selesai', id: h.id, tugas: ctx.run, model: ctx.model, alat: 'hook', sasaran: h.kapan, izin: 'otomatis', hasil: r.code === 0 ? 'berhasil' : off || skip.is_cancelled() ? 'dihentikan' : 'gagal', kode: r.code, ms: Math.round((GLib.get_monotonic_time() - t0) / 1000)});
        return {...r, ok: r.code === 0, off, skipped: skip.is_cancelled()};
    }

    // Sesudah sebuah berkas ditulis. undo: fungsi dari write(). Hasil: tambahan untuk jawaban alatnya, atau kosong.
    async edited(path, name, undo) {
        if (SECRET.test(path)) return ''; // keluarannya dikirim ke otak
        const read = () => { try { return GLib.compute_checksum_for_data(GLib.ChecksumType.SHA256, GLib.file_get_contents(path)[1]); } catch { return null; } };
        let said = '';
        for (const due of this._due('ubah').filter(({h}) => fits(h.pola, name))) {
            const before = read(), r = await this._fire(due, path);
            if (read() !== before) { undo?.accept(); said += `\nHook pengguna (${due.h.perintah}) mengubah isi berkas ini sesudah kamu menulisnya. Baca lagi sebelum mengubahnya.`; }
            if (r.off) break;
            if (r.ok) continue;
            this.ui.note(`Hook: ${due.h.perintah}`, {ok: false, name: 'jalankan', text: r.text});
            said += `\nPERINGATAN: hook pengguna (${due.h.perintah}) gagal dengan kode ${r.code}:\n${r.text.trim().slice(-ROOM / 2) || '(tanpa keluaran)'}`;
        }
        return said;
    }

    // Sebelum tugas ditutup. acted: banyaknya aksi sejauh ini; tanpa aksi baru, yang sudah gagal tidak dijalankan lagi.
    // Hasil: pesan untuk modelnya bila masih ada yang harus diperbaiki, atau null. failed: ada yang belum lolos.
    async close(acted) {
        const due = this._due('tutup');
        if (!due.length || this.failed && acted === this.at) return null;
        const bad = [];
        let halted = false;
        for (const d of due) {
            const r = await this._fire(d);
            if (r.off) return null;
            this.ui.note(`Hook: ${d.h.perintah}`, {ok: r.ok, name: 'jalankan', text: r.text});
            if (!r.ok) bad.push({h: d.h, r});
            halted ||= r.skipped; // dihentikan pengguna: jangan ditagih
        }
        this.failed = !!bad.length; this.at = acted;
        return !bad.length || halted || ++this.tries > TRIES ? null : told(bad);
    }
}
