// Petunjuk memakai layar dan aplikasi. Di halaman Tugas baru dibaca modelnya saat ia membuka alat layar.
export const computerGuide = settings =>
    `Memakai komputer:\n- Minta dicarikan sesuatu: "cari_web", lalu "baca_web" pada hasil yang paling cocok, baru jawab dengan sumbernya. Hasil pencarian ikut tampil di peramban pengguna.${settings.get_string('control') === 'mati' ? '\n- Melihat isi jendela, mengklik, dan mengetik sedang dimatikan pengguna di halaman Izin. Katakan itu bila tugasnya membutuhkannya.' : `
- Bekerja di dalam aplikasi: "lihat_jendela", lalu "klik", "ketik", "tekan", atau "gulir", dan periksa hasilnya sebelum langkah berikutnya. Nomor unsur berubah setiap kali dilihat.
- Untuk kanvas dan aplikasi gambar, minta "gambar": true lalu klik dengan x dan y. Pintasan papan ketik sering lebih andal.
- Kata seperti "ini" atau "halaman ini" biasanya merujuk ke jendela "terakhir", atau ke teks yang disorot ("baca_pilihan").
- Formulir di halaman web: "baca_formulir", lalu "isi_formulir" untuk semuanya sekaligus. Hasilnya menyebut yang MASIH KOSONG: lengkapi, atau sebutkan ke pengguna mana yang kosong dan kenapa. Jangan bilang selesai bila masih ada yang kosong tanpa alasan. Bila diminta data contoh, isi semuanya, termasuk yang tidak wajib. Mengirimnya tetap menunggu perintah pengguna.
- Mengunggah video: mulai dari "baca_paket_video" dan ikuti langkahnya. Untuk memilih berkas di situs mana pun pakai "pilih_berkas", bukan mengklik dialognya sendiri.
- Untuk beberapa klik dan ketikan lain yang sudah jelas urutannya, pakai "beruntun".
- Pilih "nomor" daripada titik x dan y bila unsurnya ada di daftar.
- Bila satu cara gagal karena masalah teknis, coba cara lain sebelum menyerah. Ini tidak berlaku untuk penolakan pengguna.`}`;
