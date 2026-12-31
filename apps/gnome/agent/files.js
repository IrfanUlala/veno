// Alat berkas tambahan di dalam folder kerja: memindah, membuang ke Sampah, dan membaca SQLite.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {S, T} from './def.js';
import {local} from './project.js';
import {SECRET} from './run.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const exists = p => GLib.file_test(p, GLib.FileTest.EXISTS) || GLib.file_test(p, GLib.FileTest.IS_SYMLINK);
// Pemeriksa keberadaan berkas menurut letak yang ditulis modelnya: relatif terhadap folder kerja, mutlak, atau dari rumah.
export const present = folder => p => exists(p.startsWith('~/') ? `${GLib.get_home_dir()}${p.slice(1)}` : p.startsWith('/') ? p : `${folder}/${p}`);
const file = p => Gio.File.new_for_path(p);

export const tools = ctx => !local(ctx) ? [] : [
    T('pindah_berkas', 'Memindahkan atau mengganti nama berkas atau folder di dalam folder kerja. Tidak pernah menimpa.', {dari: S('Letak sekarang'), ke: S('Letak barunya, lengkap dengan namanya')}),
    T('buang_berkas', 'Membuang berkas atau folder ke Sampah. Selalu pakai ini untuk menghapus, bukan "rm".', {letak: S('Letaknya')}),
    T('baca_database', 'Membaca berkas SQLite di folder kerja, tanpa bisa mengubahnya. Kosongkan "sql" untuk melihat skemanya dulu.', {letak: S('Letak berkasnya'), sql: S('Satu perintah SELECT')}, ['letak']),
];
export const say = {pindah_berkas: a => `Memindahkan ${a.dari} ke ${a.ke}`, buang_berkas: a => `Membuang ${a.letak} ke Sampah`, baca_database: a => a.sql ? `Membaca data di ${a.letak}` : `Melihat skema ${a.letak}`};
export const aim = {pindah_berkas: a => `${a.dari} ke ${a.ke}`, buang_berkas: a => a.letak, baca_database: a => a.letak};

// Mengembalikan dari Sampah: yang terakhir dibuang dari letak itu.
function restore(path) {
    if (exists(path)) throw new Error('Sudah ada berkas lain di letak itu.');
    // Folder Sampah di rumah dibaca langsung: daftar trash:/// baru menyusul beberapa saat kemudian.
    const home = `${GLib.get_user_data_dir()}/Trash`, near = [];
    try {
        const infos = file(`${home}/info`).enumerate_children('standard::name', 0, null);
        for (let i; (i = infos.next_file(null));) {
            const text = new TextDecoder().decode(GLib.file_get_contents(`${home}/info/${i.get_name()}`)[1]), from = /^Path=(.*)$/m.exec(text)?.[1];
            if (from && GLib.uri_unescape_string(from, null) === path) near.push([/^DeletionDate=(.*)$/m.exec(text)?.[1] ?? '', i.get_name()]);
        }
    } catch { /* belum ada folder Sampah */ }
    const name = near.sort().at(-1)?.[1];
    if (name) { file(`${home}/files/${name.replace(/\.trashinfo$/, '')}`).move(file(path), Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, null, null); GLib.unlink(`${home}/info/${name}`); return; }
    const bin = Gio.File.new_for_uri('trash:///'), e = bin.enumerate_children('standard::name,trash::orig-path,trash::deletion-date', 0, null);
    let last = null;
    for (let i; (i = e.next_file(null));) if (i.get_attribute_byte_string('trash::orig-path') === path && (!last || i.get_attribute_string('trash::deletion-date') >= last[1])) last = [i.get_name(), i.get_attribute_string('trash::deletion-date')];
    if (!last) throw new Error('Tidak ditemukan di Sampah. Mungkin sudah dikosongkan.');
    bin.get_child(last[0]).move(file(path), Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, null, null);
}

export const run = {
    async pindah_berkas({dari, ke}, ctx, {no, refused, grant, free, root, at, spot, short, inside}) {
        const from = await spot(dari), to = await at(ke);
        if ([from, to].some(p => !inside(p, root) || p === root)) return no('Itu di luar folder kerja.');
        if ([from, to].some(p => inside(p, `${root}/.git`))) return no('Isi folder .git tidak boleh diubah langsung.');
        if (!exists(from)) return no('Berkasnya tidak ada.');
        if (exists(to)) return no('Di letak tujuan sudah ada berkas. Pilih nama lain.');
        if (inside(to, from)) return no('Folder tidak bisa dipindah ke dalam dirinya sendiri.');
        if (!grant.edits && !free && await ctx.approve({title: 'Pindahkan ini?', detail: `${short(from)}\n→ ${short(to)}`, ...[from, to].some(p => SECRET.test(p)) ? {} : {lisan: ['pindah', short(from)]}}) === 'no') return refused;
        ctx.begin();
        GLib.mkdir_with_parents(GLib.path_get_dirname(to), 0o755);
        file(from).move(file(to), Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, null, null);
        return {ok: true, text: `Sekarang di ${short(to)}.`, undo: () => { if (exists(from) || !exists(to)) throw new Error('Letaknya sudah berubah lagi, jadi tidak diurungkan.'); file(to).move(file(from), Gio.FileCopyFlags.NOFOLLOW_SYMLINKS, null, null); }};
    },
    async buang_berkas({letak}, ctx, {no, refused, root, spot, short, inside}) {
        const path = await spot(letak);
        if (!inside(path, root) || path === root) return no('Itu di luar folder kerja.');
        if (inside(path, `${root}/.git`)) return no('Isi folder .git tidak boleh diubah langsung.');
        if (!exists(path)) return no('Berkasnya tidak ada.');
        const dir = GLib.file_test(path, GLib.FileTest.IS_DIR) && !GLib.file_test(path, GLib.FileTest.IS_SYMLINK);
        if (await ctx.approve({title: dir ? 'Buang folder ini beserta isinya ke Sampah?' : 'Buang berkas ini ke Sampah?', detail: short(path)}) === 'no') return refused;
        ctx.begin();
        try { file(path).trash(null); } catch (e) { return no(`Tidak bisa dibuang ke Sampah, jadi tidak dihapus: ${e.message}`); }
        return {ok: true, text: `${short(path)} ada di Sampah.`, undo: () => restore(path)};
    },
    async baca_database({letak, sql = ''}, {cancel}, {yes, no, root, at, inside, clip}) {
        const path = await at(letak);
        if (!inside(path, root)) return no('Itu di luar folder kerja.');
        if (!GLib.file_test(path, GLib.FileTest.IS_REGULAR)) return no('Berkasnya tidak ada.');
        const p = Gio.Subprocess.new(['timeout', '15', 'python3', '-I', `${HERE}/db.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
        const [out] = await p.communicate_utf8_async(JSON.stringify({letak: path, sql}), cancel);
        let r;
        try { r = JSON.parse(out); } catch { return no('Berkas itu tidak bisa dibaca sebagai SQLite.'); }
        return r.salah ? no(r.salah) : yes(clip(r.teks));
    },
};
