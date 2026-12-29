// Penyelidik: beberapa pertanyaan dikerjakan bersamaan oleh otak yang sama, masing-masing dengan percakapan sendiri dan hanya alat baca.
// Yang kembali ke percakapan utama hanya kesimpulannya, jadi isinya tidak penuh oleh berkas yang dibaca di jalan.
import {T} from './def.js';

export const MAY = new Set(['daftar_berkas', 'cari_teks', 'baca_berkas', 'baca_database', 'cari_web', 'baca_web', 'cari_skill', 'pakai_skill', 'cari_dokumen']);
const MOST = 4;

export const tools = ({scout}) => !scout ? [] : [
    T('selidiki', `Menyuruh sampai ${MOST} penyelidik bekerja bersamaan, masing-masing satu pertanyaan. Mereka hanya bisa membaca berkas di folder kerja dan web, tidak melihat percakapan ini, dan mengembalikan kesimpulannya saja. Pakai untuk menelusuri kode yang luas atau membandingkan beberapa sumber; jangan untuk hal yang selesai dengan satu atau dua kali baca.`,
        {pertanyaan: {type: 'array', description: `1 sampai ${MOST} pertanyaan yang tidak saling bergantung. Tulis lengkap beserta letak berkas atau alamat yang sudah diketahui`, items: {type: 'string'}}}),
];
const list = a => (Array.isArray(a.pertanyaan) ? a.pertanyaan : [a.pertanyaan]).filter(q => typeof q === 'string' && q.trim());
export const say = {selidiki: a => { const q = list(a); return q.length === 1 ? `Menyelidiki: ${q[0]}` : `Menyelidiki ${q.length} hal sekaligus`; }};
export const aim = {selidiki: a => `${list(a).length} pertanyaan`};
export const run = {
    async selidiki(args, ctx, {no, clip}) {
        const all = list(args);
        if (!all.length || all.length > MOST) return no(`"pertanyaan" harus berisi 1 sampai ${MOST} pertanyaan.`);
        const said = await Promise.all(all.map(q => ctx.scout(q.slice(0, 4000)).then(text => ({ok: !!text, text: text || 'Tidak ada jawaban.'}), e => { ctx.cancel?.set_error_if_cancelled(); return {ok: false, text: `Gagal: ${e.message}`}; })));
        return {ok: said.some(s => s.ok), text: clip(said.map((s, i) => `## ${all[i].replace(/\s+/g, ' ').slice(0, 200)}\n${s.text.slice(0, 9000)}`).join('\n\n'))};
    },
};
