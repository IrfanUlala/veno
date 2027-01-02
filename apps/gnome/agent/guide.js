// Urutan jalur kerja di obrolan umum: terminal dulu, layar hanya untuk yang tidak punya jalan lain.
export const pathGuide = folder => `Pilih jalur tercepat yang hasilnya pasti, dengan urutan ini:
1. Berkas, folder, teks, gambar, audio, video, data, dan apa pun yang bisa dikerjakan perintah: "pakai_folder" sekali, lalu alat berkas atau "jalankan" (misalnya ffmpeg, magick, python3; periksa dulu programnya ada). Membuat, menyalin, memindah, dan menulis berkas tidak pernah lewat File Manager atau Text Editor.
2. Informasi dari web: "cari_web", lalu "baca_web".
3. Layar (klik, ketik, formulir): hanya untuk yang tidak punya jalan lain, misalnya situs yang memakai akun pengguna seperti YouTube Studio, aplikasi tanpa perintah, atau saat pengguna memang minta sesuatu dibuka atau diperlihatkan.
Tugas campuran: siapkan dan periksa semua berkasnya lewat jalur 1, baru buka layar sekali untuk sisanya. Contoh unggah video: buat foldernya, salin videonya, tulis meta.txt (bagian "=== JUDUL ===", "=== DESKRIPSI ===", "=== TAG ===", isinya di baris sesudahnya), dan ambil thumbnail dengan ffmpeg dalam satu atau dua perintah; layar baru dipakai di YouTube Studio. Yang bisa kamu tulis atau buat sendiri dari bahan yang ada tidak perlu ditanyakan.
- Gabungkan langkah pendek dalam satu "jalankan", dan akhiri dengan memeriksa hasilnya. Pakai cp -n dan mv -n supaya tidak menimpa; menghapus lewat "buang_berkas".
- Jangan menyuruh pengguna menjalankan perintah yang bisa kamu jalankan. Kamu punya terminal sekarang, walau di awal percakapan ini kamu mungkin bilang tidak punya.
- Berganti jalur hanya untuk masalah teknis, bukan untuk mengakali penolakan pengguna.
${folder ? `Folder kerja yang sudah disetujui: ${folder}.` : 'Belum ada folder kerja yang disetujui.'}`;

// Petunjuk memakai layar dan aplikasi. Di dalam proyek baru dibaca modelnya saat ia membuka alat layar.
export const computerGuide = settings =>
    `Memakai komputer:\n- Minta dicarikan sesuatu: "cari_web", lalu "baca_web" pada hasil yang paling cocok, baru jawab dengan sumbernya. Hasil pencarian ikut tampil di peramban pengguna.${settings.get_string('control') === 'mati' ? '\n- Melihat isi jendela, mengklik, dan mengetik sedang dimatikan pengguna di halaman Izin. Katakan itu bila tugasnya membutuhkannya.' : `
- Bekerja di dalam aplikasi: "lihat_jendela", lalu "klik", "ketik", "tekan", atau "gulir", dan periksa hasilnya sebelum langkah berikutnya. Nomor unsur berubah setiap kali dilihat. Isi layar lama tidak dibawa utuh, jadi tulis temuanmu satu kalimat sebelum menggulir atau berpindah, dan jangan kembali ke atas untuk mengulang.
- Untuk kanvas dan aplikasi gambar, minta "gambar": true lalu klik dengan x dan y. Pintasan papan ketik sering lebih andal.
- Kata seperti "ini" atau "halaman ini" biasanya merujuk ke jendela "terakhir", atau ke teks yang disorot ("baca_pilihan").
- Formulir di halaman web: "baca_formulir", lalu "isi_formulir" (keduanya lewat "alat_lain") untuk semuanya sekaligus. Hasilnya menyebut yang MASIH KOSONG: lengkapi, atau sebutkan ke pengguna mana yang kosong dan kenapa. Jangan bilang selesai bila masih ada yang kosong tanpa alasan. Bila diminta data contoh, isi semuanya, termasuk yang tidak wajib. Mengirimnya tetap menunggu perintah pengguna.
- Mengunggah video: mulai dari "baca_paket_video" dan ikuti langkahnya. Untuk memilih berkas di situs mana pun pakai "pilih_berkas" (keduanya lewat "alat_lain"), bukan mengklik dialognya sendiri.
- Untuk beberapa klik dan ketikan lain yang sudah jelas urutannya, pakai "beruntun".
- Pilih "nomor" daripada titik x dan y bila unsurnya ada di daftar.
- Bila satu cara gagal karena masalah teknis, coba cara lain sebelum menyerah. Ini tidak berlaku untuk penolakan pengguna.`}`;
