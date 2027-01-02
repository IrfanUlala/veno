// Pengawas putaran kerja: rencana beserta buktinya, kegagalan yang berulang, dan gangguan sementara.
// Aturannya ditegakkan di sini; modelnya hanya diberi tahu.
import {sleep} from './run.js';

export const STATUS = ['belum', 'jalan', 'selesai', 'batal'];
const REFUSED = /^Pengguna menolak/;
// Alat yang hanya melihat. Keberhasilannya tidak mengubah keadaan, jadi tidak membuat langkah yang gagal layak diulang.
export const READ = /^(rencana|alat_lain|baca_berkas|daftar_berkas|cari_teks|cari_web|baca_web|daftar_jendela|cari_skill|pakai_skill|ingat|lupakan|lihat_latar|pakai_folder|selidiki|lihat_github|lihat_halaman|lihat_gerak|tampilkan_gambar|periksa_diri|lapor_kurang)$/;
// Alat yang hasilnya isi jendela. Bila yang terlihat itu-itu lagi, modelnya sedang berputar walau setiap langkahnya "berhasil".
const EYES = /^(lihat_jendela|gulir|tekan|perbesar|beruntun)$/, HANDS = /^(klik|ketik)$/, WARN = 2, HALT = 5;

export const open = plan => (plan ?? []).filter(s => s.status === 'belum' || s.status === 'jalan');
export const planText = plan => plan.map((s, i) => `${i + 1}. [${s.status}] ${s.isi}${s.bukti ? ` (${s.status === 'batal' ? 'alasan' : 'bukti'}: ${s.bukti})` : ''}`).join('\n');

// Langkah yang hasilnya berkas, bukan bacaan atau laporan.
const BUILD = /^(buat|bikin|tambah(kan)?|ubah|perbaiki|pasang|tulis|ganti|hapus|implementasi(kan)?|terapkan|rapikan|pindah(kan)?|sambungkan|create|add|implement|fix|write|update)\b/i, WORDS = /\b(laporan|ringkasan|rangkuman|daftar|rencana|usulan|penjelasan|analisis|report|summary|plan)\b/i;
const makes = s => BUILD.test(s.isi) && !WORDS.test(s.isi);
// Memperbaiki kode, bukan memperbaiki tesnya.
const mends = s => /^(perbaiki|fix)\b(?!\s+(\S+\s+)?(tes|test|uji)\w*\b)/i.test(s.isi) && makes(s);
export const building = plan => open(plan).some(makes);
// Berkas yang disebut sebagai bukti, hanya yang ditulis beserta foldernya. Alamat web dan /tmp (selalu dikosongkan) tidak dihitung.
const GONE = /\b(hapus|dihapus|buang|dibuang|pindah\w*|dipindah\w*|ganti nama|tidak ada|belum ada|removed?|deleted?|renamed?)\b/i;
const named = text => (text.replace(/https?:\S+/g, ' ').match(/(?:~\/|\.{1,2}\/|\/)?(?:[\w.@()[\]-]+\/)+[\w.@()[\]-]*\.[a-z][a-z0-9]{0,5}\b/gi) ?? []).filter(p => !p.startsWith('/tmp/') && !/^[^/.][^/]*\.\w+\//.test(p));
const missing = (s, there) => GONE.test(`${s.isi} ${s.bukti}`) ? [] : named(s.bukti).filter(p => !there(p));
// Rencana lama yang mengaku selesai padahal berkasnya tidak ada: dibuka lagi, supaya pesan berikutnya tidak melanjutkan dari hal yang tidak pernah terjadi.
export const doubt = (plan, there) => plan?.map(s => s.status === 'selesai' && missing(s, there).length ? {...s, status: 'belum', bukti: ''} : s) ?? null;

// Pemeriksaan daftar langkah dari model. worked: sudah ada alat yang berhasil di giliran ini. Hasil: {plan} atau {why}.
// wrote: sudah ada yang diubah. there(letak): berkasnya ada atau tidak.
// suites: yang berubah hanya berkas tes.
// strict: rencananya dibuat di giliran ini, jadi langkahnya tidak boleh hilang diam-diam.
export function checkPlan(raw, old, {worked = false, strict = false, wrote = true, suites = false, there = () => true} = {}) {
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
        const lack = missing(s, there);
        if (lack.length) return {why: `Langkah ${i + 1} belum selesai: ${lack.join(', ')} tidak ada. Buat dulu berkasnya dengan "tulis_berkas", atau tulis letaknya lengkap dari folder kerja bila salah sebut.`};
        if (!wrote && makes(s)) return {why: `Langkah ${i + 1} belum selesai: belum ada satu berkas pun yang kamu ubah. Kerjakan dulu, baru tandai selesai.`};
        if (suites && mends(s)) return {why: `Langkah ${i + 1} belum selesai: yang berubah hanya berkas tes, kodenya belum diperbaiki. Perbaiki kodenya, atau bila ternyata bukan bug, tandai "batal" dan jelaskan penyebabnya kepada pengguna.`};
    }
    const lost = strict ? open(old).filter(s => !plan.some(q => q.isi === s.isi)) : [];
    if (lost.length) return {why: `Langkah ini hilang dari daftar: ${lost.map(s => `"${s.isi}"`).join(', ')}. Cantumkan lagi dengan kalimat yang sama, atau tandai "batal" beserta alasannya.`};
    return {plan};
}

// Pertanyaan di bagian akhir jawaban. Kode dan alamat web tidak dihitung.
export const asks = text => /\?(\s|$|[*_)"”])/.test(text.replace(/```[\s\S]*?(```|$)|`[^`]*`|https?:\S+/g, '').trim().slice(-400));

// Menyebut pekerjaan berikutnya lalu berhenti: tanda giliran yang putus sebelum waktunya. Salah duga hanya berbiaya satu putaran.
export const trails = text => /\b(berikutnya(?!\()|selanjutnya|lanjut ke|(saya|aku|kita) (akan|lanjutkan)|sekarang (saya|aku|kita)|next(?!\.?js|[-/.]\w|\s+(dev|build|start|lint)\b)|i'?ll|i will|let me)\b/i.test(text.replace(/```[\s\S]*?(```|$)|`[^`]*`/g, '').trim().slice(-300));
const MORE = /\b(ketik|tulis|balas|kirim|bilang|say|type|reply)\s+["“'*`]*(lanjut|continue)/i; // modelnya sendiri mengaku masih ada sisa
export const PUSH_ON = '[Pemeriksaan otomatis Veno, bukan pesan pengguna] Jawabanmu menyebut pekerjaan berikutnya, tetapi giliranmu berakhir. Bila itu masih bagian dari permintaan pengguna, kerjakan sekarang sampai tuntas. Bila semuanya memang sudah selesai, cukup tutup dengan laporan singkat.';

// Berkas yang perlu dijalankan untuk tahu benar atau tidaknya, dan perintah yang memang menguji.
const CODE = /\.(py|js|mjs|cjs|jsx|ts|tsx|vue|svelte|rs|go|java|kt|c|h|cc|cpp|hpp|cs|rb|php|sh|lua|swift|scala|dart|ex|exs|zig|pl|sql)$/i;
const TESTS = /\b(unittest|pytest|tes(ts?)?|uji\w*|spec|check|clippy|lint|eslint|ruff|mypy|tsc|build|compile|vitest|jest|phpunit|rspec|tox|make|gradlew?|mvn)\b/i;
// Tanpa isi skripnya dan tanpa git: kata "check" atau "test" di sana bukan tes proyek.
const bare = cmd => cmd.replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?(\n\2\b|$)/g, ' ').replace(/\b(python3?|node)\s+-[ce]\s+("(\\.|[^"\\])*"|'[^']*')/g, ' ').replace(/\bgit\s[^&|;\n]*/g, ' ');
const QUICK = /\bassert/i; // pemeriksaan singkat buatan modelnya sendiri
// Keluaran tes yang gagal. Dibaca juga karena "tes | tail" selalu berkode keluar 0.
const BROKE = /^FAILED\b|^FAIL\b|^--- FAIL|^not ok \d|test result: FAILED|\b[1-9]\d* (failed|failing|failures?)\b|\b(failures|errors)=[1-9]/m;
// Hanya melihat-lihat; tidak membuktikan apa pun tentang kodenya.
const LOOKS = /^\s*(cd\s+\S+\s*(&&|;)\s*)?(ls|cat|git|grep|rg|find|head|tail|wc|echo|pwd|tree|diff|stat|file|mkdir|which|sed|awk|cp|mv|touch|rm)\b/;
const looking = cmd => cmd.split(/&&|\|\||;|\n/).every(p => !p.trim() || LOOKS.test(p) || /^\s*cd\s/.test(p));

// Sama, tetapi perintah yang menulis berkas tidak dianggap melihat-lihat.
const WRITES = />|\btee\b|\b(sed|perl)\s+(-\w+\s+)*-\w*i|\b(cp|mv|touch|mkdir|rm)\s|\bgit\s+(add|commit|checkout|switch|restore|merge|rebase|apply|stash|rm|mv|reset|revert|cherry-pick|init|clone|pull)\b/;
const plain = cmd => cmd.replace(/\\["']/g, '').replace(/"[^"]*"|'[^']*'/g, 'x').replace(/\d?>{1,2}\s*(&\d|\/dev\/null)/g, '');
const browsing = cmd => { const q = plain(cmd); return looking(q) && !WRITES.test(q); };
// Perintah yang tidak menjalankan kodenya sama sekali, jadi tidak membuktikan apa pun: melihat, menulis berkas, memasang paket. Isi heredoc dan tanda kutip tidak ikut dibaca.
const INERT = /^\s*(chmod|sleep|true|export|source|xargs|sort|uniq|tr|cut|jq|less|tee|ln|(npm|pnpm|yarn|bun)\s+(i|ci|install|add)|(python3?\s+-m\s+)?pip3?\s+install)\b/;
const unfed = cmd => cmd.replace(/(?<!<)<<-?\s*(['"]?)(\w+)\1([^\n]*)[\s\S]*?(\n\2\b|$)/g, ' $3 ');
const inert = cmd => plain(unfed(cmd)).split(/&&|\|\|?|;|\n/).every(p => !p.trim() || LOOKS.test(p) || INERT.test(p) || /^\s*cd\s/.test(p));
// Berkas kode yang ditulis lewat terminal: tujuan ">" dan "tee", serta yang disunting dengan "sed -i".
const typed = cmd => { const q = unfed(cmd); return [...[...q.matchAll(/(?:>|\btee\s+(?:-a\s+)?)\s*["']?([\w./~@-]+)/g)].map(m => m[1]), ...[...plain(q).matchAll(/\b(?:sed|perl)\s+(?:-\w+\s+)*-\w*i[^&|;\n]*/g)].flatMap(m => m[0].split(/\s+/))].filter(f => CODE.test(f) && !f.startsWith('/tmp/')); };
const IDLE = 8, FULL = 15; // putaran membaca berturut-turut tanpa mengubah atau menjalankan apa pun: diperingatkan, lalu ditahan
const STILL = /_latar$|^(buka|lihat|fokus|pindah_workspace|tubuh)/; // berbuat sesuatu, tetapi tidak menghasilkan berkas
const FREE = /^(rencana|alat_lain|ingat|lupakan|lapor_kurang)$/;

// Perintah yang mengerjakan video atau animasi. Dibaca juga dari keluarannya, karena "npm run studio" tidak menyebut alatnya.
const FILMING = /\b(remotion|hyperframes|manim|motion-canvas)\b|\b(render\w*|saved?|wrote|created|tersimpan)\b.*\.(mp4|webm|mov)\b/i;

// Rancangan yang baru saja disetujui: jawaban terakhir yang menawarkan sesuatu, dibalas dengan persetujuan singkat. Hasil: isinya, atau kosong.
const AGREE = /\b(ok|oke|okay|setuju|sip|siap|gas|lanjut(kan)?|kerjakan|buat(kan)?|ya|iya|boleh|mantap|cocok|pilih|yes|yep|agreed?|approved?|go|follow|pick|create|do it)\b/i, REFUSE = /^\W*(jangan|tidak|nggak|enggak|gak|batal|no|nope|don'?t|cancel)\b/i;
export function agreed(messages, text, room = 4000) {
    const offer = messages.findLast(m => m.role === 'assistant' && m.text)?.text ?? '';
    return offer.length >= 600 && asks(offer) && text.length <= 300 && AGREE.test(text) && !REFUSE.test(text) ? offer.slice(0, room) : '';
}

// Gambar yang bisa dilihat lewat "baca_berkas", dan baris keluaran yang menyebut gambar baru saja dibuat.
export const PICTURE = /\.(png|jpe?g|webp|gif|bmp)$/i;
const MADE = /\b(saved?|wrote|written|rendered|created|generated|tersimpan|disimpan|dibuat)\b.*?([^\s"'`:]+\.(?:png|jpe?g|webp))\b/i;

const NONE = /\bno tests ran\b|\bcollected 0 items\b|\bRan 0 tests\b|\bno tests? (were )?found\b|No module named ['\"]?(pytest|ruff|mypy|tox|nose)\b|\b(pytest|ruff|mypy|tox|eslint|vitest|jest|tsc|phpunit|rspec): (command )?not found/i; // proyeknya memang tidak punya tes: bukan gagal, dan bukan bukti

const PAGE = /\.(tsx|jsx|vue|svelte|astro|html?|css|scss)$/i, LARGE = 1500; // perubahan tampilan sebesar ini harus dilihat dulu
// Berkas tes, menurut namanya. Tes yang hanya terbukti lolos bisa saja tidak menguji apa-apa.
const SUITE = /(^|\/)(tests?|__tests__|spec)\/|(^|\/)test_[^/]*$|[._-](test|tests|spec)\.\w+$/i;
const draft = text => `Rancangan yang disetujui pengguna ada di bawah. Cocokkan butir demi butir: kalimat pembuka, urutan, angka, dan setiap janjinya. Yang berbeda tanpa diminta pengguna dikembalikan seperti rancangannya; bila memang harus berbeda, sebutkan bedanya dan sebabnya di laporanmu.\n<rancangan>\n${text}\n</rancangan>\n`;
const MATCH = 'untuk setiap aturan, jalankan satu contoh yang sengaja menyulitkan aturan itu (di tengah dan bukan hanya di ujung, ganda, kosong, tepat di batas, digabung dengan aturan lain), lalu bandingkan hasilnya dengan bunyi aturannya, bukan dengan dugaanmu. Kerjakan semuanya dalam satu perintah, dan perbaiki yang tidak cocok.';
const BREAK = 'satu perintah "jalankan" berisi skrip pendek: salin foldernya ke folder sementara, lalu di salinan itu rusak kode yang diuji satu hal setiap kali. Setiap batas digeser satu ke atas dan satu ke bawah, dan setiap syarat dibuang satu per satu. Jalankan tesnya untuk tiap kerusakan, kembalikan, dan cetak kerusakan yang tesnya masih lolos. Tambahkan tes untuk yang masih lolos itu. Berkas aslinya jangan dirusak.';
// Tanda di keluaran perintah bahwa pemeriksaan di atas sudah dijalankan, supaya tidak ditagih lagi di putaran tersendiri.
const MATCHED = /^VENO-COCOK [1-9]\d*\s*$/m, BROKEN = /^VENO-RUSAK [1-9]\d*\s*$/m;
const TESTING = /\b(tulis|buat|tambah|lengkapi|write|add|create)(kan|lah)?\s+([\w-]+\s+){0,2}(tes|tests?|unit\s?tests?|uji)\b/i;
// Pemeriksaan yang nanti ditagih, diberitahukan sejak pesan pertama supaya dikerjakan sebelum menutup. Yang tidak mengerjakannya tetap ditagih lewat prove().
// Isi dokumennya tidak ikut: itu data, dan tidak boleh terbaca sebagai pesan pengguna.
export const ahead = (specs, text) => {
    const said = specs.length ? `Bila kamu menulis kode yang mengikuti ${specs.map(d => d.name).join(' dan ')}, cocokkan kodenya dengan dokumen itu sebelum menutup: ${MATCH} Setelah semuanya cocok, perintah itu juga mencetak satu baris "VENO-COCOK <jumlah aturan yang dicoba>".`
        : TESTING.test(text) ? `Bila yang kamu tulis hanya tes, buktikan sebelum menutup bahwa tesnya bisa gagal, dengan ${BREAK} Di akhir, perintah itu juga mencetak satu baris "VENO-RUSAK <jumlah kerusakan yang dicoba>".` : '';
    return said && `[Pemeriksaan otomatis Veno, bukan pesan pengguna] ${said} Barisnya dicetak skripnya dari hitungannya sendiri. Jangan menyebut catatan ini di ringkasanmu.`;
};
export const prove = ({files, failed, unseen, page, weak, spec, gerak, naskah}) => `[Pemeriksaan otomatis Veno, bukan pesan pengguna] ${failed ? `Pemeriksaan terakhirmu masih gagal: ${failed}. Perbaiki lalu jalankan lagi. Bila memang tidak bisa diloloskan, katakan terus terang apa yang masih gagal dan kenapa.`
    : unseen ? `Gambar ini kamu buat tetapi belum kamu lihat: ${unseen.join(', ')}. Buka dengan "baca_berkas", lalu cocokkan dengan yang diminta: apakah benda yang disebut memang terlihat, dan tidak ada yang terpotong atau bertumpuk. Perbaiki yang tidak cocok, buat lagi, dan lihat lagi. Bila tidak bisa dilihat, katakan terus terang.`
    : gerak ? `Ini pekerjaan video atau animasi, tetapi geraknya belum kamu lihat; gambar diam tidak membuktikannya. Render dulu cuplikan kecil untuk kamu periksa sendiri, bukan hasil akhirnya: namanya cuplikan-veno.mp4 di folder keluaran proyek, skala sekitar 0.25, dengan pengaturan grafis proyeknya. Lalu buka dengan "lihat_gerak". Bila yang berubah hanya sebagian, cukup bagian itu. Periksa tiap adegan: yang disebut narasinya benar-benar terjadi di layar, tidak ada yang terpotong, tertutup tulisan, atau terbawa dari adegan lain, dan tidak ada bagian panjang yang gambarnya sama. Perbaiki yang tidak cocok, lalu lihat lagi bagian itu. Di laporanmu, tulis hanya gerak yang benar-benar kamu lihat.${naskah ? `\n${draft(naskah)}` : ''}`
    : naskah ? draft(naskah)
    : page ? `Tampilan ini kamu ubah tetapi belum kamu lihat: ${page.join(', ')}. Jalankan servernya dengan "jalankan_latar" tanpa "buka", potret sekali dengan "lihat_halaman", lalu cocokkan satu per satu dengan permintaannya. Bila permintaannya menyebut contoh yang harus ditiru, bandingkan dengan contohnya; jangan mengaku sama bila contohnya belum kamu lihat. Perbaiki yang tidak cocok. Hentikan lagi servernya bila pengguna tidak memintanya berjalan. Bila tidak bisa dilihat, katakan terus terang.`
    : spec ? `Pengguna meminta hasilnya sesuai dokumen di bawah. Cocokkan sekarang, butir demi butir: ${MATCH}\n${spec.map(d => `<dokumen letak="${d.name}">\n${d.text}\n</dokumen>`).join('\n')}\n`
    : weak ? `Tes ini baru terbukti lolos, belum terbukti bisa gagal: ${weak.join(', ')}. Buktikan dengan ${BREAK}`
    : `Kode ini kamu ubah tetapi belum pernah dijalankan sesudahnya: ${files.join(', ')}. Jalankan sekarang tes yang terkait dengan berkas itu saja; bila tidak ada, jalankan pemeriksaan singkat yang mencoba kasus biasa dan kasus batas. Perbaiki yang gagal. Bila tidak bisa diperiksa, katakan terus terang.`} Setelah itu tulis ringkasan untuk pengguna, tanpa menyebut pemeriksaan otomatis ini.`;

const READING = 'Tidak dijalankan: kamu sudah terlalu lama membaca, padahal belum ada yang dikerjakan. Yang kamu tahu sudah cukup untuk mulai. Tulis berkasnya sekarang dengan "tulis_berkas" atau "ubah_berkas"; bagian yang belum pasti dirapikan sesudahnya. Setelah ada yang ditulis, kamu bisa membaca lagi. Bila memang tidak bisa, tutup dengan laporan jujur.';
const CIRCLING = 'Tidak dijalankan: kamu berputar-putar melihat layar yang sama tanpa hasil baru. Berhenti melihat layar. Laporkan temuanmu sejauh ini, atau pakai alat yang lain.';
export const SUM_UP = '[Pemeriksaan otomatis Veno, bukan pesan pengguna] Kamu berputar-putar tanpa hasil baru. Jangan memanggil alat lagi. Tulis laporan untuk pengguna sekarang: apa yang sudah kamu temukan, apa yang belum bisa diperiksa, dan kenapa. Jangan menyebut pemeriksaan otomatis ini.';

// Mengingat kegagalan selama satu giliran.
export class Guard {
    constructor() { this.reset(); this.worked = false; this.last = null; this.dirty = new Set(); this.unseen = new Set(); this.painted = new Map(); this.touched = new Set(); this.specs = []; this.draft = ''; this.looks = false; this.films = false; this.filming = false; this.check = null; this.most = 0; this.turned = false; this.dizzy = false; this.wrote = false; this.edits = new Set(); this.shelled = false; this.known = new Set(); this.building = false; this.vain = new Set(); this.proofs = 0; this.proof = true; this.matched = false; this.broken = false; }
    // Pesan baru dari pengguna bisa mengubah keputusannya.
    reset() { this.failed = new Map(); this.refused = new Set(); this.streak = new Map(); this.idle = 0; this.told = 0; this._fresh(); }
    _fresh() { this.views = new Set(); this.rounds = 0; this.blocked = 0; }

    // Satu putaran model dimulai. Yang mengubah atau menguji sesuatu mengembalikannya ke nol.
    turn() { this.idle++; }
    _reads(name, args) { return READ.test(name) || name === 'jalankan' && browsing(args?.perintah ?? ''); }
    // Berkas proyek yang belum pernah dibaca tetap boleh, karena perlu dibaca sebelum diubah.
    _first(name, args) { const p = args?.letak ?? ''; return name === 'baca_berkas' && !/^[~/]|^\.\.|node_modules/.test(p) && !this.known.has(p); }

    // Hasil: alasan langkah ini tidak dijalankan, atau null.
    before(name, args) {
        const key = `${name} ${JSON.stringify(args)}`;
        if (this.refused.has(key)) return 'Pengguna sudah menolak langkah yang persis sama ini. Jangan diulang; tanyakan maunya apa.';
        if ((this.failed.get(key) ?? 0) >= 2) return 'Tidak dijalankan: langkah yang persis sama sudah gagal dua kali tanpa ada yang berubah. Susun ulang rencananya dengan cara lain, atau laporkan apa yang menghalangi.';
        if (this.building && this.idle > FULL && !FREE.test(name) && this._reads(name, args) && !this._first(name, args)) { this.blocked++; this.dizzy = true; return READING; }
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
        if (name !== 'rencana' && !(!r.ok && this.wrote && name === 'jalankan' && browsing(args?.perintah ?? ''))) this.last = r; // 'git diff' yang gagal sesudah pekerjaannya jadi bukan kegagalan tugasnya
        this._track(name, args, r);
        if (r.ok) {
            if (name !== 'rencana') this.worked = true;
            this.streak.delete(name);
            if (!READ.test(name)) this.failed.clear();
            return r.text + this._circle(name, args, r) + this._long(name, args);
        }
        if (REFUSED.test(r.text)) { this.refused.add(key); return r.text; }
        this.failed.set(key, (this.failed.get(key) ?? 0) + 1);
        if (r.code !== undefined && !this._reads(name, args)) this.idle = this.told = 0; // tes yang gagal pun sebuah kemajuan
        if (r.code !== undefined) return r.text; // perintahnya berjalan; hasilnya saja yang bukan nol, misalnya tes yang belum lolos
        const n = (this.streak.get(name) ?? 0) + 1;
        this.streak.set(name, n);
        this.most = Math.max(this.most, n);
        return n % 3 ? r.text : `${r.text}\n(Alat ini sudah gagal ${n} kali berturut-turut. Pakai cara lain, atau berhenti dan laporkan penyebabnya.)`;
    }

    // Hasil: peringatan bila sudah lama hanya membaca, atau kosong. Sekali tiap beberapa putaran, karena yang membaca memang bisa jadi tugasnya.
    _long(name, args) {
        if (name === 'baca_berkas') this.known.add(args?.letak ?? '');
        if (FREE.test(name) || EYES.test(name)) return '';
        if (!this._reads(name, args)) { this.idle = 0; this.told = 0; this.blocked = 0; if (!STILL.test(name)) this.wrote = true; return ''; }
        if (this.idle < IDLE || this.idle - this.told < 4) return '';
        this.told = this.idle;
        return `\n(Sudah ${this.idle} putaran kamu hanya membaca, dan setiap putaran mengirim ulang semua yang sudah dibaca. Bila tugasnya membuat atau mengubah sesuatu, mulai menulis sekarang dengan yang sudah kamu tahu. Bila tugasnya memang hanya memeriksa, tutup dengan laporannya.)`;
    }

    // Semua yang ditulis di giliran ini berkas tes, dan tidak ada perintah yang mungkin mengubah berkas lain.
    get suites() { return !!this.edits.size && !this.shelled && [...this.edits].every(f => SUITE.test(f)); }

    // Kode yang berubah, dan pemeriksaan terakhir yang memang dijalankan. refused: pengguna menolak menjalankannya, jadi tidak ditagih lagi.
    _track(name, args, r) {
        if (r.ok && /^(tulis|ubah)_berkas$/.test(name)) this.edits.add(args.letak ?? '');
        if (r.ok && name === 'jalankan' && WRITES.test(plain(args.perintah ?? ''))) this.shelled = true;
        if (r.ok && /^(tulis|ubah)_berkas$/.test(name) && CODE.test(args.letak ?? '')) this.dirty.add(args.letak);
        if (r.ok && /^(tulis|ubah)_berkas$/.test(name) && PAGE.test(args.letak ?? '')) this.painted.set(args.letak, (this.painted.get(args.letak) ?? 0) + (args.isi ?? [args, ...args.potongan ?? []].map(p => p.baru ?? '').join('')).length);
        if (r.ok && /^(tulis|ubah)_berkas$/.test(name) && CODE.test(args.letak ?? '')) this.touched.add(args.letak);
        if (/^jalankan(_latar)?$/.test(name) && r.ok && !looking(args.perintah ?? '') && FILMING.test(`${args.perintah}\n${r.text ?? ''}`)) this.filming = true;
        // Dicoba dilihat tetapi gagal: tidak ditagih lagi, tetapi juga belum terbukti.
        const eyed = name === 'lihat_gerak' ? this.films && this.filming && 'gerak' : name === 'lihat_halaman' ? this._large && 'page' : name === 'baca_berkas' && PICTURE.test(args.letak ?? '') && this.unseen.size ? 'unseen' : '';
        const saw = !r.buta && (r.ok || name === 'lihat_halaman' && !!r.image); // buta: halamannya dibuka, tetapi otaknya tidak bisa melihat potretnya
        if (saw) this.vain.delete({lihat_gerak: 'gerak', lihat_halaman: 'page'}[name] ?? (name === 'baca_berkas' && PICTURE.test(args.letak ?? '') ? 'unseen' : '')); else if (eyed) this.vain.add(eyed);
        if (name === 'lihat_halaman' && r.ok) for (const f of this.dirty) if (PAGE.test(f)) this.dirty.delete(f); // halamannya sudah terbuka dengan kode itu
        if (name === 'lihat_gerak') { this.films = false; this.unseen.clear(); } // sekali cukup; yang gagal dilihat juga tidak ditagih lagi
        if (name === 'lihat_halaman') this.painted.clear(); // sekali cukup; yang gagal dipotret juga tidak ditagih lagi
        if (r.ok && name === 'buang_berkas') { this.dirty.delete(args.letak); this.painted.delete(args.letak); this.edits.delete(args.letak); this.touched.delete(args.letak); }
        if (name === 'baca_berkas' && PICTURE.test(args.letak ?? '')) this.unseen.clear(); // cukup satu contoh; yang tidak bisa dilihat juga tidak ditagih lagi
        if (name === 'jalankan' && r.code === 0 && !looking(args.perintah ?? '')) for (const l of (r.text ?? '').split('\n')) { const m = MADE.exec(l); if (m) this.unseen.add(m[2]); }
        if (r.ok && name === 'jalankan' && inert(args.perintah ?? '')) for (const f of typed(args.perintah ?? '')) this.dirty.add(f);
        // Kode yang berubah sesudah dicocokkan harus dicocokkan lagi; menambah tes tidak.
        const fresh = !r.ok ? [] : /^(tulis|ubah)_berkas$/.test(name) ? [args.letak ?? ''] : name === 'jalankan' ? typed(args.perintah ?? '') : [];
        if (fresh.some(f => CODE.test(f) && !SUITE.test(f))) this.matched = false;
        if (name !== 'jalankan' || r.code === undefined || inert(args.perintah ?? '') || NONE.test(r.text ?? '')) return;
        if (r.code === 0 && MATCHED.test(r.text ?? '')) this.matched = true;
        if (r.code === 0 && BROKEN.test(r.text ?? '')) this.broken = true;
        const cmd = args.perintah, suite = TESTS.test(bare(cmd)), ok = r.code === 0 && !(suite && BROKE.test(r.text ?? '')), was = this.check;
        // Tes proyek yang gagal hanya bisa ditutup oleh tes proyek juga, atau perintah yang sama persis.
        if (suite || cmd === was?.cmd || QUICK.test(cmd) && !(was?.suite && !was.ok)) { if (was && !was.ok && ok) this.turned = true; this.check = {cmd, ok, suite}; }
        if (r.code === 0 || suite) { if (this.dirty.size) this.proofs++; this.dirty.clear(); }
    }
    get _large() { return [...this.painted.values()].reduce((n, x) => n + x, 0) >= LARGE; }
    // Yang masih harus dibuktikan sebelum boleh berhenti, atau null.
    owed(answer = '') {
        if (this.check && !this.check.ok && !FAILED.test(answer) && !ADMITS.test(answer) && !asks(answer)) return {failed: this.check.cmd.replace(/\s+/g, ' ').slice(0, 200)};
        const made = this.edits.size || this.shelled;
        if (this.films && this.filming && made) return {gerak: true, naskah: this.draft}; // films: alat untuk melihat gerak memang tersedia
        if (this.dirty.size && ![...this.refused].some(k => k.startsWith('jalankan '))) return {files: [...this.dirty].slice(0, 8)};
        if (this.unseen.size) return {unseen: [...this.unseen].slice(-6)};
        if (this.touched.size && this.specs.length && !this.matched) return {spec: this.specs};
        if (!this.broken && this.touched.size && this.check?.ok && [...this.touched].every(f => SUITE.test(f))) return {weak: [...this.touched].slice(0, 6)}; // hanya menulis tes
        // looks: alat untuk memotret halaman memang tersedia
        if (this.looks && this._large) return {page: [...this.painted.keys()].slice(0, 6)};
        return this.draft && made ? {naskah: this.draft} : null;
    }
    // Modelnya tampak macet: patut ditawari model lain.
    get stuck() { return this.dizzy || this.most >= 3 || !!this.check && !this.check.ok; }

    // Yang belum terbukti saat pekerjaannya ditutup, untuk dibaca pengguna. Kosong bila semuanya terbukti. proof: hanya di mode tugas; di obrolan tidak pernah ditagih.
    get lacks() {
        const out = [], some = list => `${list.slice(0, 4).join(', ')}${list.length > 4 ? `, dan ${list.length - 4} lainnya` : ''}`;
        if (this.check && !this.check.ok) out.push(`pemeriksaan terakhirnya masih gagal (${this.check.cmd.replace(/\s+/g, ' ').slice(0, 120)})`);
        if (!this.proof) return out;
        if (this.dirty.size) out.push(`${some([...this.dirty])} belum dijalankan sejak diubah`);
        if (this.films && this.filming && (this.edits.size || this.shelled) || this.vain.has('gerak')) out.push('gerak videonya belum dilihat');
        if (this.unseen.size) out.push(`gambar ${some([...this.unseen])} belum dilihat`); else if (this.vain.has('unseen')) out.push('gambar yang dibuat belum bisa dilihat');
        if (this.looks && this._large || this.vain.has('page')) out.push('tampilannya belum dilihat');
        return out;
    }

    // selesai: semua langkah berbukti, hasilnya sudah dijalankan atau dilihat, dan aksi terakhirnya berhasil. sebagian: ada yang dibatalkan, ditolak, tertinggal, atau belum terbukti.
    // bertanya: berhenti untuk menunggu jawaban pengguna.
    verdict(plan, answer = '') {
        const unsure = this.lacks.length > 0;
        if (!unsure && plan?.every(s => s.status === 'selesai')) return 'selesai';
        if (asks(answer)) return 'bertanya';
        if (unsure) return 'sebagian';
        return plan || this.last && (!this.last.ok || MORE.test(answer) || FAILED.test(answer)) ? 'sebagian' : 'selesai';
    }
}

// Jawaban yang dibuka dengan ketidakberhasilan, walau alat terakhirnya sendiri berhasil dijalankan.
const ADMITS = /\b(masih|tetap)\s+gagal\b|\b(tidak|belum)\s+(bisa|dapat|mungkin|lolos)\b|bertentangan|still fail/i;
const FAILED = /^\W*(maaf\W+)?((saya|aku|kita|veno)\s+)?(tidak|belum)\s+(bisa|dapat|berhasil|menemukan)\b/i;

// said: laporan yang baru ditulisnya. Bila sudah lengkap, tidak perlu ditulis dua kali.
export const nudge = (plan, said = '') => `[Pemeriksaan otomatis Veno, bukan pesan pengguna] Langkah ini belum ditandai selesai:\n${open(plan).map(s => `- ${s.isi}`).join('\n')}\nLanjutkan sekarang bila masih bisa. Bila sudah beres, tandai lewat "rencana" beserta buktinya; bila tidak bisa atau tidak lagi diminta, tandai "batal" beserta alasannya. ${said.length >= 300 ? 'Laporanmu barusan sudah dibaca pengguna, jadi jangan mengulangnya: cukup satu atau dua kalimat tentang yang berubah sesudahnya, atau yang ternyata belum selesai.' : 'Lalu tutup dengan laporan jujur: apa yang selesai dan apa yang belum.'}`;
// Diselipkan ke pemeriksaan lain, supaya rencananya tidak ditagih terpisah.
export const tick = plan => `\nSekalian tandai langkah rencana yang masih terbuka lewat "rencana" (selesai beserta buktinya, atau batal beserta alasannya): ${open(plan).map(s => `"${s.isi}"`).join(', ')}.`;
// Rencana yang lama tidak diperbarui. n: banyaknya alat sejak terakhir ditandai. Hasil: pengingat, atau kosong.
const FORGOT = 5;
export const stale = (plan, n) => n && n % FORGOT === 0 && open(plan).length ? `\n(Sudah ${n} alat sejak rencanamu diperbarui, dan ${open(plan).length} langkahnya masih terbuka. Tandai yang sudah selesai, dan batalkan yang tidak lagi diminta, lewat "rencana" bersama alat berikutnya, sebelum menulis laporan.)` : '';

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
