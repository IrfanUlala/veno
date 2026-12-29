// Pengawas putaran kerja: rencana beserta buktinya, kegagalan yang berulang, dan gangguan sementara.
// Aturannya ditegakkan di sini; modelnya hanya diberi tahu.
import {sleep} from './run.js';

export const STATUS = ['belum', 'jalan', 'selesai', 'batal'];
const REFUSED = /^Pengguna menolak/;
// Alat yang hanya melihat. Keberhasilannya tidak mengubah keadaan, jadi tidak membuat langkah yang gagal layak diulang.
export const READ = /^(rencana|baca_berkas|daftar_berkas|cari_teks|cari_web|baca_web|daftar_jendela|cari_skill|pakai_skill|ingat|lupakan|lihat_latar|selidiki|lihat_github)$/;

export const open = plan => (plan ?? []).filter(s => s.status === 'belum' || s.status === 'jalan');
export const planText = plan => plan.map((s, i) => `${i + 1}. [${s.status}] ${s.isi}${s.bukti ? ` (${s.status === 'batal' ? 'alasan' : 'bukti'}: ${s.bukti})` : ''}`).join('\n');

// Pemeriksaan daftar langkah dari model. worked: sudah ada alat yang berhasil di giliran ini. Hasil: {plan} atau {why}.
// strict: rencananya dibuat di giliran ini, jadi langkahnya tidak boleh hilang diam-diam.
export function checkPlan(raw, old, {worked = false, strict = false} = {}) {
    let list = raw;
    if (typeof list === 'string') try { list = JSON.parse(list); } catch { /* ditolak di bawah */ }
    if (!Array.isArray(list) || !list.length || list.length > 7) return {why: '"langkah" harus daftar berisi 1 sampai 7 langkah.'};
    const plan = list.map(s => ({isi: String(s?.isi ?? '').replace(/\s+/g, ' ').trim().slice(0, 160), status: s?.status ?? 'belum', bukti: String(s?.bukti ?? '').replace(/\s+/g, ' ').trim().slice(0, 240)}));
    if (plan.some(s => !s.isi || !STATUS.includes(s.status))) return {why: `Setiap langkah perlu "isi", dan "status" salah satu dari: ${STATUS.join(', ')}.`};
    const was = new Set((old ?? []).filter(s => s.status === 'selesai').map(s => s.isi));
    for (const [i, s] of plan.entries()) {
        if (s.status === 'batal' && !s.bukti) return {why: `Langkah ${i + 1} dibatalkan tanpa alasan. Tulis alasannya di "bukti".`};
        if (s.status !== 'selesai' || was.has(s.isi)) continue;
        if (!s.bukti) return {why: `Langkah ${i + 1} belum punya bukti. Periksa hasilnya dulu, lalu tulis apa yang kamu lihat di "bukti".`};
        if (!worked) return {why: `Langkah ${i + 1} belum bisa selesai: belum ada alat yang berhasil dijalankan di giliran ini.`};
    }
    const lost = strict ? open(old).filter(s => !plan.some(q => q.isi === s.isi)) : [];
    if (lost.length) return {why: `Langkah ini hilang dari daftar: ${lost.map(s => `"${s.isi}"`).join(', ')}. Cantumkan lagi dengan kalimat yang sama, atau tandai "batal" beserta alasannya.`};
    return {plan};
}

// Pertanyaan di bagian akhir jawaban. Kode dan alamat web tidak dihitung.
export const asks = text => /\?(\s|$|[*_)"”])/.test(text.replace(/```[\s\S]*?(```|$)|`[^`]*`|https?:\S+/g, '').trim().slice(-400));

// Menyebut pekerjaan berikutnya lalu berhenti: tanda giliran yang putus sebelum waktunya. Salah duga hanya berbiaya satu putaran.
export const trails = text => /\b(berikutnya|selanjutnya|lanjut ke|(saya|aku|kita) (akan|lanjutkan)|sekarang (saya|aku|kita)|next|i'?ll|i will|let me)\b/i.test(text.replace(/```[\s\S]*?(```|$)/g, '').trim().slice(-300));
const MORE = /\b(ketik|tulis|balas|kirim|bilang|say|type|reply)\s+["“'*`]*(lanjut|continue)/i; // modelnya sendiri mengaku masih ada sisa
export const PUSH_ON = '[Pemeriksaan otomatis Veno, bukan pesan pengguna] Jawabanmu menyebut pekerjaan berikutnya, tetapi giliranmu berakhir. Bila itu masih bagian dari permintaan pengguna, kerjakan sekarang sampai tuntas. Bila semuanya memang sudah selesai, cukup tutup dengan laporan singkat.';

// Mengingat kegagalan selama satu giliran.
export class Guard {
    constructor() { this.reset(); this.worked = false; this.last = null; }
    // Pesan baru dari pengguna bisa mengubah keputusannya.
    reset() { this.failed = new Map(); this.refused = new Set(); this.streak = new Map(); }

    // Hasil: alasan langkah ini tidak dijalankan, atau null.
    before(name, args) {
        const key = `${name} ${JSON.stringify(args)}`;
        if (this.refused.has(key)) return 'Pengguna sudah menolak langkah yang persis sama ini. Jangan diulang; tanyakan maunya apa.';
        if ((this.failed.get(key) ?? 0) >= 2) return 'Tidak dijalankan: langkah yang persis sama sudah gagal dua kali tanpa ada yang berubah. Susun ulang rencananya dengan cara lain, atau laporkan apa yang menghalangi.';
        return null;
    }

    // Hasil: teks untuk modelnya, dengan peringatan bila alat yang sama terus gagal.
    after(name, args, r) {
        const key = `${name} ${JSON.stringify(args)}`;
        if (name !== 'rencana') this.last = r;
        if (r.ok) {
            if (name !== 'rencana') this.worked = true;
            this.streak.delete(name);
            if (!READ.test(name)) this.failed.clear();
            return r.text;
        }
        if (REFUSED.test(r.text)) { this.refused.add(key); return r.text; }
        this.failed.set(key, (this.failed.get(key) ?? 0) + 1);
        if (r.code !== undefined) return r.text; // perintahnya berjalan; hasilnya saja yang bukan nol, misalnya tes yang belum lolos
        const n = (this.streak.get(name) ?? 0) + 1;
        this.streak.set(name, n);
        return n % 3 ? r.text : `${r.text}\n(Alat ini sudah gagal ${n} kali berturut-turut. Pakai cara lain, atau berhenti dan laporkan penyebabnya.)`;
    }

    // selesai: semua langkah berbukti dan aksi terakhirnya berhasil. sebagian: ada yang dibatalkan, ditolak, atau tertinggal.
    // bertanya: berhenti untuk menunggu jawaban pengguna.
    verdict(plan, answer = '') {
        if (plan?.every(s => s.status === 'selesai')) return 'selesai';
        if (asks(answer)) return 'bertanya';
        return plan || this.last && (!this.last.ok || MORE.test(answer) || FAILED.test(answer)) ? 'sebagian' : 'selesai';
    }
}

// Jawaban yang dibuka dengan ketidakberhasilan, walau alat terakhirnya sendiri berhasil dijalankan.
const FAILED = /^\W*(maaf\W+)?((saya|aku|kita|veno)\s+)?(tidak|belum)\s+(bisa|dapat|berhasil|menemukan)\b/i;

export const nudge = plan => `[Pemeriksaan otomatis Veno, bukan pesan pengguna] Langkah ini belum ditandai selesai:\n${open(plan).map(s => `- ${s.isi}`).join('\n')}\nLanjutkan sekarang bila masih bisa. Bila sudah beres, tandai lewat "rencana" beserta buktinya; bila tidak bisa, tandai "batal" beserta alasannya. Lalu tutup dengan laporan jujur: apa yang selesai dan apa yang belum.`;

// Menjalankan ulang permintaan ke penyedia yang terganggu sebentar. Aman diulang karena alat baru dijalankan setelah jawabannya utuh.
export async function again(work, {can, waits, tell, cancel}) {
    for (let i = 0; ; i++) {
        try { return await work(); } catch (e) {
            if (cancel?.is_cancelled() || i >= waits.length || !can(e)) throw e;
            const ms = Math.min(30000, Math.max(waits[i], (e.after ?? 0) * 1000));
            tell?.(Math.ceil(ms / 1000));
            for (let left = ms; left > 0 && !cancel?.is_cancelled(); left -= 100) await sleep(Math.min(100, left));
            cancel?.set_error_if_cancelled();
        }
    }
}

export const addUse = (sum, u) => { if (u) for (const k of ['masuk', 'cache', 'keluar', 'usd']) if (u[k]) sum[k] = (sum[k] ?? 0) + u[k]; return sum; };
const short = n => n < 1000 ? `${n}` : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0).replace('.', ',')} rb` : `${(n / 1e6).toFixed(1).replace('.', ',')} jt`;
export const useText = u => u?.masuk || u?.keluar ? `${short(u.masuk ?? 0)} token masuk${u.cache ? ` (${short(u.cache)} dari cache)` : ''}, ${short(u.keluar ?? 0)} keluar` : '';
