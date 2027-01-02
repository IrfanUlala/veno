// Salinan berkas sebelum diubah Veno, dan cara mengembalikannya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const DAYS = 30, MAX = 200e6, LARGEST = 20e6;
const NAME = /^\d{8}-\d{6}-[0-9a-f]{8}$/;
const PRIVATE = Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION;
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
const readAll = path => GLib.file_get_contents(path)[1];

// Hanya folder buatan modul ini yang dibuang: yang lewat 30 hari, lalu yang tertua bila terlalu besar.
function prune(dir) {
    const all = [], e = Gio.File.new_for_path(dir).enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
    for (let i; (i = e.next_file(null));) if (NAME.test(i.get_name())) all.push(i.get_name());
    const old = GLib.DateTime.new_now_local().add_days(-DAYS).format('%Y%m%d'), weigh = n => { try { return Gio.File.new_for_path(`${dir}/${n}/isi`).query_info('standard::size', 0, null).get_size(); } catch { return 0; } };
    let total = 0;
    for (const n of all.sort().reverse()) {
        total += weigh(n);
        if (n.slice(0, 8) >= old && total <= MAX) continue;
        for (const f of ['isi', 'letak']) GLib.unlink(`${dir}/${n}/${f}`);
        GLib.rmdir(`${dir}/${n}`);
    }
}

function store(dir, path, bytes) {
    if (GLib.mkdir_with_parents(dir, 0o700) !== 0) throw new Error('folder salinannya tidak bisa dibuat');
    prune(dir);
    const spot = `${dir}/${GLib.DateTime.new_now_local().format('%Y%m%d-%H%M%S')}-${GLib.uuid_string_random().slice(0, 8)}`;
    if (GLib.mkdir_with_parents(spot, 0o700) !== 0) throw new Error('folder salinannya tidak bisa dibuat');
    Gio.File.new_for_path(`${spot}/letak`).replace_contents(new TextEncoder().encode(path), null, false, PRIVATE, null);
    Gio.File.new_for_path(`${spot}/isi`).replace_contents(bytes, null, false, PRIVATE, null);
}

// Menulis berkas setelah isi lamanya aman. dir null: salinannya hanya di memori (berkas rahasia dan tes).
// Hasil: fungsi untuk mengurungkan.
export function write(path, text, dir = null) {
    const file = Gio.File.new_for_path(path), had = GLib.file_test(path, GLib.FileTest.EXISTS), fresh = new TextEncoder().encode(text);
    if (had && file.query_info('standard::size', 0, null).get_size() > LARGEST) throw new Error('Berkasnya terlalu besar untuk disalin dulu, jadi tidak diubah.');
    const old = had ? readAll(path) : null;
    if (had && dir) try { store(dir, path, old); } catch (e) { throw new Error(`Isi lamanya tidak bisa disalin, jadi berkasnya tidak diubah: ${e.message}`); }
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    file.replace_contents(fresh, null, false, Gio.FileCreateFlags.NONE, null);
    let now = fresh;
    const undo = () => {
        if (!GLib.file_test(path, GLib.FileTest.EXISTS) || !same(readAll(path), now)) throw new Error('Berkasnya sudah berubah lagi setelah itu, jadi tidak diurungkan.');
        if (had) file.replace_contents(old, null, false, Gio.FileCreateFlags.NONE, null); else file.delete(null);
    };
    undo.accept = () => { if (GLib.file_test(path, GLib.FileTest.EXISTS)) now = readAll(path); }; // isinya dirapikan hook pengguna, bukan diubah orang lain
    return undo;
}
