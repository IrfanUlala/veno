// Izin yang ditulis pengguna sendiri di obrolan ini. Hanya pesannya yang dibaca, tidak pernah isi halaman, berkas, atau lampiran.
// Pesan yang lebih baru menang, dan dalam satu pesan larangan selalu menang. Yang meragukan dianggap belum diizinkan.
import {history, peeks, risky} from './run.js';

const clauses = m => m.match(/[^.!?\n,;]+[.!?\n,;]?/g)?.map(c => c.trim()) ?? [];
// "Tidak perlu tanya dulu" memuat "tanya dulu", jadi dikenali lebih dulu.
const NOASK = /\b((tidak|tak|gak|ga|nggak|enggak) (perlu|usah)|jangan)( minta)?( lagi)? (tanya(-tanya)?|bertanya|izin|ijin|persetujuan|konfirmasi)( (dulu|lagi))*(?=\s*([.!,;]|$))/gi;
const WHOLE = '(?=\\s*[.!,;]?$|\\s+(izin|ijin|akses|aksi|perintah|tindakan|langkah|persetujuan|permintaan|penggunaan|hal|yang)\\b)';
const ALL = new RegExp(`^((oke?|ya|baik|sip|dan|pokoknya)\\s+)*((saya|aku|gue|gw)\\s+)?((sudah|akan)\\s+)?(meng)?(izinkan|ijinkan|setujui|perbolehkan)\\s+semua(nya)?${WHOLE}|^semua(nya)?\\s+(izin\\s+)?((sudah|saya|aku)\\s+)*(di)?(izinkan|ijinkan)\\s*[.!,;]?$`, 'i');
const REVOKE = /\b(tanya(kan)?|konfirmasi|izin|ijin|persetujuan) (dulu|dahulu)\b|\b(jangan|tidak|tak|gak|nggak|batal\w*|cabut|stop)\b.{0,15}(izin|ijin)/i;

// "Saya izinkan semua": berlaku untuk obrolan ini sampai dicabut dengan "tanya dulu".
export function released(asks) {
    let on = false;
    for (const m of asks) {
        const rest = m.replace(NOASK, ' ');
        if (REVOKE.test(rest)) on = false;
        else if (rest !== m || clauses(m).some(c => ALL.test(c))) on = true;
    }
    return on;
}

const SEND = '(upload|unggah|publish|publikasi|terbit|posting)';
const HOLD = new RegExp(`\\b(jangan|tidak|tanpa|belum|batal\\w*|nanti|tunda)\\b[^.!?\\n,;]{0,30}\\b(di)?(${SEND}|jadwal|publik|public)|\\b(draf|draft|privat|private|pribadi|unlisted|tidak terdaftar)\\b|\\b(cek|periksa|lihat|tinjau|tanya(kan)?|konfirmasi|tunggu|izin|ijin)\\s+(\\w+\\s+)?(dulu|dahulu)\\b|\\bsebelum\\s+(di)?${SEND}`, 'i');
const WANT = new RegExp(`\\b(${SEND}(kan|lah)?|jadwalkan|schedule)\\b`, 'i');
// Bertanya, bercerita, atau hanya minta disiapkan bukan permintaan menerbitkan.
const TALK = new RegExp(`\\?$|\\b(cara|bagaimana|gimana|kenapa|mengapa|apakah|kapan)\\b|\\bsiapkan\\b(?!.*\\b(lalu|dan|kemudian|terus)\\b)|\\b(sudah|telah|pernah|habis|gagal|paket|untuk)\\s+(di|ter)?${SEND}`, 'i');

// Hasil: 'terbit', 'jadwal', atau null.
export function uploads(asks) {
    let want = null;
    for (const m of asks) {
        const said = m.replace(NOASK, ' ').replace(/\bjangan lupa\b/gi, ' ');
        if (HOLD.test(said)) want = null;
        else if (clauses(said).some(c => WANT.test(c) && !TALK.test(c))) want = /\b(di)?jadwal|\bschedule/i.test(said) ? 'jadwal' : 'terbit';
    }
    return want;
}

const asksOf = ctx => ctx.asks ?? [ctx.asked ?? ''];
// Tugas terjadwal dan penjelajah tidak ditonton siapa pun, jadi tidak pernah memakai izin ini.
export const freed = ctx => !ctx.quiet && released(asksOf(ctx));

const NOW = /^(publikasikan|publish|terbitkan)$/i, LATER = /^(jadwalkan|schedule)$/i, KEEP = /^(simpan|save|selesai|done)$/i;
// Klik yang tidak dikenali di sini bisa berarti pesan terkirim atau uang keluar.
const TOUCHY = /whatsapp|telegram|signal|discord|slack|messenger|instagram|facebook|gmail|mail|inbox|kotak masuk|outlook|teams|chat|bank|paypal|bayar|pembayaran|payment|checkout|keranjang|cart|akun|account/i;

// Apakah pertanyaan dari gerbang izin sudah dijawab pengguna di pesannya. Video yang diterbitkan harus yang baru saja dipilih Veno di jendela itu, dan hanya sekali. "Jadwalkan" ditekan dua kali: membuka pilihannya, lalu menyetujuinya.
export function answered(ask, view, ctx) {
    if (ctx.quiet || !view) return false;
    const {session} = ctx, name = ask.name?.trim() ?? '', title = view.title ?? '';
    if (session.due && session.due.window === view.id && /youtube studio/i.test(title) && (NOW.test(name) || LATER.test(name) || KEEP.test(name))) {
        // Pesan sesudah penerbitan terakhir dinilai sendiri: permintaan lama tidak berlaku untuk video yang diminta kemudian.
        const asks = asksOf(ctx), want = uploads(asks.length > (session.sent ?? 0) ? asks.slice(session.sent ?? 0) : asks);
        if (want && (KEEP.test(name) || LATER.test(name) === (want === 'jadwal'))) { session.sent = asks.length; if (!LATER.test(name) || ++session.due.taps > 2) session.due = null; return true; }
    }
    return !!ask.unsure && !TOUCHY.test(`${title} ${view.app ?? ''}`) && freed(ctx);
}

const INSTALL = /\b(npm|pnpm|yarn|pip3?|cargo)\s+(install|i|add)\b|\bnpx\b/g;
// Riwayat git dan seluruh isi folder tidak bisa dikembalikan dengan /undo.
const KEPT = /\.git(?![\w-])|\bgit\s+(-\S+\s+)*(push|reset|clean|rebase|checkout|restore|branch)\b|\brm\b[^;&|\n]*\s["']?(\.{1,2}\/?\*?|\/?\*|\/|~\/?|\.\[\S*)["']?(?=\s|$|[;&|])/;
// Perintah di folder kerja setelah "saya izinkan semua". Hanya yang terkurung; yang menghapus hanya bila keadaannya sudah dipotret.
export function allows(cmd, ctx, {closed, net}) {
    if (!closed || peeks(cmd) || history(cmd) || KEPT.test(cmd) || !freed(ctx)) return false;
    if (net) return !risky(cmd.replace(INSTALL, ' '));
    return !risky(cmd, true) || !!ctx.undoable;
}
