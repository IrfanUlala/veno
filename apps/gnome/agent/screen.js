// Isi jendela untuk otak: daftar unsur bernomor dari layanan aksesibilitas, dan potretnya bila perlu.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
Gio._promisify(Gio.DBusConnection.prototype, 'call', 'call_finish');
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
const WIDE = 1280;

// Aplikasi hanya memperlihatkan isinya bila layanan aksesibilitas menyala. Hasil: baru saja dinyalakan atau tidak.
export async function wake() {
    const bus = Gio.DBus.session, call = (method, args) => bus.call('org.a11y.Bus', '/org/a11y/bus', 'org.freedesktop.DBus.Properties', method, args, null, Gio.DBusCallFlags.NONE, 5000, null);
    if ((await call('Get', new GLib.Variant('(ss)', ['org.a11y.Status', 'IsEnabled']))).recursiveUnpack()[0]) return false;
    await call('Set', new GLib.Variant('(ssv)', ['org.a11y.Status', 'IsEnabled', new GLib.Variant('b', true)]));
    return true;
}

// Isian formulir di halaman web. ask: {aksi, situs, isian}, lihat form.py.
export async function form({pid, title}, ask, cancel = null) {
    const p = Gio.Subprocess.new(['timeout', '25', 'python3', '-I', `${HERE}/form.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const stop = cancel?.connect(() => p.send_signal(15));
    try {
        const [out, err] = await p.communicate_utf8_async(JSON.stringify({pid, judul: title, ...ask}), cancel);
        try { return JSON.parse(out); } catch { console.warn(`Veno: formulirnya tidak terbaca: ${err.trim().split('\n').at(-1)}`); return {ada: false, situs: '', kolom: [], tombol: [], sisa: false, hasil: []}; }
    } finally { if (stop) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { cancel.disconnect(stop); return GLib.SOURCE_REMOVE; }); }
}

export async function read({pid, title}, cancel = null) {
    const p = Gio.Subprocess.new(['timeout', '12', 'python3', '-I', `${HERE}/screen.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const [out, err] = await p.communicate_utf8_async(JSON.stringify({pid, judul: title}), cancel);
    try { return JSON.parse(out); } catch { console.warn(`Veno: isi jendela tidak terbaca: ${err.trim().split('\n').at(-1)}`); return {ada: false, isi: [], sisa: false}; }
}

// Daftar untuk otak. Yang bisa diklik bernomor; nomornya menunjuk ke urutan di `isi`.
export function list(view, max = 9000) {
    const out = [];
    let used = 0, cut = view.sisa;
    view.isi.forEach((e, i) => {
        const line = e.kotak ? `[${i + 1}] ${e.jenis} "${e.nama}"${e.nilai ? ` berisi "${e.nilai}"` : ''}${e.tanda.length ? ` (${e.tanda.join(', ')})` : ''}` : e.jenis === 'judul' ? `# ${e.nama}` : e.nama;
        if (used + line.length > max) { cut = true; return; }
        used += line.length + 1; out.push(line);
    });
    return out.join('\n') + (cut ? '\n(masih ada yang tidak ditampilkan)' : '');
}

// Berkas potret menjadi JPEG yang tidak lebih lebar dari WIDE. Berkasnya langsung dihapus. Hasil: {type, data, width, height, scale}
// part: [x, y, lebar, tinggi] bagian yang diperbesar, dalam ukuran berkasnya.
export function shrink(path, part = null) {
    try {
        let full = GdkPixbuf.Pixbuf.new_from_file(path);
        if (part) {
            const x = Math.max(0, Math.min(full.width - 8, Math.round(part[0]))), y = Math.max(0, Math.min(full.height - 8, Math.round(part[1])));
            full = full.new_subpixbuf(x, y, Math.max(8, Math.min(full.width - x, Math.round(part[2]))), Math.max(8, Math.min(full.height - y, Math.round(part[3]))));
        }
        const scale = Math.min(part ? 3 : 1, WIDE / full.width, part ? WIDE / full.height : 1);
        const p = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, Math.round(full.width * scale), Math.round(full.height * scale)); // JPEG tidak mengenal tembus pandang
        p.fill(0xffffffff);
        full.composite(p, 0, 0, p.width, p.height, 0, 0, p.width / full.width, p.height / full.height, GdkPixbuf.InterpType.BILINEAR, 255);
        const [, bytes] = p.save_to_bufferv('jpeg', ['quality'], ['82']);
        return {type: 'image/jpeg', data: GLib.base64_encode(bytes), width: p.width, height: p.height, scale};
    } finally { GLib.unlink(path); }
}
