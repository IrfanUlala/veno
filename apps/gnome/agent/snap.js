// Perubahan berkas selama satu pesan: dipotret sebelum dan sesudahnya, termasuk yang diubah lewat perintah terminal.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);

async function ask(base, folder, more, secs = 40) {
    const gudang = `${base}/${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, folder, -1).slice(0, 24)}`;
    const p = Gio.Subprocess.new(['timeout', String(secs), 'python3', '-I', `${HERE}/snap.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const [out] = await p.communicate_utf8_async(JSON.stringify({folder, gudang, ...more}), null);
    let r;
    try { r = JSON.parse(out); } catch { throw new Error('potretnya terlalu lama atau gagal'); }
    if (r.salah) throw new Error(r.salah);
    return r;
}
export const able = () => !!GLib.find_program_in_path('git');
// Hasil: tanda potretnya.
export const take = async (base, folder) => (await ask(base, folder, {aksi: 'foto'})).id;
// Hasil: {dari, ke, berkas: [{nama, jenis, tambah, kurang, beda}], lebih}. ke kosong: keadaan sekarang.
export const diff = async (base, folder, dari, ke = null) => ({dari, ...await ask(base, folder, {aksi: 'beda', dari, ke})});
// Mengembalikan semua yang berubah di antara dua potret. Yang sudah berubah lagi setelahnya dibiarkan dan disebut di "sisa"; berkas baru masuk Sampah.
export const back = (base, folder, dari, ke) => ask(base, folder, {aksi: 'balik', dari, ke});
