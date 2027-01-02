// Gerbang izin untuk aksi di aplikasi lain: menentukan aksi mana yang harus ditanyakan dulu.
// Aturannya ditegakkan di sini. Yang tidak dikenali dianggap berisiko, bukan dianggap aman.

// Tombol yang akibatnya sulit dibatalkan; menekannya selalu menunggu persetujuan.
export const GRAVE = /\b(kirim(kan)?|hapus|buang|kosongkan|beli|bayar|pembayaran|pesan sekarang|checkout|order|transfer|publikasi\w*|terbitkan|posting|bagikan|undang|setuju|konfirmasi|send|delete|remove|discard|empty trash|trash|buy|pay|payment|purchase|place order|submit|publish|post|tweet|share|invite|authorize|confirm|uninstall|format|reset|unsubscribe|sign out|log ?out|keluar akun)\b/i;
// Menjadwalkan sama akibatnya dengan menerbitkan, hanya tertunda.
const LATER = /\b(jadwalkan|schedule)\b/i;
// Kolom yang Enter-nya hanya mencari atau membuka alamat.
const SEEK = /\b(cari|pencarian|telusuri?|penelusuran|search|find|filter|address|alamat (web|situs)|masukkan alamat|url)\b/i;
const TALK = /\b(pesan|message|komentar|comment|balas\w*|reply|tulis|write|compose|email|surel|chat|status|caption|prompt)\b/i;
// Di sini Enter hanya membuat baris baru.
const DOCS = /text ?editor|editor teks|penyunting teks|gedit|libreoffice|obsidian|logseq/i;
// Pengelola berkas: Enter hanya memberi nama atau membuka folder. Dialog pilih berkas milik aplikasi lain memakai nama yang sama, jadi dikenali dari judulnya.
const FILES = /^(files|berkas|nautilus|org\.gnome\.nautilus)$/i, DIALOG = /upload|unggah|open|buka|pilih|select|choose|save|simpan/i;
// Isian tanggal atau jam: Enter hanya menutup pemilihnya. Hanya berlaku di kolom yang namanya diketahui, atau di YouTube Studio.
const WHEN = /^\s*(\d{1,2}[:.]\d{2}(\s*[ap]\.?m\.?)?|[a-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [a-z]{3,9}\.? \d{4}|\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\s*$/i;
// Terminal dan editor kode ditanyakan oleh ekstensinya sendiri dengan teks lengkap; jangan bertanya dua kali.
const SELF = /ptyxis|terminal|console|kgx|konsole|kitty|alacritty|foot|wezterm|ghostty|tilix|xterm|terminator|warp|code|codium|cursor|zed|jetbrains|idea|builder/i;
const PUSH = new Set(['tombol', 'tautan', 'tab', 'menu', 'centang', 'pilihan', 'sakelar', 'kotak pilihan']); // menekannya berarti menjalankan sesuatu yang namanya diketahui
const PLAIN = new Set(['tab', 'menu', 'centang', 'pilihan', 'sakelar', 'kotak pilihan', 'butir', 'sel']);
const LASTING = 'Akibatnya mungkin tidak bisa dibatalkan.';

// Unsur yang ditekan langsung. Hasil: permintaan persetujuan, atau null bila boleh langsung.
export function pressing(item, where) {
    if (['kolom', 'kolom sandi'].includes(item.jenis)) return null;
    if (!item.nama.trim()) return PLAIN.has(item.jenis) ? null : {unsure: true, title: `Tekan ${item.jenis} tanpa nama?`, detail: where, note: 'Veno tidak tahu tombol apa ini. Bisa saja mengirim atau menghapus sesuatu.'};
    if (item.jenis === 'tab' || item.jenis === 'tautan' && item.nama.length >= 25) return null;
    if (item.jenis === 'tombol' && (LATER.test(item.nama) || /youtube studio/i.test(where) && /^(simpan|save|selesai|done)$/i.test(item.nama.trim()))) return {name: item.nama, title: `Tekan "${item.nama}"?`, detail: where, note: 'Ini menjadwalkan atau menyimpan sesuatu yang bisa terlihat orang lain.'};
    return GRAVE.test(item.nama) ? {name: item.nama, title: `Tekan "${item.nama}"?`, detail: where, note: LASTING} : null;
}

// Titik di potret. Unsur terkecil yang memuatnya dikenali dulu, supaya persetujuannya tidak terlewati.
export function pointing(view, [x, y], right = false) {
    const under = view.isi.filter(i => i.kotak && PUSH.has(i.jenis) && x >= i.kotak[0] && y >= i.kotak[1] && x < i.kotak[0] + i.kotak[2] && y < i.kotak[1] + i.kotak[3]).sort((a, b) => a.kotak[2] * a.kotak[3] - b.kotak[2] * b.kotak[3])[0];
    if (under) return pressing(under, view.title);
    if (right) return null; // klik kanan hanya membuka menu
    return {unsure: true, title: 'Klik titik yang tidak dikenali?', detail: `${view.title}\ntitik ${Math.round(x)}, ${Math.round(y)}`, note: 'Tidak ada nama tombol di titik itu, jadi Veno tidak bisa memastikan akibatnya.', always: 'Izinkan titik di jendela ini', place: `${view.id} ${view.title}`};
}

// Perintah yang pengguna sendiri minta diketik atau dijalankan, sama persis: "ketikkan claude --continue". Teks yang hanya kebetulan ada di pesannya, atau potongan perintahnya, tidak dihitung.
export function told(text, asked) {
    const t = text.trim(), said = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return t.length > 1 && !/[\r\n]/.test(t) && new RegExp(`(?<!\\b(?:jangan|tidak|tanpa|don't|not)[ \\t]+)\\b(?:ketik(?:k?an)?|tulis(?:kan)?|jalankan|type|run)[ \\t]+(?:perintah[ \\t]+)?(?:(["'\`])${said}\\1|${said}(?=[.,]?[ \\t]*(?:[\\r\\n]|$)|,?[ \\t]+(?:di|pada|ke|lalu|kemudian|dan|terus|setelah|in|then|and)[ \\t]))`, 'i').test(asked);
}

const lastKey = keys => String(keys).trim().toLowerCase().split(/\s*\+\s*/).at(-1);
// Tombol yang akibatnya bergantung pada unsur yang sedang aktif, jadi layarnya perlu dilihat dulu.
export const needsFocus = keys => /^(enter|return|spasi|space|delete)$/.test(lastKey(keys)) || String(keys) === ' ';

// Mengetik di sini bisa berarti menulis alamat. Kolom yang tidak diketahui dianggap bisa.
export const BROWSER = /firefox|chrom|brave|edge|vivaldi|opera|epiphany|librewolf|zen|tor browser|^(gnome )?web$/i;
export const seeks = focus => { const all = focus.filter(i => i.jenis === 'kolom'); return !all.length || all.some(i => SEEK.test(i.nama)); };

// Enter, spasi, atau Delete. focus: unsur yang sedang aktif; kosong = tidak diketahui. text: yang akan diketik lebih dulu.
export function keying(keys, focus, {app, title}, text = '') {
    const key = lastKey(keys), where = title || app, held = focus.filter(i => i.jenis !== 'kolom').map(i => pressing(i, where)).find(Boolean);
    if (SELF.test(app)) return null;
    if (/^(spasi|space|)$/.test(key)) return held ?? null;
    if (held) return held;
    const all = f => focus.length > 0 && focus.every(f);
    if (DOCS.test(app)) return null;
    if (key === 'delete') return all(i => i.jenis === 'kolom') ? null : {title: `Tekan Delete di ${app || where}?`, detail: where, note: 'Ini bisa menghapus yang sedang dipilih.'};
    if (all(i => i.jenis === 'kolom' ? SEEK.test(i.nama) && !TALK.test(i.nama) : PUSH.has(i.jenis) || PLAIN.has(i.jenis))) return null;
    if (FILES.test(app) && title && !DIALOG.test(title) && all(i => i.jenis === 'kolom')) return null;
    if (WHEN.test(text) && (/youtube studio/i.test(title ?? '') || all(i => i.jenis === 'kolom' && i.nama.trim() && !TALK.test(i.nama)))) return null;
    return {title: `${text ? 'Ketik ini lalu tekan' : 'Tekan'} Enter di ${app || where}?`, detail: text || where, note: `Ke jendela "${where}". Enter bisa langsung mengirimkannya.`};
}
