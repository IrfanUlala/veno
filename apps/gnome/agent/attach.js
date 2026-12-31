// Lampiran pesan: gambar dikecilkan, dokumen diambil teksnya.
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';
import {run} from './run.js';

const WIDE = 1568, TEXT = 60000, LARGEST = 30e6;
export const MOST = 6;
// Pilihan di tombol lampiran.
export const KINDS = {
    gambar: {name: 'Gambar', about: 'Foto, tangkapan layar, atau ilustrasi', icon: 'image-x-generic-symbolic', ends: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'tif', 'tiff', 'svg', 'avif', 'heic']},
    dokumen: {name: 'Dokumen', about: 'PDF, teks, data, atau kode', icon: 'x-office-document-symbolic', ends: ['pdf', 'txt', 'md', 'csv', 'json', 'yaml', 'yml', 'toml', 'xml', 'html', 'css', 'js', 'ts', 'py', 'sh', 'sql', 'log', 'srt']},
};

// bytes: isi berkas gambarnya. Hasil: {type, data}
export function picture(bytes) {
    const l = new GdkPixbuf.PixbufLoader();
    try { l.write(bytes); } finally { l.close(); }
    const raw = l.get_pixbuf(), full = raw?.apply_embedded_orientation() ?? raw;
    if (!full) throw new Error('Gambarnya tidak bisa dibaca.');
    const scale = Math.min(1, WIDE / Math.max(full.width, full.height)), p = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, Math.max(1, Math.round(full.width * scale)), Math.max(1, Math.round(full.height * scale)));
    p.fill(0xffffffff);
    full.composite(p, 0, 0, p.width, p.height, 0, 0, p.width / full.width, p.height / full.height, GdkPixbuf.InterpType.BILINEAR, 255);
    const [, out] = p.save_to_bufferv('jpeg', ['quality'], ['88']);
    return {type: 'image/jpeg', data: GLib.base64_encode(out)};
}

// Hasil: {name, image} atau {name, text}
export async function read(path) {
    const name = GLib.path_get_basename(path), fail = why => { throw new Error(`${name}: ${why}`); };
    if (!GLib.file_test(path, GLib.FileTest.IS_REGULAR)) fail('bukan berkas biasa.');
    if (/\.pdf$/i.test(name)) {
        if (!GLib.find_program_in_path('pdftotext')) fail('pdftotext belum terpasang.');
        const t = (await run(['timeout', '30', 'pdftotext', '-layout', '--', path, '-'])).trim();
        return t ? {name, text: t.slice(0, TEXT) + (t.length > TEXT ? '\n… (dipotong)' : '')} : fail('tidak ada teksnya, mungkin hasil pindai.');
    }
    const b = GLib.file_get_contents(path)[1];
    if (b.length > LARGEST) fail('terlalu besar.');
    if (/\.(png|jpe?g|webp|gif|bmp|tiff?|svg|avif|heic)$/i.test(name)) try { return {name, image: picture(b)}; } catch { fail('gambarnya tidak bisa dibaca.'); }
    if (b.subarray(0, 8000).includes(0)) fail('jenis berkas ini belum bisa dilampirkan.');
    const t = new TextDecoder().decode(b);
    return {name, text: t.slice(0, TEXT) + (t.length > TEXT ? '\n… (dipotong)' : '')};
}

// Pesan beserta lampirannya. text: yang dikirim ke otak; show: yang tampil di percakapan.
export function pack(text, items) {
    const docs = items.filter(i => i.text !== undefined), images = items.filter(i => i.image).map(i => i.image);
    if (!items.length) return {text, show: null, images};
    return {images, show: `${text}\n\nLampiran: ${items.map(i => i.name).join(', ')}`.trim(),
        text: [text || 'Lihat lampiran ini.', images.length ? `(${images.length} gambar terlampir: ${items.filter(i => i.image).map(i => i.name).join(', ')})` : '', ...docs.map(d => `<lampiran nama="${d.name.replace(/["<>\n]/g, '')}">\n${d.text}\n</lampiran>`)].filter(Boolean).join('\n\n')};
}
// Dokumen di dalam pesan yang sudah terkirim, supaya pesannya bisa diubah. Gambarnya tidak pernah ikut tersimpan.
export const unpack = text => [...text.matchAll(/\n\n<lampiran nama="([^"\n]*)">\n([\s\S]*?)\n<\/lampiran>(?=\n\n<lampiran nama="|$)/g)].map(([, name, text]) => ({name, text}));
