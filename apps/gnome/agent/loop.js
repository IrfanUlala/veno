// Pengawas putaran kerja: rencana beserta buktinya, kegagalan yang berulang, dan gangguan sementara.
// Aturannya ditegakkan di sini; modelnya hanya diberi tahu.
import {sleep} from './run.js';

export const STATUS = ['belum', 'jalan', 'selesai', 'batal'];
const REFUSED = /^Pengguna menolak/;
// Alat yang hanya melihat. Keberhasilannya tidak mengubah keadaan, jadi tidak membuat langkah yang gagal layak diulang.
export const READ = /^(rencana|alat_lain|baca_berkas|daftar_berkas|cari_teks|cari_web|baca_web|daftar_jendela|cari_skill|pakai_skill|ingat|lupakan|lihat_latar|pakai_folder|selidiki|lihat_github|lihat_halaman|periksa_diri|lapor_kurang)$/;
// Alat yang hasilnya isi jendela. Bila yang terlihat itu-itu lagi, modelnya sedang berputar walau setiap langkahnya "berhasil".
const EYES = /^(lihat_jendela|gulir|tekan|perbesar|beruntun)$/, HANDS = /^(klik|ketik)$/, WARN = 2, HALT = 5;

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

// Berkas yang perlu dijalankan untuk tahu benar atau tidaknya, dan perintah yang memang menguji.
const CODE = /\.(py|js|mjs|cjs|jsx|ts|tsx|vue|svelte|rs|go|java|kt|c|h|cc|cpp|hpp|cs|rb|php|sh|lua|swift|scala|dart|ex|exs|zig|pl|sql)$/i;
const TESTS = /\b(unittest|pytest|tes(ts?)?|uji\w*|spec|check|clippy|lint|eslint|ruff|mypy|tsc|build|compile|vitest|jest|phpunit|rspec|tox|make|gradlew?|mvn)\b/i;
const QUICK = /\bassert/i; // pemeriksaan singkat buatan modelnya sendiri
// Keluaran tes yang gagal. Dibaca juga karena "tes | tail" selalu berkode keluar 0.
const BROKE = /^FAILED\b|^FAIL\b|^--- FAIL|^not ok \d|test result: FAILED|\b[1-9]\d* (failed|failing|failures?)\b|\b(failures|errors)=[1-9]/m;
// Hanya melihat-lihat; tidak membuktikan apa pun tentang kodenya.
const LOOKS = /^\s*(cd\s+\S+\s*(&&|;)\s*)?(ls|cat|git|grep|rg|find|head|tail|wc|echo|pwd|tree|diff|stat|file|mkdir|which|sed|awk|cp|mv|touch|rm)\b/;
const looking = cmd => cmd.split(/&&|\|\||;|\n/).every(p => !p.trim() || LOOKS.test(p) || /^\s*cd\s/.test(p));

// Gambar yang bisa dilihat lewat "baca_berkas", dan baris keluaran yang menyebut gambar baru saja dibuat.
export const PICTURE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MADE = /\b(saved?|wrote|written|rendered|created|generated|tersimpan|disimpan|dibuat)\b.*?([^\s"'`:]+\.(?:png|jpe?g|webp))\b/i;

const NONE = /\bno tests ran\b|\bcollected 0 items\b|\bRan 0 tests\b|\bno tests? (were )?found\b/i; // proyeknya memang tidak punya tes: bukan gagal, dan bukan bukti

export const prove = ({files, failed, unseen}) => `[Pemeriksaan otomatis Veno, bukan pesan pengguna] ${failed ? `Pemeriksaan terakhirmu masih gagal: ${failed}. Perbaiki lalu jalankan lagi. Bila memang tidak bisa diloloskan, katakan terus terang apa yang masih gagal dan kenapa.`
    : unseen ? `Gambar ini kamu buat tetapi belum kamu lihat: ${unseen.join(', ')}. Buka dengan "baca_berkas", lalu cocokkan dengan yang diminta: apakah benda yang disebut memang terlihat, dan tidak ada yang terpotong atau bertumpuk. Perbaiki yang tidak cocok, buat lagi, dan lihat lagi. Bila tidak bisa dilihat, katakan terus terang.`
    : `Kode ini kamu ubah tetapi belum pernah dijalankan sesudahnya: ${files.join(', ')}. Jalankan sekarang tes yang terkait dengan berkas itu saja; bila tidak ada, jalankan pemeriksaan singkat yang mencoba kasus biasa dan kasus batas. Perbaiki yang gagal. Bila tidak bisa diperiksa, katakan terus terang.`} Setelah itu tulis ringkasan untuk pengguna, tanpa menyebut pemeriksaan otomatis ini.`;

const CIRCLING = 'Tidak dijalankan: kamu berputar-putar melihat layar yang sama tanpa hasil baru. Berhenti melihat layar. Laporkan temuanmu sejauh ini, atau pakai alat yang lain.';
export const SUM_UP = '[Pemeriksaan otomatis Veno, bukan pesan pengguna] Kamu berputar-putar tanpa hasil baru. Jangan memanggil alat lagi. Tulis laporan untuk pengguna sekarang: apa yang sudah kamu temukan, apa yang belum bisa diperiksa, dan kenapa. Jangan menyebut pemeriksaan otomatis ini.';

// Mengingat kegagalan selama satu giliran.
export class Guard {
    constructor() { this.reset(); this.worked = false; this.last = null; this.dirty = new Set(); this.unseen = new Set(); this.check = null; this.most = 0; this.turned = false; this.dizzy = false; }
    // Pesan baru dari pengguna bisa mengubah keputusannya.
    reset() { this.failed = new Map(); this.refused = new Set(); this.streak = new Map(); this._fresh(); }
    _fresh() { this.views = new Set(); this.rounds = 0; this.blocked = 0; }

    // Hasil: alasan langkah ini tidak dijalankan, atau null.
    before(name, args) {
        const key = `${name} ${JSON.stringify(args)}`;
        if (this.refused.has(key)) return 'Pengguna sudah menolak langkah yang persis sama ini. Jangan diulang; tanyakan maunya apa.';
        if ((this.failed.get(key) ?? 0) >= 2) return 'Tidak dijalankan: langkah yang persis sama sudah gagal dua kali tanpa ada yang berubah. Susun ulang rencananya dengan cara lain, atau laporkan apa yang menghalangi.';
        if (this.rounds >= HALT && EYES.test(name) && !(args?.tunggu > 0)) { this.blocked++; return CIRCLING; }
        return null;
    }
    // circled: sempat berputar di layar yang sama. lost: tetap memaksa walau sudah dihentikan.
    get circled() { return this.dizzy; }
    get lost() { return this.blocked >= 3; }
    // Hasil: peringatan bila layar yang persis sama sudah berkali-kali dilihat, atau kosong. Menunggu dengan "tunggu" tidak dihitung.
    _circle(name, args, r) {
        const eyes = EYES.test(name), at = r.text?.indexOf('Jendela #') ?? -1;
        if (!eyes && !HANDS.test(name)) { if (!READ.test(name) && !(name === 'jalankan' && looking(args.perintah ?? ''))) this._fresh(); return ''; }
        if (args?.tunggu > 0) return '';
        const key = at < 0 ? null : `${!!r.image} ${r.text.slice(at)}`, old = this.views.has(key);
        if (key) this.views.add(key);
        if (!old) { if (!eyes) { this.rounds = 0; this.blocked = 0; } return ''; }
        if (!eyes || ++this.rounds < WARN) return '';
        this.dizzy = true;
        return `\n(Layar ini sudah pernah kamu lihat persis sama, ${this.rounds} kali berulang. Jangan mengulang dari awal. Tulis sekarang apa yang sudah kamu temukan, lalu ganti cara atau selesaikan. Bila alatnya memang kurang, catat dengan "lapor_kurang".)`;
    }

    // Hasil: teks untuk modelnya, dengan peringatan bila alat yang sama terus gagal.
    after(name, args, r) {
        const key = `${name} ${JSON.stringify(args)}`;
        if (name !== 'rencana') this.last = r;
        this._track(name, args, r);
        if (r.ok) {
            if (name !== 'rencana') this.worked = true;
            this.streak.delete(name);
            if (!READ.test(name)) this.failed.clear();
            return r.text + this._circle(name, args, r);
        }
        if (REFUSED.test(r.text)) { this.refused.add(key); return r.text; }
        this.failed.set(key, (this.failed.get(key) ?? 0) + 1);
        if (r.code !== undefined) return r.text; // perintahnya berjalan; hasilnya saja yang bukan nol, misalnya tes yang belum lolos
        const n = (this.streak.get(name) ?? 0) + 1;
        this.streak.set(name, n);
        this.most = Math.max(this.most, n);
        return n % 3 ? r.text : `${r.text}\n(Alat ini sudah gagal ${n} kali berturut-turut. Pakai cara lain, atau berhenti dan laporkan penyebabnya.)`;
    }

    // Kode yang berubah, dan pemeriksaan terakhir yang memang dijalankan. refused: pengguna menolak menjalankannya, jadi tidak ditagih lagi.
    _track(name, args, r) {
        if (r.ok && /^(tulis|ubah)_berkas$/.test(name) && CODE.test(args.letak ?? '')) this.dirty.add(args.letak);
        if (r.ok && name === 'buang_berkas') this.dirty.delete(args.letak);
        if (name === 'baca_berkas' && PICTURE.test(args.letak ?? '')) this.unseen.clear(); // cukup satu contoh; yang tidak bisa dilihat juga tidak ditagih lagi
        if (name === 'jalankan' && r.code === 0 && !looking(args.perintah ?? '')) for (const l of (r.text ?? '').split('\n')) { const m = MADE.exec(l); if (m) this.unseen.add(m[2]); }
        if (name !== 'jalankan' || r.code === undefined || looking(args.perintah ?? '') || NONE.test(r.text ?? '')) return;
        const cmd = args.perintah, suite = TESTS.test(cmd), ok = r.code === 0 && !(suite && BROKE.test(r.text ?? '')), was = this.check;
        // Tes proyek yang gagal hanya bisa ditutup oleh tes proyek juga, atau perintah yang sama persis.
        if (suite || cmd === was?.cmd || QUICK.test(cmd) && !(was?.suite && !was.ok)) { if (was && !was.ok && ok) this.turned = true; this.check = {cmd, ok, suite}; }
        if (r.code === 0 || suite) this.dirty.clear();
    }
    // Yang masih harus dibuktikan sebelum boleh berhenti, atau null.
    owed(answer = '') {
        if (this.check && !this.check.ok && !FAILED.test(answer) && !ADMITS.test(answer) && !asks(answer)) return {failed: this.check.cmd.replace(/\s+/g, ' ').slice(0, 200)};
        if (this.dirty.size && ![...this.refused].some(k => k.startsWith('jalankan '))) return {files: [...this.dirty].slice(0, 8)};
        return this.unseen.size ? {unseen: [...this.unseen].slice(-6)} : null;
    }
    // Modelnya tampak macet: patut ditawari model lain.
    get stuck() { return this.dizzy || this.most >= 3 || !!this.check && !this.check.ok; }

    // selesai: semua langkah berbukti dan aksi terakhirnya berhasil. sebagian: ada yang dibatalkan, ditolak, atau tertinggal.
    // bertanya: berhenti untuk menunggu jawaban pengguna.
    verdict(plan, answer = '') {
        const broken = !!this.check && !this.check.ok;
        if (!broken && plan?.every(s => s.status === 'selesai')) return 'selesai';
        if (asks(answer)) return 'bertanya';
        if (broken) return 'sebagian';
        return plan || this.last && (!this.last.ok || MORE.test(answer) || FAILED.test(answer)) ? 'sebagian' : 'selesai';
    }
}

// Jawaban yang dibuka dengan ketidakberhasilan, walau alat terakhirnya sendiri berhasil dijalankan.
const ADMITS = /\b(masih|tetap)\s+gagal\b|\b(tidak|belum)\s+(bisa|dapat|mungkin|lolos)\b|bertentangan|still fail/i;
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
export const short = n => n < 1000 ? `${n}` : n < 1e6 ? `${(n / 1000).toFixed(n < 1e4 ? 1 : 0).replace('.', ',')} rb` : `${(n / 1e6).toFixed(1).replace('.', ',')} jt`;
export const useText = u => u?.masuk || u?.keluar ? `${short(u.masuk ?? 0)} token masuk${u.cache ? ` (${short(u.cache)} dari cache)` : ''}, ${short(u.keluar ?? 0)} keluar` : '';
