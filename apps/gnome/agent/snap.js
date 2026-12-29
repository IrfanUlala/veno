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
// Mengembalikan yang berubah di antara dua potret; berkas baru masuk Sampah. hanya: sebagian berkas saja. paksa: juga bila sudah berubah lagi setelahnya.
// Hasil: {balik, sisa (tidak bisa disentuh), bentrok: [{nama, beda}] (sudah berubah lagi), sebelum, sesudah}. Dari sebelum dan sesudah pengembaliannya bisa dibatalkan.
export const back = (base, folder, dari, ke, {hanya = null, paksa = []} = {}) => ask(base, folder, {aksi: 'balik', dari, ke, hanya, paksa});

// Salinan terpisah untuk tugas kedua di folder yang sama.
const COPIES = () => `${GLib.get_user_cache_dir()}/veno-salinan`;
export const isCopy = path => path.startsWith(`${COPIES()}/`) && /^[\w-]+$/.test(path.slice(COPIES().length + 1).split('/')[0]);
export async function copy(base, folder) {
    const at = `${COPIES()}/${GLib.uuid_string_random().slice(0, 8)}/${GLib.path_get_basename(folder)}`;
    return {folder: at, asal: folder, dari: (await ask(base, folder, {aksi: 'salin', salinan: at}, 300)).id};
}
// Hasil: {masuk, tabrak, sisa, dari, ke}
export const merge = (base, copied) => ask(base, copied.asal, {aksi: 'gabung', dari: copied.dari, salinan: copied.folder, lewati: copied.sisa ?? []}, 120);
// Hanya salinan buatan sendiri yang bisa dibuang.
export const drop = path => { const dir = GLib.path_get_dirname(path); if (isCopy(path) && dir !== COPIES() && dir.startsWith(`${COPIES()}/`)) Gio.Subprocess.new(['rm', '-rf', '--', dir], 0); };
