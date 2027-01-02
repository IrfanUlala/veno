// Bantuan: cara memakai Veno, dan tombol ke halaman yang mengaturnya.
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {COMMANDS} from './commands.js';
import {textRow} from './row.js';
import {sheet} from './sheet.js';

// [judul, isi, halaman yang dibuka, bila ada]
const TOPICS = [
    ['Mulai', [
        ['Pilih otak', 'Veno butuh satu model untuk berpikir. Yang termudah Claude Code yang sudah login.', 'brain'],
        ['Periksa kebutuhan', 'Melihat apa yang belum terpasang di komputer ini beserta cara melengkapinya.', 'needs'],
        ['Beri perintah biasa', 'Tulis seperti berbicara, misalnya "carikan resep soto" atau "isi formulir di Firefox dengan data contoh".', 'chat'],
        ['Unggah video', 'Siapkan satu folder berisi video, thumbnail, dan meta.txt, lalu tulis "unggah video <nama folder> ke YouTube, jadwalkan besok jam 7 malam, bukan untuk anak".', 'chat'],
        ['Kerjakan kode dan berkas', 'Pilih proyeknya di daftar kiri atau di kotak tulis. Tiap sesi bekerja di folder proyeknya dan mengikuti AGENTS.md atau CLAUDE.md di dalamnya. Judul jendela menunjukkan sesi dan proyek yang sedang dibuka.', 'work'],
        ['Rangkuman proyek', 'Klik nama proyek di daftar kiri untuk membuka sesinya dan melihat apa yang dibaca Veno di sana: rangkuman, catatan Anda, petunjuk, dan ingatan. Di dalam sesi: /rangkuman.', 'work'],
        ['Hook proyek', 'Perintah Anda yang selalu dijalankan, misalnya lint sebelum tugas ditutup atau perapi kode setelah berkas diubah. Klik nama proyek di daftar kiri, lalu Tambah hook.', 'work'],
        ['Konteks sesi', 'Angka di kotak tulis menunjukkan berapa token yang dibawa ke model dan seberapa penuh percakapannya; persennya juga ada di tiap sesi di daftar kiri. Klik untuk melihat isinya. Perintahnya: /context.', 'work'],
        ['Veno bermain sambil bekerja', 'Selama Veno bekerja, tubuhnya di desktop bermain di sekitar jendela ini. Semuanya hanya gambar: tidak menekan apa pun dan tidak memakai token. Ia menyingkir saat Anda mengetik.', 'interact'],
        ['Obrolan tanpa proyek', 'Untuk hal umum dan memakai aplikasi. Bila ternyata menyangkut kode, Veno mengusulkan proyeknya; percakapannya ikut pindah setelah Anda setuju.', 'chat'],
        ['Lihat dan kembalikan perubahan', 'Setelah tiap tugas ada kartu berkas yang berubah. /diff menampilkan semuanya, /undo mengembalikan pesan terakhir, /undo 3 mengembalikan tiga pesan terakhir, dan /redo membatalkannya. Yang diabaikan .gitignore, push, dan database tidak ikut.', 'work'],
        ['Beberapa tugas sekaligus', 'Tekan Sesi baru selagi yang lain berjalan, paling banyak tiga. Di folder yang sama, tugas kedua memakai salinan; hasilnya masuk setelah Anda menekan Gabungkan.', 'work'],
        ['Kirim ke GitHub', 'Tulis "commit lalu push" atau "buat pull request". Veno memakai login gh Anda tanpa memperlihatkan kuncinya ke perintah di folder kerja.', 'work'],
        ['Lampirkan gambar atau dokumen', 'Tempel dengan Ctrl+V, seret ke kotak tulis, atau pakai tombol penjepit.', 'chat'],
        ['Pakai dari ponsel', 'Sambungkan bot Telegram, lalu beri perintah dari mana saja selama Veno berjalan di komputer ini.', 'link'],
        ['Bawa riwayat Claude Code', 'Ketik /import, lalu pilih percakapannya. Isinya bisa dicari dan dilanjutkan di Veno.', 'chat'],
    ]],
    ['Bila ada masalah', [
        ['Hentikan sekarang juga', 'Super+Alt+Esc menghentikan semua aksi Veno di desktop. Di obrolan, tekan Esc atau tombol berhenti.'],
        ['Mouse tidak bisa digerakkan', 'Selama Veno memegang kursornya, mouse dan trackpad dikunci; papan ketik tidak. Mouse kembali saat tugasnya beres, gagal, atau butuh jawaban Anda. Super+Alt+Esc mengembalikannya seketika.'],
        ['Veno tidak bisa mengklik atau mengetik', 'Pastikan tubuhnya aktif, lalu lihat apakah "Memakai komputer" dimatikan di halaman Izin.', 'access'],
        ['Formulir tidak terisi lengkap', 'Pakai Firefox dan biarkan formulirnya terbuka di tab yang tampil. Kolom kata sandi memang tidak pernah diisi, dan pengirimannya menunggu perintah Anda.'],
        ['Jawabannya lambat atau boros', 'Turunkan effort atau pilih model yang lebih kecil. /usage menampilkan pemakaiannya, /compact meringkas percakapan panjang.', 'brain'],
        ['Kesalahan yang berulang', 'Tombol kunci pas di sebelah bantuan menampilkan apa yang bisa diperbaiki. Halaman Aktivitas mencatat semuanya.', 'care'],
        ['Veno sendiri yang bermasalah', 'Ketik /perbaiki lalu masalahnya. Perbaikan dibuat di salinan kode, dites, dan baru dipasang setelah Anda setujui.', 'work'],
    ]],
    ['Papan ketik', [['Enter', 'Mengirim pesan'], ['Shift+Enter', 'Baris baru'], ['/', 'Daftar perintah. Panah memilih, Tab melengkapi, Enter menjalankan'], ['F1', 'Membuka bantuan ini']]],
];

export function help(app) {
    const page = new Adw.PreferencesPage(), s = sheet('Bantuan', page, null);
    const group = (title, rows) => {
        const g = new Adw.PreferencesGroup({title});
        for (const [name, about, to] of rows) {
            const r = textRow(Adw.ActionRow, {title: name, subtitle: about, activatable: !!to});
            if (to) { r.add_suffix(new Gtk.Image({icon_name: 'go-next-symbolic'})); r.connect('activated', () => { s.close(); app.go(to); }); }
            g.add(r);
        }
        page.add(g);
    };
    for (const [title, rows] of TOPICS) group(title, rows);
    group('Perintah', COMMANDS.map(c => [`/${c.name}`, c.about]));
    Object.assign(s.dialog, {content_width: 560, content_height: 640});
    s.dialog.present(app.win);
    return s;
}
