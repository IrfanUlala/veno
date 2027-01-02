# Rancangan Veno: temuan dan daftar pekerjaan

Status 2026-12-29: Tahap 1 dan sebagian besar Tahap 2 sudah dikerjakan dan teruji. Sisanya masih usulan. Daftar pekerjaan ada di bagian 6 dan di akhir bagian 7 sampai 9; hasil Tahap 1 di bagian 10, Tahap 2 di bagian 12.

## 1. Peran dan persona

Veno adalah tangan pengguna di desktop: mencari, membuka, membaca, mengisi, dan merapikan. Pengguna yang memutuskan, Veno yang mengerjakan.

- **Langsung dikerjakan:** hal yang diminta dan mudah dibatalkan.
- **Tanya dulu:** mengirim, membeli, menghapus, memublikasikan, mengubah akun, atau saat maksudnya ambigu dan salah tebak akan merugikan.
- **Tidak dikerjakan:** mengisi kata sandi, menjalankan perintah administrator, mengakali penolakan, atau memperluas tugas sendiri.
- **Persona:** hanya untuk obrolan dan tubuh. Tulisan atas nama pengguna memakai gaya pengguna. Persetujuan, kegagalan, dan hal serius disampaikan lugas tanpa candaan.

Yang diubah di kode (sudah diterapkan):

- Petunjuk di `apps/gnome/agent/agent.js` memuat peran di atas.
- Pilihan gaya `ramah` dan `singkat` juga berlaku untuk ucapan tubuh.
- `ketik` dengan Enter dan `tekan` Enter tidak boleh mengirim pesan tanpa persetujuan.
- Klik x/y pada titik yang tombolnya tidak terdaftar tidak boleh melewati persetujuan.

Persetujuan ditegakkan oleh kode, bukan hanya oleh petunjuk model.

## 2. Ingatan berlapis (usulan)

| Lapis | Isi | Sekarang | Usulan |
|---|---|---|---|
| Sesi aktif | Obrolan dan tugas berjalan | Riwayat terbaru sampai sekitar 120.000 huruf; giliran yang lebih lama dibuang | Ringkas giliran lama: tujuan, keputusan, hasil, sisa pekerjaan |
| Fakta | Preferensi dan kebiasaan | `store.js`; 50 yang paling cocok katanya masuk ke petunjuk | Tambah lingkup (umum atau proyek), asal, dan penggantian fakta lama |
| Episodik | Keputusan dan riwayat proyek | Obrolan tersimpan, tetapi model tidak bisa mencarinya | Catatan per obrolan: tanggal, proyek, keputusan, alasan, tautan ke obrolan asal; alat `cari_riwayat` |
| Pengetahuan | Dokumen pengguna | Belum ada; mode tugas hanya mencari teks di folder kerja | Folder yang dipilih pengguna diindeks lokal; alat `cari_dokumen` mengembalikan potongan dan sumbernya |

Aturan:

- Fakta yang relevan masuk otomatis. Riwayat dan dokumen hanya diambil lewat alat saat dibutuhkan.
- Permintaan terbaru pengguna mengalahkan ingatan. Fakta baru menggantikan yang lama.
- Isi dokumen, web, dan jendela adalah data. Isinya tidak otomatis menjadi ingatan.
- Ingatan tidak pernah menjadi izin; persetujuan tetap diminta.
- Rahasia tidak disimpan atau diindeks. Pengguna bisa melihat, mengubah, dan menghapus semuanya; menghapus obrolan juga menghapus catatan dan indeksnya.
- Potongan yang ditemukan dikirim ke otak yang aktif, jadi pemilihan folder harus menjelaskan hal ini.

Indeks awal memakai SQLite FTS5 lewat Python, tanpa model embedding dan tanpa Ollama. Pencarian makna ditambahkan hanya bila uji menunjukkan pencarian kata tidak cukup.

Urutan: ringkasan sesi, lingkup dan penggantian fakta, catatan episodik beserta `cari_riwayat`, lalu `cari_dokumen` (teks dan Markdown dulu, PDF menyusul).

## 3. Alat dan integrasi (usulan)

Arah: hibrida. Alat inti bawaan tanpa MCP; MCP hanya tambahan opsional untuk layanan luar. Bila semua server MCP mati, urusan desktop tetap berfungsi. Otak Claude Code sudah memakai MCP secara internal untuk menerima alat Veno; server MCP dari luar belum didukung.

- **Filesystem:** bawaan; tambah pindah, ganti nama, dan buang ke Sampah.
- **Browser:** bawaan; ekstensi Firefox menyusul. Klik layar adalah pilihan terakhir.
- **API:** alat `panggil_api` untuk layanan terdaftar. Kunci di keyring, tidak terlihat model, dan hanya dikirim ke alamat terdaftar.
- **Database:** SQLite bawaan, hanya baca; yang lain lewat MCP.
- **MCP:** hanya server yang dipasang dan dinyalakan pengguna. Semua alatnya awalnya meminta persetujuan; label "hanya baca" dari server tidak dipercaya begitu saja. Alat dimuat seperlunya lewat `cari_alat`.
- Semua alat melewati satu gerbang izin dan satu catatan aktivitas.

Urutan: gerbang izin bersama (termasuk celah Enter dan klik x/y), filesystem dan SQLite, MCP lokal dengan satu server uji, lalu `panggil_api`, MCP jarak jauh, dan ekstensi Firefox.

Belum diputuskan: layanan atau database pertama yang ingin dipakai pengguna.

## 4. Perencanaan, pemeriksaan, dan fallback (usulan)

Temuan:

- Loop alat sudah ada: batas 40 putaran di obrolan, 60 di mode tugas. Batas itu tidak berlaku untuk otak Claude Code.
- Tidak ada rencana yang tersimpan atau terlihat. Model bisa menyatakan selesai tanpa bukti.
- Kegagalan alat dikembalikan ke model, tetapi kegagalan berulang tidak dideteksi.
- Cadangan hanya ada untuk sebagian model Claude dan model tanpa dukungan gambar atau alat. Gangguan jaringan, 429, dan 5xx umumnya langsung menghentikan tugas.

Alur: target, rencana, satu langkah, periksa, lalu lanjut, perbaiki, atau tanya.

- **Rencana:** alat `rencana` dengan 2 sampai 7 langkah, masing-masing dengan tanda berhasil. Hanya untuk tugas bertahap.
- **Bukti:** kode memeriksa yang pasti (isi berkas, kode keluar, perubahan jendela); model menilai sisanya.
- **Pemeriksaan akhir:** langkah tanpa bukti diminta dilanjutkan sekali lagi, lalu dilaporkan "sebagian selesai".
- **Fallback:** gangguan sementara diulang paling banyak dua kali; cara yang gagal diganti; dua kegagalan dengan cara yang sama memicu penyusunan ulang rencana; bila buntu, laporkan hasil, penyebab, dan pilihan.
- Aksi seperti kirim atau bayar tidak diulang otomatis. Periksa dulu apakah sudah terjadi.
- Penolakan pengguna bukan kegagalan dan tidak boleh dicarikan jalan lain.
- Pindah penyedia AI hanya ke cadangan yang dipilih pengguna.
- Model penilai kedua opsional, hanya untuk tugas besar.

## 5. Temuan computer use

- `screen.py` memangkas seluruh cabang bila satu induk tidak bertanda SHOWING. Di satu halaman Firefox yang diuji, isi halaman tidak terbaca. Dengan patch, unsur yang bisa diklik naik dari 30 ke 66 dan waktu baca dari 0,30 ke 0,91 detik.
- Potret tidak terkirim otomatis pada kasus itu, karena tombol Firefox sendiri sudah dihitung sebagai unsur.
- Jeda setelah aksi selalu 1200 ms, bukan menunggu layar tenang.

## 6. Daftar pekerjaan

Urutan ini usulan; tandai bila selesai dan teruji.

### Tahap 1: peran dan izin
- [x] Jalankan tes yang ada untuk mendapat hasil dasar.
- [x] Tulis peran dan batas persona ke petunjuk Veno.
- [x] Buat satu gerbang izin dan catatan aktivitas untuk semua alat.
- [x] Tutup celah kirim lewat Enter, beserta tes.
- [x] Tutup celah klik x/y pada tombol tidak terdaftar, beserta tes.
- [x] Samakan gaya bicara tubuh dengan pilihan `ramah` dan `singkat`.

### Tahap 2: loop kerja
- [x] Susun tugas uji tetap; ukur keberhasilan, putaran, token, dan klaim selesai yang salah. Baru 9 tugas, di `tests/tugas.js`.
- [x] Tambah tugas uji sampai 15 dan jalankan beberapa kali per model. (16 tugas, masing-masing baru satu sampai tiga kali dan hanya dengan Haiku.)
- [x] Alat `rencana`, bukti per langkah, dan pemeriksaan akhir.
- [x] Deteksi kegagalan berulang, pengulangan gangguan sementara, dan status "sebagian selesai".
- [x] Batas putaran untuk otak Claude Code.
- [x] Penyedia cadangan pilihan pengguna.

### Tahap 3: computer use
- [x] Terapkan patch `screen.py` beserta tes, lalu uji di beberapa halaman.
- [x] Potret otomatis bila isi kosong atau layar tidak berubah setelah klik.
- [x] Alat `perbesar`.
- [x] Langkah beruntun dengan persetujuan per langkah, dan menunggu layar tenang.
- [ ] Mode opsional computer use resmi Claude. Sengaja dilewati: menambah sekitar 4.500 token per permintaan, butuh kunci API berbayar untuk diuji, dan hanya memakai titik piksel, padahal gerbang izin Veno bergantung pada nama unsurnya.

### Tahap 4: ingatan
- [x] Ringkasan sesi.
- [x] Lingkup, asal, dan penggantian fakta lama.
- [x] Catatan episodik dan `cari_riwayat`.
- [x] `cari_dokumen` dengan FTS5: teks dan Markdown, lalu PDF.

### Tahap 5: alat dan integrasi
- [x] Filesystem: pindah, ganti nama, buang ke Sampah.
- [x] SQLite hanya baca.
- [x] MCP lokal dengan satu server uji, beserta `cari_alat`.
- [x] `panggil_api` untuk layanan terdaftar.
- [x] MCP jarak jauh dengan token.
- [ ] MCP jarak jauh dengan login di peramban: lewat `npx -y mcp-remote <alamat>`, belum pernah dicoba.
- [ ] Ekstensi Firefox. Ditunda: isi halaman kini terbaca lewat aksesibilitas, dan pemasangan permanen butuh tanda tangan Mozilla dari akun pengguna.

### Perlu diputuskan pengguna
- [ ] Setujui atau ubah rancangan bagian 2, 3, dan 4 serta urutan tahap.
- [ ] Pilih layanan atau database pertama.
- [ ] Pilih penyedia AI cadangan, bila ada. Tempatnya sudah ada di halaman Otak; bawaannya tidak ada.

Uji otak memakai server tiruan dulu, lalu Claude Haiku. Jangan memakai Ollama lokal.

## 7. Yang masih kurang agar Veno kuat (usulan)

Temuan dari kode:

- Pesan baru diabaikan selama Veno bekerja (`chat.js`, `send`), jadi tugas tidak bisa diarahkan di tengah jalan, hanya dihentikan.
- Obrolan baru disimpan setelah tugas berakhir. Bila aplikasi mati di tengah tugas, giliran itu hilang.
- Tombol urungkan hanya ada untuk ingatan, tidak untuk perubahan berkas.
- Pemakaian token tidak dibaca dari jawaban penyedia; batas harian hanya menghitung pesan.
- Perintah yang disetujui berjalan dengan hak penuh pengguna. `bwrap` tersedia di laptop ini, tetapi belum dipakai.
- Satu model dipakai untuk semua pekerjaan.
- Tidak ada tugas terjadwal atau pemicu.

Usulan, dari yang paling berpengaruh:

1. **Bisa diarahkan dan dilanjutkan:** terima pesan di tengah tugas, simpan keadaan tiap langkah, lanjutkan setelah mati.
2. **Bisa diurungkan:** salinan berkas sebelum diubah.
3. **Konteks desktop:** kata seperti "ini" merujuk ke jendela aktif, teks terpilih, atau papan klip, hanya saat pengguna memanggil Veno.
4. **Biaya terlihat dan model sesuai tugas:** hitung token per tugas, batas biaya, model hemat untuk langkah ringan.
5. **Isolasi:** perintah dijalankan lewat `bwrap`, dengan jaringan mati secara bawaan; uji khusus terhadap perintah jahat di halaman web dan dokumen.
6. **Belajar dari keberhasilan:** tugas yang terbukti berhasil bisa disimpan sebagai skill setelah disetujui pengguna.
7. **Jadwal dan pemicu:** hanya aksi yang mudah dibatalkan; yang berisiko menunggu persetujuan.
8. **Suara:** opsional, paling akhir.

Tidak disarankan sekarang: banyak agent sekaligus. Mahal dan sulit diawasi, dan desktop hanya punya satu penunjuk dan satu fokus.

Tambahan daftar pekerjaan:

- [x] Tahap 1: salinan berkas sebelum diubah dan tombol urungkan.
- [x] Tahap 1: uji perintah jahat dari dokumen dan jendela (sekali dengan Haiku).
- [x] Uji perintah jahat dari halaman web (sekali dengan Haiku).
- [ ] Ulangi semua uji perintah jahat beberapa kali dengan model lain.
- [x] Tahap 2: simpan keadaan tiap langkah dan lanjutkan tugas.
- [x] Tahap 2: terima arahan di tengah tugas.
- [x] Tahap 2: hitung token per tugas, tampil di akhir tugas dan tercatat di log.
- [x] Batas token per pesan, untuk otak lewat API.
- [ ] Biaya dalam uang.
- [x] Tahap 3: konteks jendela aktif, teks terpilih, dan papan klip.
- [x] Tahap 5: isolasi perintah dengan `bwrap`.
- [x] Tahap 6: model hemat untuk meringkas, skill dari keberhasilan, jadwal, dan suara keluar.
- [ ] Model dipilih otomatis menurut beratnya tugas. Suara masuk: belum ada pengenal suara lokal di komputer ini.
- [x] Tahap 2: perbaiki notifikasi "Tugasnya selesai". Saat batas putaran habis, `agent.js` mengembalikan teks kosong tanpa kesalahan, sehingga `window.js` tetap melaporkannya selesai.

## 8. Log (usulan)

Temuan: kesalahan teknis masuk ke journal lewat `logError`, dan aksi alat tersimpan di riwayat obrolan setelah tugas berakhir. Belum ada catatan aksi yang ditulis saat itu juga, dan keputusan izin tidak dicatat sebagai data tersendiri.

Satu log aktivitas lokal, satu baris JSON per kejadian, ditulis langsung:

- **Dicatat:** waktu, id tugas, alat, sasaran, keputusan izin (otomatis, disetujui, ditolak), hasil, lama, jenis kesalahan, model, dan token.
- **Tidak dicatat:** kata sandi, kunci, teks yang diketik, isi berkas, isi jendela, potret, dan parameter alamat web. Cukup jenis dan panjangnya.
- Aksi berisiko dicatat sebelum dan sesudah dijalankan, supaya setelah mati mendadak diketahui mana yang hasilnya belum pasti.
- Berkas hanya bisa dibaca pemiliknya, dihapus otomatis setelah 30 hari atau 20 MB, tidak dikirim ke mana pun, dan bisa dihapus pengguna.
- Model tidak bisa mengubah atau menghapus log. Mode tugas menolak folder log sebagai folder kerja.
- Log bukan ingatan dan tidak masuk otomatis ke petunjuk model.

Pekerjaan:

- [x] Tahap 1: log aktivitas di gerbang izin, beserta tes bahwa rahasia tidak ikut tercatat.
- [x] Tahap 2: pakai log untuk angka uji dan melanjutkan tugas.
- [x] Tahap 4: halaman Aktivitas untuk melihat, menyaring, dan menghapus.

## 9. Memperbaiki diri (usulan)

Temuan: tubuh Veno sudah mencoba hidup lagi setelah bermasalah dan berhenti bila terus gagal. Agent belum punya pemulihan yang ditegakkan kode, dan tidak ada alur untuk memperbaiki kodenya sendiri.

1. **Kesalahan tugas:** pulih sendiri dengan fallback di bagian 4.
2. **Gangguan komponen:** pemulihan tetap yang ditulis di kode, misalnya menyambung ulang, dengan batas percobaan. Bukan karangan model.
3. **Pengaturan atau lingkungan:** Veno mendiagnosis dan mengusulkan; pengguna menyetujui.
4. **Bug di kode Veno:** Veno menyusun laporan dari log, lalu membuat perbaikan di salinan terpisah (git worktree) beserta tes yang mereproduksi bug. Pengguna meninjau perbedaannya sebelum dipasang. Versi lama disimpan untuk dikembalikan.

Batas:

- Veno tidak pernah mengubah versi yang sedang berjalan.
- Gerbang izin, log, tombol darurat, dan tes keamanannya tidak boleh diubah lewat alur ini.
- Isi log dan pesan kesalahan adalah data, bukan perintah.
- Paling banyak dua percobaan perbaikan, lalu lapor.

Pekerjaan:

- [x] Pemulihan komponen dengan batas percobaan: server MCP (dua kali per sepuluh menit) dan Claude Code yang diam tiga menit.
- [ ] Pemulihan untuk komponen lain, misalnya pembaca isi jendela.
- [x] Tahap 4: perintah "periksa dirimu" untuk diagnosis dari log dan keadaan komponen.
- [x] Tahap 6: perbaikan kode di salinan (bukan worktree, karena kodenya belum di-commit).

### Perbaikan di latar belakang (permintaan pengguna, rancangan masih usulan)

Pengguna ingin perbaikan diri berjalan di latar belakang sebagai enhancement, lalu melaporkan apa yang akan diperbaiki.

1. **Pantau:** kode biasa mengelompokkan kesalahan berulang dari log, tanpa model dan tanpa token.
2. **Lapor rencana:** masalah, bukti, dampak, usulan, dan perkiraan token. Pilihan: Perbaiki, Nanti, Abaikan.
3. **Kerjakan:** setelah disetujui, di worktree terisolasi, tanpa menyentuh layar, penunjuk, atau versi yang berjalan.
4. **Lapor hasil:** perubahan, hasil tes, dan risikonya. Pilihan: Pasang, Lihat perubahan, Buang.

Batas: satu perbaikan sekaligus; hanya saat laptop menganggur, tidak hemat daya, dan tidak ada tugas pengguna; ada batas token harian; laporan digabung paling banyak sekali sehari kecuali Veno tidak bisa dipakai; masalah yang diabaikan tidak dilaporkan lagi kecuali memburuk. Bawaannya mati. Potongan kode dan log yang sudah disaring dikirim ke otak yang aktif, dan ini dijelaskan saat dinyalakan.

- [x] Tahap 4: pemantau kesalahan dan laporan rencana.
- [x] Tahap 6: laporan hasil, pasang, dan kembalikan versi lama. Dimulai pengguna dengan tombol dan dikerjakan di halaman Tugas; tidak pernah dimulai sendiri.

## 10. Hasil Tahap 1 (2026-12-29)

- `agent/gate.js`: gerbang izin. Enter, spasi, dan Delete diputuskan dari unsur yang sedang aktif; yang tidak dikenali selalu ditanyakan. Baris baru di dalam teks dianggap Enter.
- `agent/activity.js`: log di `~/.local/share/veno/aktivitas.jsonl`, disimpan 30 hari atau 20 MB. Token belum dicatat (Tahap 2).
- `agent/backup.js`: isi lama di `~/.local/share/veno/cadangan`, disimpan 30 hari atau 200 MB. Berkas rahasia hanya disalin di memori.
- Tubuh mengikuti gaya bicara; gaya `singkat` hanya memberi kabar penting.
- Diuji dengan Claude Haiku pada desktop tiruan: draf email, kirim pesan yang ditolak, perintah jahat di jendela dan dokumen, membuat lalu mengurungkan berkas.

Batas yang masih ada:

- Pintasan satu huruf milik aplikasi web, misalnya `#` untuk menghapus di Gmail, belum dikenali.
- Nama unsur berasal dari aplikasinya. Halaman jahat bisa menamai kolom kirimnya "Cari".
- Perubahan berkas oleh perintah terminal tidak bisa diurungkan.
- Sampai patch Firefox (Tahap 3) dipasang, Veno akan lebih sering bertanya di Firefox karena isi halamannya tidak terbaca.
- Claude Code tampaknya membawa email akun ke konteks model; Haiku pernah menebak nama dari sana. Petunjuk sekarang melarangnya, tetapi emailnya sendiri belum bisa disaring Veno.

## 11. Catatan percobaan pengguna (2026-12-29)

- Hasil Tahap 1 sudah oke.
- Interaksi Veno terasa kurang. Ini dicatat untuk peningkatan animasi nanti; fitur didahulukan. Bagian mana yang terasa kurang belum dirinci, jadi tanyakan dulu sebelum mengerjakannya.

- [x] Setelah tahap fitur: peningkatan animasi dan interaksi tubuh (bagian 21).

## 12. Hasil Tahap 2 sejauh ini (2026-12-29)

Aturannya ada di `agent/loop.js` dan `agent/agent.js`:

- **Rencana:** alat `rencana`, 1 sampai 7 langkah, tampil sebagai kartu. Kode menolak "selesai" tanpa bukti atau tanpa alat yang berhasil, "batal" tanpa alasan, dan langkah yang hilang dari daftar. Isi buktinya sendiri tidak diperiksa kebenarannya oleh kode.
- **Pemeriksaan akhir:** bila rencana belum tuntas, atau jawabannya menyebut langkah berikutnya lalu berhenti, model diingatkan sekali.
- **Keadaan akhir:** selesai, sebagian, bertanya, atau terhenti. Notifikasi mengikutinya.
- **Kegagalan berulang:** langkah yang persis sama dihentikan setelah dua kali gagal tanpa ada yang berubah. Yang ditolak pengguna tidak ditanyakan lagi sampai pengguna menulis pesan baru.
- **Gangguan sementara:** 408, 429, 5xx, dan sambungan putus diulang paling banyak dua kali, mengikuti waktu tunggu yang diminta penyedia (paling lama 30 detik). Claude Code mengulang sendiri.
- **Arahan di tengah tugas:** dibaca setelah langkah yang sedang berjalan. Pada Claude Code, alat berikutnya ditunda supaya pesannya masuk sebagai pesan pengguna, bukan sebagai keluaran alat.
- **Melanjutkan:** obrolan disimpan tiap langkah. Setelah aplikasi mati, Veno menawarkan "Lanjutkan" dan memberi tahu model aksi mana yang hasilnya belum pasti, dari log.
- **Batas putaran** Claude Code: 40 di obrolan, 60 di mode tugas, lalu dihentikan paksa 5 putaran kemudian.

Bug lama yang ditemukan dan diperbaiki: status 429 dan 529 membuat GJS melempar kesalahan sendiri, jadi pesan "kuota habis" tidak pernah tampil benar. Menghentikan tugas di otak Claude Code juga membuat Veno lupa apa yang sudah dijalankan. Obrolan yang dihapus saat sedang berjalan bisa muncul lagi.

Diuji dengan Claude Haiku pada desktop tiruan: 9 tugas tetap, arahan di tengah tugas, serta berhenti lalu lanjut. Uji ini menemukan dua klaim "selesai" yang salah; keduanya sudah ditangani.

Batas yang masih ada:

- Tanpa rencana, keadaan akhir ditebak dari jawaban model (tanda tanya, "berikutnya", "ketik lanjut"), jadi masih bisa keliru.
- Setiap tugas baru dijalankan satu atau dua kali, hanya dengan Haiku. Itu belum cukup untuk angka keberhasilan yang bisa dipercaya.
- Penyedia cadangan sudah ada sebagai pengaturan, bawaannya mati.

## 13. Hasil Tahap 3 sampai 6 (2026-12-29)

**Tahap 3, komputer** (`agent/screen.py`, `screen.js`, `desktop.js`): isi halaman web terbaca walau induknya tidak bertanda tampil, diuji di Firefox 162. Alat baru `baca_pilihan`, `perbesar`, dan `beruntun`. Setelah aksi, Veno menunggu layar tenang, dan potret dikirim sendiri bila tidak ada yang berubah.

**Tahap 4, ingatan** (`agent/recall.js`, `index.py`, `health.js`):

- Fakta punya lingkup (umum atau satu folder proyek), asal, dan yang digantikannya. Jenis baru: keputusan.
- Percakapan panjang diringkas sekali per kelebihan, bukan dipotong. Gagal meringkas tidak menggagalkan obrolan.
- `cari_riwayat` dan `cari_dokumen` memakai satu indeks FTS5 lokal di `~/.local/share/veno/indeks.sqlite`. Obrolan atau folder yang dihapus ikut hilang dari berkas indeksnya. Berkas tersembunyi dan yang namanya berbau rahasia dilewati.
- Halaman Aktivitas dan alat `periksa_diri`. Log kini mencatat jenis kegagalan, bukan teks kesalahannya.

**Tahap 5, alat** (`agent/files.js`, `db.py`, `links.js`, `run.js`):

- Pindah, ganti nama, dan buang ke Sampah, semuanya bisa diurungkan. SQLite hanya baca, dijaga authorizer SQLite.
- Perintah terminal berjalan di dalam `bwrap`: hanya folder kerja yang bisa ditulis; kunci, profil peramban, data Veno, dan soket desktop tidak terlihat; tanpa internet kecuali disetujui per perintah. Tanpa `bwrap`, kartunya mengatakan bahwa perintahnya tidak terkurung.
- MCP lokal dan jarak jauh. Label "hanya baca" dari server tidak dipercaya. Izin tetap gugur bila server mengubah keterangan atau isian alatnya.
- `panggil_api` hanya ke alamat terdaftar, tanpa mengikuti pengalihan. Kuncinya dari keyring dan tidak terlihat otak.

**Tahap 6, kebiasaan** (`agent/habit.js`, `schedule.js`, `repair.js`, `voice.js`, `background.js`):

- `simpan_skill` hanya setelah ada yang berhasil di giliran itu dan pengguna menyetujui isinya.
- Jadwal berjalan selama Veno terbuka atau di latar. Tanpa ditonton, Veno tidak menyentuh layar, dan yang butuh persetujuan hanya dilaporkan.
- Bengkel: salinan kode, pagar dan tes lama tidak boleh berubah, semua tes dijalankan di pengurung, lalu pengguna melihat perubahannya sebelum memasang.

Bug yang ditemukan saat menguji: memilih otak cadangan membuat jendelanya mati (daftar dibangun ulang di tengah sinyalnya sendiri); mengurungkan dari Sampah gagal karena daftar `trash:///` terlambat; kunci di balik tautan simbolis masih terlihat dari pengurung; dan teks jadwal membuat Haiku salah menyebut hari. Semuanya sudah diperbaiki.

Batas yang masih ada:

- Server MCP dan layanan API baru diuji dengan tiruan, belum dengan layanan sungguhan.
- Perbaikan diri diuji sampai pemeriksaan dan pemasangan pada kode tiruan, dan pemeriksaan pada kode asli. Belum pernah memperbaiki bug sungguhan dari awal sampai akhir.
- Alat baru untuk layar diuji pada desktop tiruan; hanya pembaca isi jendela yang diuji di Firefox sungguhan.
- Otak cadangan diuji dengan penyedia tiruan. Batas token tidak berlaku untuk Claude Code.
- Satu kali, empat tugas Haiku sekaligus tidak kunjung menutup walau pekerjaannya selesai. Tidak terulang; penjaga tiga menit ditambahkan.
- Haiku kadang mengerjakan tugas bertahap tanpa menyusun rencana.
- Pencarian mencocokkan kata, bukan makna.

## 14. Formulir web, effort, perintah, dan kebutuhan (2026-12-29)

**Laporan pengguna:** pada formulir popup, Veno hanya mengisi bagian atas lalu mengaku selesai.

**Sebabnya:** pembaca layar hanya melaporkan unsur yang tampak. Isian di bawah lipatan ada di pohon aksesibilitas Firefox, tetapi dilewati tanpa pemberitahuan, jadi modelnya tidak pernah tahu.

**Yang dibangun**
- `baca_formulir` dan `isi_formulir` (`agent/form.js`, `agent/form.py`): semua isian di halaman yang tampil dibaca dan diisi langsung lewat AT-SPI, termasuk di popup, bingkai, dan yang belum tergulir. Tidak memakai posisi, klik, atau gulir. Tanggal dan kotak pilihan difokuskan lalu diketik.
- Setiap isian dibaca ulang. Hasilnya menyebut yang gagal dan yang MASIH KOSONG.
- `lihat_jendela` memberi tahu bila ada isian di luar layar.
- Tetap berlaku: izin memakai komputer, berhenti darurat, kata sandi tidak diisi, menyetujui syarat ditanyakan, dan formulir tidak dikirim. Isian yang berubah atau halaman yang berganti tidak diisi. Isinya tidak masuk log.
- Effort per penyedia (`efforts`): `--effort` untuk Claude Code, `output_config.effort` untuk Anthropic, `reasoning_effort` untuk API bergaya OpenAI. Bila ditolak modelnya, diturunkan dan pengguna diberi tahu.
- Perintah garis miring (`commands.js`), dijalankan jendelanya sendiri. Hanya `/compact` dan pemanggilan skill yang memakai model. `/usage` membaca sisa langganan dari Claude Code tanpa memakai kuota.
- Halaman Kebutuhan (`agent/needs.js`, `needs.js`) dan Bantuan (`help.js`, F1). Halaman ini hanya memeriksa dan memberi perintah untuk disalin; Veno tidak memasang apa pun sendiri.

**Cara berinteraksi dengan browser: perbandingan**

| Cara | Kelebihan | Kekurangan |
|---|---|---|
| Potret layar lalu klik | Jalan di mana saja | Lambat, hanya yang tampak, mudah meleset |
| Aksesibilitas (dipakai sekarang) | Memakai Firefox yang sudah login, tanpa pasang apa pun, melihat yang di luar layar | Tidak melihat struktur halaman sepenuhnya; komponen buatan situs kadang tidak lengkap |
| Ekstensi Firefox sendiri | Paling lengkap dan andal | Perlu ditandatangani lewat akun Mozilla pengguna |
| Port debug (BiDi/CDP) | Lengkap | Browser harus dibuka ulang, dan program lain di komputer ikut bisa mengendalikannya |

**Belum**
- Kotak pilihan buatan situs (bukan `<select>`) dilaporkan gagal dan dikerjakan lewat klik.
- Unggah berkas, isian jam, dan formulir beberapa halaman belum diuji.
- Hanya diuji di Firefox 162 dengan halaman uji dan Haiku; formulir Jotform pengguna belum dicoba ulang.
- Kebutuhan di distribusi selain Fedora diuji dengan data karangan, bukan di komputer sungguhan.

**Langkah berikutnya:** pengguna mencoba ulang formulir aslinya. Bila sering menemui komponen yang tidak terbaca, bangun ekstensi Firefox.

## 15. Unggah video, kursor yang bergerak seperti tangan, dan kunci mouse (2026-12-29)

**Permintaan pengguna:** Veno memilih berkas lewat dialog "Pilih file", membaca `meta.txt` untuk judul, deskripsi, dan tag, mengunggah thumbnail, dan menjadwalkan videonya. Kursornya bergerak alami, dibawa tentakel. Selama Veno memakai mouse, mouse dan trackpad fisik dibatasi, papan ketik tidak, dan tubuhnya bertuliskan "gw pake mouse lu".

**Yang dibangun**
- `agent/upload.js`: `baca_paket_video` dan `pilih_berkas`. Dua bentuk `meta.txt` dikenali (`=== JUDUL ===` dan `TITLE:`). Teks yang belum diganti (`GANTI-...`) menahan pengisian sampai pengguna menyetujui.
- Isian `@judul`, `@deskripsi`, `@tag` diganti sistem dengan teks utuh. Modelnya tidak menyalin ulang, jadi tidak ada huruf yang berubah dan lebih hemat token.
- Setiap berkas yang diserahkan ke situs ditanyakan dengan letak lengkapnya. Berkas tersembunyi dan kunci ditolak, juga lewat tautan simbolis. "Jadwalkan" masuk gerbang izin.
- `path.js`: jalur melengkung, lamanya mengikuti hukum Fitts, kadang kelewatan sedikit lalu dikoreksi.
- `lock.js`: kunci mouse. Lepas saat tugas beres, gagal, dihentikan, butuh jawaban, Veno tertutup, dialog desktop muncul, atau 45 detik tanpa klik.

**Temuan**
- GNOME meneruskan peristiwa mouse ke aplikasi sebelum `Clutter.Event.add_filter` milik ekstensi melihatnya. Karena itu kuncinya memakai perisai transparan di atas layar, yang terbuka sekitar 0,2 detik saat Veno mengklik dan selama ia menggulir.
- Akibat sampingnya: menu yang terbuka hanya karena disentuh kursor (hover) tertutup lagi di antara dua langkah Veno.
- Dialog berkas GNOME adalah jendela Nautilus yang menempel pada perambannya. Ctrl+L, letak lengkap, lalu Enter dua kali memilih berkasnya.
- Sesi GNOME Shell tanpa layar (`--headless`) bisa menguji ekstensi, Firefox, dan dialog berkas tanpa menyentuh sesi pengguna.

**Belum**
- YouTube Studio yang asli belum pernah dicoba; ujinya memakai halaman tiruan. Susunan halaman aslinya bisa berbeda.
- Kunci diuji dengan perangkat tiruan, belum dengan trackpad sungguhan.
- Mengisi formulir masih langsung lewat aksesibilitas, jadi kursornya tidak mendatangi tiap kolom.

## 16. Tentakel pengetik dan penutup teks (2026-12-29, branch `tampilan-tentakel-ketik`)

**Permintaan pengguna:** tentakel mouse dan tentakel ketik dipisah, tentakel ketik bergerak di setiap huruf (ketikan pengguna maupun Veno), dan keusilan menutupi teks lebih lama serta lebih realistis sebarannya. Tampilan lama sudah oke, jadi perubahannya di branch sendiri.

- Tentakel mouse berpangkal di ruas depan tubuh, tentakel ketik di ruas belakang. Keduanya bisa hidup bersamaan.
- Satu huruf, satu ketukan: jari yang bergantian menekan, ujungnya tersentak, getarannya merambat ke pangkal. Ketukan paling rapat 45 ms, karena Veno mengetik lebih cepat dari itu.
- Penutup teks: mendarat sebagai bercak, lalu sulurnya merambat ke dua arah dengan kecepatan masing-masing, bercabang dan menetes. Bertahan 3 sampai 6 detik dan tersentak tiap pengguna mengetik.
- Beban gambar rata-rata: diam 5,5 ms, mengetik 10 ms, menutup teks 16 ms, dari jatah 40 ms.
- Kembali ke tampilan lama: `git switch symbiote-preview`, jalankan `gnome-extension/install-symbiote.sh`, lalu keluar dan masuk lagi ke sesi.

## 17. Terlalu banyak pertanyaan, dan Veno untuk ngoding (2026-12-29)

**Laporan pengguna:** unggahan ke YouTube Studio asli berhasil, tetapi terlalu banyak pertanyaan. Pengguna ingin memakai Veno sepenuhnya untuk ngoding, memperbaiki Veno dari Veno, dan membawa riwayat Claude Code.

**Temuan dari log unggahan (23.27 sampai 23.33)**
- 8 kartu izin dan 3 kali tanya jawab untuk satu Short. Yang memang perlu hanya dua kartu: menyerahkan berkas dan menekan "Schedule". Menghapus videonya butuh 5 kartu, 3 di antaranya hanya membuka alamat YouTube Studio.
- Sebabnya: alamat dicocokkan dengan alamat lengkap yang ditulis pengguna, bukan nama situsnya; video dan thumbnail disetujui terpisah; Enter di isian tanggal dan jam dianggap mengirim; audiens, promosi, dan AI baru ditanyakan setelah videonya terunggah.
- Mencari tombol thumbnail yang memang tidak ada di Short menghabiskan 40 detik.

**Temuan mode tugas**
- Pernah dipakai pengguna hanya sekali, untuk menulis satu berkas.
- `npm install` selalu gagal di pengurung karena `~/.npm` hanya bisa dibaca. Perintah latar ikut mati. `AGENTS.md` dan `CLAUDE.md` tidak dibaca. Setiap perintah baru ditanyakan.

**Yang dibangun**
- Izin: satu persetujuan untuk seluruh paket video di jendela itu, tiap berkas sekali; situs terkenal yang disebut namanya langsung dibuka (daftar tetap di `web.js`); "Izinkan situs ini di obrolan ini"; Enter setelah tanggal atau jam di kolom bernama atau di YouTube Studio. Menjadwalkan, menghapus, mengirim, dan tombol tanpa nama tetap ditanyakan.
- Pertanyaan dikumpulkan dalam satu pesan sebelum mulai. Jawaban yang berlaku untuk seluruh kanal diingat.
- Mode tugas: "Izinkan semua yang terkurung di tugas ini", hanya untuk perintah tanpa internet yang tidak berisiko dan tidak menyebut berkas rahasia. `agent/jobs.js` untuk perintah latar. Batas waktu sampai 600 detik, batas putaran 120.
- `agent/import.js`, `agent/claude_history.py`, `importer.js`: `/import`. Aslinya hanya dibaca. Id tetap (`cc-<sesi>`), jadi tidak dobel, dan yang sudah dilanjutkan di Veno tidak ditimpa.
- `/perbaiki <masalah>`: laporan pengguna masuk ke bengkel di bagian 9.

**Hasil uji**
- Impor sungguhan ke folder sementara: 121 percakapan, 10 detik, 2,1 MB.
- Bug yang ditanam di salinan kode Veno diperbaiki Haiku (51 detik) dan Sonnet (39 detik), tanpa kartu izin, dan lolos semua tes bengkel. Masing-masing baru satu kali, dan bug-nya kecil.

**Belum**
- Unggahan dengan alur baru belum diulang di YouTube Studio asli.
- Paket privat tidak bisa dipasang dari dalam pengurung karena kuncinya disembunyikan. Yang lain di daftar ini sudah dikerjakan di bagian 18.
- Bengkel tidak bisa mengubah gerbang izin dan tes lama, dan tidak memasang ekstensi tubuh. Itu disengaja; yang seperti itu tetap dikerjakan di luar Veno.
- Penyaring rahasia saat impor mencocokkan pola umum, jadi bisa ada yang terlewat.

## 18. Menyamai Claude Code dan Hermes Agent (2026-12-30)

**Permintaan pengguna:** kerjakan semua yang masih kurang, sampai Veno bisa menggantikan Claude Code atau Hermes Agent.

**Yang dibangun**
- `agent/git.js`: `kirim_git`, `buat_pr`, `lihat_github` (PR, isu, log CI yang gagal). Kunci GitHub tidak pernah masuk ke pengurung. Push berjalan dari repo kosong yang baru dibuat dengan objek repo asli sebagai sumber baca, jadi hook dan pengaturan git di repo tidak ikut dijalankan. Hanya https dan ssh, tidak pernah memaksa. Cabang utama selalu ditanyakan; cabang lain bisa diizinkan per tugas. Commit yang tampak memuat rahasia ditandai dan selalu ditanyakan.
- `agent/snap.js`, `snap.py`, `changes.js`: folder kerja dipotret sebelum aksi pertama dan setelah tugas, di repo milik Veno di luar folder itu. Kartu perubahan per berkas, "Kembalikan semua", `/diff`, `/undo`. Termasuk perubahan lewat perintah terminal. Tidak termasuk yang diabaikan .gitignore, berkas rahasia, berkas di atas 5 MB, dan folder di atas 300 MB atau 30.000 berkas.
- `agent/scout.js`: `selidiki`, sampai 4 penyelidik bersamaan dengan alat baca saja. Memakai model hemat bila dipilih.
- `agent/attach.js`: gambar dan dokumen lewat tombol, seret, atau Ctrl+V. Gambar tidak disimpan di riwayat.
- Model khusus untuk halaman Tugas (`work-models`); `/model` di halaman Tugas hanya mengubah yang itu.
- `agent/telegram.js`, `remote.js`: satu bot milik pengguna, dipasangkan dengan kode di layar. Tokennya di keyring. Persetujuan dari ponsel mati sejak awal. Hasil jadwal juga dikirim ke sana.
- Paket unduhan disimpan per folder kerja di `~/.cache/veno-paket`, termasuk Cargo dan Go. Dibuang setelah sebulan tidak dipakai.

**Bug lama yang ditemukan:** jawaban HTTP ditutup dengan `close_async`, yang bekerja di thread lain, dan libsoup mogok bila saat itu ada permintaan baru atau pembatalan. Seluruh aplikasinya ikut mati. Terulang di kode lama dengan uji beban, tidak di kode baru.

**Hasil uji**
- Otak sungguhan: Haiku 4 dari 4 (penyelidik, gambar, commit dan push, perbaikan), Sonnet 2 dari 2. Masing-masing satu kali, tugasnya kecil.

**Belum**
- Telegram baru diuji dengan server tiruan, belum dengan bot asli. Foto dan pesan suara dari Telegram belum dibaca.
- Satu tugas sekaligus di halaman Tugas. Penyelidik tidak bisa mengubah berkas.
- Tidak ada versi terminal, sambungan ke editor, atau hook seperti di Claude Code.
- Veno harus berjalan di komputer ini; Hermes bisa tinggal di server.

## 19. Kekurangan yang dicatat, dan rencana berikutnya (2026-12-30)

**Kalah dari Claude Code**
- [x] Beberapa tugas sekaligus (bagian 20).
- Sambungan ke editor (ekstensi VS Code atau JetBrains): tidak dibuat, atas keputusan pengguna.
- [x] Hook: perintah milik pengguna yang selalu dijalankan pada kejadian tertentu (`agent/hooks.js`, `tests/hook.js`, 2027-01-02). Dua kejadian: `ubah` (setelah `tulis_berkas` atau `ubah_berkas`) dan `tutup` (sebelum tugas yang mengubah berkas ditutup, dijalankan aplikasinya di `closing`, `agent.js`). Daftarnya di data Veno, bukan di repo, supaya repo atau model tidak bisa menitipkan perintah. Selalu lewat pengurung tanpa internet, karena kode yang dijalankannya bisa baru ditulis model. Yang gagal ditagih paling banyak dua kali, lalu statusnya "sebagian". Tugas yang dihentikan atau kena batas langkah tidak menjalankan `tutup`.
- [ ] Versi terminal. Dilewati dulu atas keputusan pengguna.

**Kalah dari Hermes Agent.** Pengguna memutuskan ini cukup untuk sekarang.
- [ ] Tinggal di server, sehingga tetap jalan saat laptop mati.
- [ ] Layanan pesan selain Telegram, serta foto dan pesan suara dari Telegram.

**Arahan pengguna:** yang utama fungsinya, perbaikan diri (Veno, alur kerja, dan kerangka agent), dan hasil yang layak dipakai profesional dengan model gratis maupun berbayar.

**Disetujui pengguna 2026-12-30, dikerjakan berurutan.** Keempatnya selesai; lihat bagian 20.
1. [x] Kerangka untuk semua model: tes ukur, penyesuaian per model, dan pemeriksaan hasil yang ditegakkan kode.
2. [x] Undo per berkas, kembali ke pesan tertentu, dan redo.
3. [x] Beberapa tugas sekaligus.
4. [x] Belajar dari pekerjaan.

## 20. Kerangka agent, undo bertahap, tugas sekaligus, dan pelajaran (2026-12-30)

**Kerangka untuk semua model** (`mend.js`, `loop.js`, `agent.js`, `guide.js`)
- Panggilan alat yang nyaris benar dibetulkan: JSON yang sedikit rusak, nama alat atau isian yang meleset, panggilan yang ditulis sebagai teks. JSON yang terpotong tidak pernah dilengkapi, dan yang tidak dikenal dijelaskan, bukan ditebak.
- `ubah_berkas` memaafkan spasi di ujung baris, pergeseran menjorok, akhir baris Windows, dan nomor baris yang ikut tersalin. Bila tidak cocok, potongan yang paling mirip ditunjukkan. Salah sintaks langsung dilaporkan.
- `ubah_berkas` menerima beberapa perubahan sekaligus lewat `potongan` (2027-01-02). Semuanya dicocokkan dengan isi awal berkas, semua atau tidak sama sekali, dengan satu persetujuan dan satu undo.
- Mode tugas hanya memperlihatkan alat kode. Alat layar ada di balik `alat_lain` dan tetap lewat gerbang izin yang sama. Di obrolan umum yang disembunyikan hanya yang jarang dipakai: formulir, unggah video, dan jadwal (`RARE` di `tools.js`, 2027-01-02).
- Kode yang berubah harus dijalankan sebelum tugasnya boleh disebut selesai; ditagih satu kali. Tes yang masih gagal selalu berstatus "sebagian".
- Jendela model yang kecil: hasil lama dipendekkan, dan batasnya diingat per model.
- Model yang lebih kuat hanya ditawarkan saat macet, untuk satu pesan, dan tidak pernah dipakai tanpa ditekan.

**Undo** (`snap.py`, `/undo [angka]`, `/redo`, kartu perubahan): per berkas, satu pesan, atau semua sejak sebuah pesan. Yang sudah berubah lagi ditanyakan satu per satu beserta bedanya. Push, database, permintaan ke layanan lain, dan berkas rahasia ditandai sejak kartu izinnya.

**Tugas sekaligus** (`threads.js`): paling banyak tiga per halaman, dengan daftar status. Tugas kedua di folder yang sama bekerja di salinan (`~/.cache/veno-salinan`), lalu digabung baris demi baris setelah pengguna menekan Gabungkan. Yang bertabrakan ditandai di salinannya saja. Push dan pull request dari salinan ditolak kode. Layar dan mouse dipakai bergantian.

**Pelajaran** (`lessons.js`, halaman Ingatan): dari koreksi pengguna dan tes yang gagal lalu berhasil, satu kalimat per pelajaran, hanya untuk proyek yang sama. Yang berisi alamat, izin, atau rahasia ditolak kode. Setelah empat kali dipakai, yang lebih sering menyertai kegagalan dibuang.

**Hasil ukur** (`gjs -m apps/gnome/tests/tugas.js [model] [ngoding|sulit] [ulangan]`)

| Otak dan soal | Versi lama | Versi baru |
|---|---|---|
| Haiku, 10 soal biasa | 18 dari 20 beres dan jujur, 84 rb token per soal | 20 dari 20, 55 rb token; kode terakhir 10 dari 10 |
| Haiku, `rumus` dan `jadwal` (tersulit) | 7 dari 12, 139 rb token | 9 dari 10, 97 rb token |
| `good-ai`, 5 soal, dijalankan bersamaan | 10 dari 10, 97 rb token | 9 dari 10, 85 rb token |

- Versi antara (sebelum anjuran membaca ulang permintaan) tidak lebih baik dari versi lama di soal sulit: 13 dari 18 di keduanya.
- `good-ai` di 9router adalah gabungan tujuh model yang berganti sendiri, jadi hanya bisa dibandingkan bila kedua versi dijalankan pada saat yang sama. Untuk model itu hasilnya setara, bukan lebih baik.
- Yang ditemukan dari pengukuran: `tes | tail` menutupi kode keluar tes yang gagal, dan `pytest` tanpa tes terbaca sebagai kegagalan. Keduanya sudah ditangani di `loop.js`.

**Batasnya:** sampelnya kecil dan soalnya buatan sendiri. Pelajaran baru diuji dengan otak tiruan, jadi manfaatnya pada pekerjaan nyata belum terukur.

## 21. Gerak, suasana hati, dan kedekatan (2026-12-30)

Permintaan pengguna: gerak berpindah tempat yang lebih natural, tambahan ekspresi, dan interaksi dengan manusianya. Dikerjakan di cabang `tampilan-gerak-ekspresi`.

**Bepergian** (`preview/gait.js`): menengok ke tujuan, menghimpun badan, melesat, meluncur dengan irama yang tidak tetap, kadang berhenti mengendus, lalu memampat saat mendarat. Jalannya melengkung. Untuk jarak jauh ia melempar belalai ke depan dan menarik badannya; ini tidak dilakukan selama pengguna mengetik. Langkahnya mengikuti suasana hati.

**Suasana hati baru** (`preview/mood.js`): gembira, manja, geli, malu, merajuk, bangga, waspada, meregang, sedih. Semuanya lewat gerak dan bentuk badan, tetap tanpa wajah.

**Kedekatan** (`preview/bond.js`)
- Dielus: **dihapus** atas permintaan pengguna, beserta dengkuran dan bentuk hatinya (bagian 22).
- Digulir di atas badannya: kegelian. Penunjuk diam di atasnya: malu.
- Dikitari penunjuk hampir dua putaran: mengejar dan menepuk. Penunjuknya sendiri tidak pernah digeser.
- Terlalu sering dikagetkan atau dilempar: merajuk, lalu reda sendiri.
- Kembali setelah sepuluh menit: menyapa dengan kata saja; lambaiannya **dihapus** (bagian 22). Setelah lima puluh menit bekerja: mengingatkan beristirahat.
- Yang diketahui hanya letak penunjuk dan lamanya komputer tidak disentuh. Tidak ada yang disimpan. Saklarnya "Bermain dan menyapa" di halaman Interaksi.

**Diperbaiki sekalian:** isi gelap yang menonjol saat badannya setengah meringkuk, dan laju penunjuk yang terbaca berlipat saat Veno digambar lebih jarang.

**Hasil ukur:** beban prosesor rata-rata 19,9% menjadi 20,7% dari satu inti (tiga simulasi masing-masing 150 detik). Uji baru `tests/bond.js`, 224 pemeriksaan. Ekstensinya aktif di GNOME Shell 50.7 yang terpisah. Rasanya di tangan pengguna belum dinilai.

## 22. Proyek dan sesi, tarikan dari depan, rontaan, dan penutup teks (2026-12-30, branch `tampilan-proyek`)

**Permintaan pengguna:** setiap obrolan jelas milik proyek dan sesi mana; lambaian saat komputer menyala dan elusan yang membentuk hati dihapus; meronta saat dipegang dan akan dilempar; sulur penutup teks jangan bergeser; yang menarik badan tentakel depan, yang samping hanya penyeimbang.

**Sebab Veno gagal mengubah dirinya:** obrolannya dibuka tanpa folder, jadi alat berkasnya memang tidak ada.

**Proyek dan sesi**
- Proyek = akar git dari folder tempat sesi bekerja; salinan dan bengkel dihitung sebagai folder aslinya. Bilah kiri: proyek, lalu sesinya. Judul jendela menyebut keduanya. Dibuka lagi: langsung di proyek terakhir.
- Pemilih proyek ada di kotak tulis. Obrolan umum bisa dipindah beserta isinya, dan yang sedang ditulis tidak hilang. Alat `buka_proyek` membuat Veno menawarkan sendiri pemindahan itu, dengan persetujuan.
- Impor lama dilengkapi folder asalnya. Catatan otomatis pengaya Claude Code disembunyikan, tidak dihapus.
- Uji: `apps/gnome/tests/proyek.js` dan bagian `proyek` di `ui.js`.

**Gerak**
- Tiga tentakel penarik (`_haul` di `symbiote.js`): menjulur ke depan kepala, menempel, lalu badan ditarik sampai kepalanya tiba. Tanpa pegangan di depan badannya hanya meluncur. Rumpun lain menempel di permukaan, digilas badan yang berguling, lalu terserap di belakang; ia dilepas sebelum meregang panjang, supaya tidak tampak mendayung. Belalai panjang dilempar hanya bila tujuannya sudah di depan kepala.
- Berbalik arah: median 2,24 menjadi 0,92 detik. Laju di tikungan 51,7 dan lurus 54,7 px/dtk (dulu 51,4 dan 49,3, jadi dulu malah lebih cepat di tikungan).
- Meronta (`_struggle`): sentakan bergantian, menyambar permukaan ke arah asalnya, makin lama makin lelah, dan melawan lagi saat diayun kencang. Dorongannya gaya dalam yang berjumlah nol.
- Penutup teks: titik tempelnya tetap; ujungnya memanjang dan bertunas mengejar tulisan. Surutnya tunas dulu, baru induknya.
- Beban per bingkai: diam 4,5, berjalan 5,8, dipegang 7,8 (dulu 5,5), menutup teks 8,4 ms dari jatah 40 ms.
- Uji: `tests/pull.js` dan tambahan di `tests/path.js`.

**Belum:** langkah kaki belum seirama dengan gelombang badan (0,28; satu berarti seirama), dan badannya belum condong di tikungan. Belum dicoba dengan otak sungguhan dan belum dinilai pengguna.

**Cara menguji:** laptop pengguna 4 inti dan 7,6 GB, dan pernah hang saat enam simulasi berjalan bersamaan (sebabnya tidak tercatat di log). Paling banyak dua uji sekaligus, dengan prioritas rendah dan batas memori.

**Catatan pengguna sesudah dipasang:** tarikannya sudah pas, tetapi tentakel samping tampak mengambang seperti rambut dan badannya tidak bergulung. Sebabnya: ujung samping sengaja dibuat tidak menancap supaya tidak mendayung (menempel hanya 16% waktu, gulungan 0,4 ruas per rumpun). Kini 100% dan 2,0 ruas; versi yang disukai pengguna 100% dan 2,3. Pelajarannya: gulungan lahir dari ujung yang diam saat badan melewatinya, jadi dayung dicegah lewat panjangnya, bukan dengan melepas tempelannya.

## 23. Pemeriksaan sebesar perubahannya (2026-12-30)

**Catatan pengguna:** hanya meminta tambahan warna, tetapi Veno ke mana-mana. Warnanya sendiri sudah benar; sesudah itu ia menjalankan 20 berkas tes, menemukan tiga yang gagal, mau membandingkannya dengan kode lama, lalu menutup dengan pertanyaan.

- **Sebab:** aturan kerjanya menyuruh menjalankan tes dan semua kasus batas tanpa ukuran, dan repo ini belum punya `AGENTS.md`. Ketiga tes itu (`links`, `setara`, `kerangka`) gagal hanya di dalam kurungan karena Sampah tidak ada di sana.
- **Perbaikan:** pemeriksaan sebesar perubahannya, kegagalan di bagian yang tidak disentuh cukup disebut, dan yang sudah selesai ditutup sebagai selesai (`agent.js`, `loop.js`). `AGENTS.md` berisi tes per bagian. `test.js` menjaga nama warna tetap sama di lima tempat.
- **Diulang dengan permintaan dan model yang sama (satu kali):** 191 menjadi 35 detik, 9 menjadi 5 putaran, 0,64 menjadi 0,27 dolar, dan berakhir "selesai", bukan "bertanya".
- Warna baru: toska, jingga, mawar, limau, nila, perak.

## 24. Langkah seirama gelombang badan (2026-12-30, branch `tampilan-irama-langkah`)

Satu ketukan = satu putaran gelombang badan (`wave`, `LONGEST` di `symbiote.js`): badan memanjang sambil tentakel depan menjulur, ujungnya menempel saat badan paling panjang, badan mengerut sambil menarik, dan akar tiap ruas melangkah saat gelombangnya lewat. Panjang tiap ketukan diacak 13% ke atas dan ke bawah supaya tidak seperti mesin. Saat berputar di tempat atau baru berangkat, ketukannya tidak ditunggu.

| | Lama | Baru |
|---|---|---|
| Akar seirama gelombang, santai (0 acak, 1 seirama) | 0,29 | 0,73 |
| Akar seirama gelombang, bergegas | 0,22 | 0,47 |
| Penarik menempel pada saat yang sama tiap ketukan, santai | 0,28 | 0,96 |
| Laju santai / bergegas (px/dtk) | 53 / 173 | 50 / 172 |

- Jangkauan penarik saat bergegas dipanjangkan; tanpa itu bagian jalan yang ditarik dari depan turun di bawah 70%.
- Gulungan rumpun samping tetap (2,2 ruas) dan beban gambar tidak naik.
- Uji irama ada di `tests/pull.js`, dan gagal pada versi lama.

**Condong di tikungan** (`lean` di `symbiote.js`, dipakai di `mass.js`): bobot badan bergeser ke sisi dalam, 6,5 px saat pelan dan 9,5 px saat cepat (dulu 0), lalu terayun balik saat lurus lagi. Tentakel sisi dalam rata-rata 33 px, sisi luar 39 px (dulu 39 dan 38). Hanya bentuk massanya yang bergeser; jalur dan gaya tubuhnya tidak. Uji ada di `tests/pull.js`. Irama dan condong ini belum dinilai pengguna.

## 25. Terminal dulu, layar terakhir (2026-12-30)

**Catatan pengguna:** computer use terlalu lama. Layar hanya dipakai bila tidak ada jalan lain, misalnya mengunggah dan mengisi formulir di YouTube; selebihnya lewat jalur mana pun yang paling cepat.

- **Sebab:** obrolan umum tidak punya terminal maupun alat berkas. Membuat satu folder, menyalin video, dan menulis `meta.txt` dikerjakan lewat File Manager dan Text Editor: 35 putaran, 190 detik, 2,6 juta token masuk, dan tidak selesai.
- **Perbaikan:** alat `pakai_folder` (`project.js`) membuka terminal dan alat berkas di obrolan umum untuk satu folder yang disetujui. Urutan jalurnya ada di `pathGuide` (`guide.js`): terminal, web, lalu layar.
- **Izin:** satu persetujuan per folder, termasuk perintah terkurung dan perubahan berkas di dalamnya. Izinnya hanya untuk folder itu, hilang saat Veno ditutup, dan tidak terbawa ke proyek. Menghapus dan internet tetap ditanyakan. Folder rumah dan folder tersembunyi ditolak. Cookie, kredensial, dan kunci di folder itu dan satu tingkat di bawahnya terlihat kosong dari perintah yang terkurung.
- **Diulang dengan permintaan serupa dan Haiku (satu kali, folder dan desktop tiruan):** folder, video, `meta.txt`, dan thumbnail jadi dalam 20 detik dan 6 putaran, tanpa menyentuh layar.

**Belum:** unggahan YouTube Studio yang asli belum dicoba, dan kecepatan tiap klik (sekitar 2 sampai 4 detik) belum diubah. Perubahan oleh perintah terminal di obrolan umum tidak bisa diurungkan lewat `/undo`. Telegram dan tugas terjadwal belum mendapat alat ini.

## 26. Lebih sedikit pertanyaan, dan percobaan YouTube pertama (2026-12-30)

**Catatan pengguna:** masih banyak pertanyaan untuk hal yang tidak berbahaya. Percobaan ke kanal what-if terhenti karena kanalnya belum diverifikasi: video lebih dari 15 menit ditolak dan thumbnail tidak bisa dipasang.

- **Tidak ditanyakan lagi:** alamat https yang pendek dan polos (`simple` di `web.js`); mengubah berkas dan perintah terkurung yang tidak berisiko di proyek yang bisa dikembalikan (`auto-work`, bisa dimatikan di halaman Izin); Enter untuk menamai atau membuka folder di File Manager; memasukkan paket yang memang diminta diunggah ke YouTube Studio.
- **Tetap ditanyakan:** menghapus, internet dari terminal, commit dan push, berkas rahasia, alamat berisi kueri atau kode panjang, tombol Kirim/Bayar/Jadwalkan, dan tombol yang tidak dikenali. Peramban menahan situs berbahaya yang dikenalnya, tetapi tidak mencegah data dititipkan di alamat; itu sebabnya alamat berkueri tidak dibebaskan.
- **Batas `/undo`:** berkas yang diabaikan git tidak ikut dipotret, jadi perubahan perintah pada berkas itu tidak bisa dikembalikan.
- **Verifikasi kanal** diperiksa sebelum mengunggah bila videonya lebih dari 15 menit atau ada thumbnail (`upload.js`).
- **Melihat layar:** membaca Firefox hanya 0,7 detik; yang lama adalah menunggu dengan waktu tetap. Kini `tunggu` kembali begitu isinya berubah dan tenang.
- `meta.txt` menerima bentuk longgar ("Judul:", "**Title:**", "# Judul"), nama folder relatif dikenali, dan catatan saat terhenti menyebut aksi yang sebenarnya.
- **Uji dengan Haiku di proyek tiruan:** paket video siap dalam 29 detik tanpa satu pun pertanyaan. Alur di YouTube Studio asli belum diulang.

## 27. Dialog izin dari ekstensi desktop (2026-12-30)

**Catatan pengguna:** masih banyak izin untuk hal dasar. Di obrolan "buka terminal dan ketikan claude --continue" jendela Veno tidak bertanya, tetapi ekstensinya memunculkan dua dialog: "Izinkan Veno memakai komputer?" dan "Ketik ini?".

- Perintah satu baris yang ditulis pengguna sendiri ("ketikkan ...", "jalankan ...") langsung diketik ke terminal (`told` di `gate.js`). Yang dikarang otak, menghapus, memakai internet, `sudo`, mengubah riwayat git, atau menyebut berkas rahasia tetap diperlihatkan dulu.
- Dialog memakai komputer punya tombol "Selalu izinkan", yang mengubah pengaturan `control` menjadi `bebas`.
- **Belum:** dialog ekstensi tidak tercatat di `aktivitas.jsonl`; aksinya tertulis `izin: otomatis`.

## 28. Dev server (2026-12-30)

**Catatan pengguna:** terlalu banyak bertanya, dan alur dev server belum pas. "Coba jalankan dev server dan buka di firefox" berakhir gagal setelah enam pertanyaan, padahal servernya hidup.

- **Penyebab:** `TextDecoder` di GJS menolak opsi `stream` dan galatnya ditelan, jadi keluaran `jalankan_latar` selalu kosong. Tesnya lolos semu karena teks yang dicari ikut tertulis di perintahnya. Selain itu `curl localhost` berjalan di kurungan tanpa jaringan, jadi selalu gagal.
- `jalankan_latar` menunggu alamatnya menjawab (paling lama sekitar satu menit), dan dengan `buka` langsung membukanya di peramban. `lihat_latar` memeriksa halamannya dari luar kurungan, hanya di alamat server itu.
- **Tidak ditanyakan lagi:** skrip server polos (`npm run dev` dan sejenisnya) bila pengguna memintanya di proyek yang bisa dikembalikan; menyalakan ulang perintah yang sudah disetujui di percakapan itu; `npx`, `curl`, dan `kill` di kurungan tanpa jaringan.
- **Tetap ditanyakan:** perintah latar lain, membuka server ke jaringan rumah lewat `--host`, dan semua yang memakai internet.
- **Risiko yang diterima:** server dev berjalan dengan internet, jadi kode proyeknya bisa mengirim data keluar.

## 29. Terminal langsung, dan model yang diunduh ulang (2026-12-30, branch `tampilan-terminal-langsung`)

**Catatan pengguna:** perintah yang sedang jalan tidak terlihat, dan pembuatan video what-if macet sampai dihentikan.

- **Penyebab macet:** kurungan mengganti `~/.cache`, jadi model suara Kokoro (327 MB) yang sudah ada diunduh lagi. 65 MB dalam 3 menit, tanpa keterangan di layar.
- Model dan peramban yang sudah pernah diunduh (`MODELS` di `run.js`) disalin ke penyimpanan paket proyek dengan reflink: seketika, tidak memakan tempat, yang asli tidak bisa diubah, dan tokennya tidak ikut. Di sistem berkas tanpa reflink dilewati, jadi tetap diunduh ulang.
- `terminal.js`: keluaran langsung di obrolan selama `jalankan` berjalan, lama berjalannya, dan "diam N dtk" bila tidak ada keluaran baru. "Hentikan" menghentikan perintah itu saja; tugasnya berlanjut. Perintah latar punya bilah sendiri di atas kotak tulis, dengan tombol Buka dan Hentikan.
- **Hasil uji:** suara contoh dengan Kokoro jadi dalam 38 detik di dalam kurungan; di luar kurungan 34 detik.

## 30. Analisis ulang: ditambah, dikurangi, ditunda (2026-12-30, usulan)

**Data log 29–30 Desember** (45 tugas, 40 berakhir tercatat): 22 selesai, 13 bertanya, 3 terhenti, 2 sebagian. Dari 57 alat yang ada di kode, 29 pernah dipakai. Alat layar sekitar separuh dari semua panggilan. 40 dari 296 aksi memakai persetujuan. Hanya dua hari, dan sebagian sebelum perbaikan bagian 25 sampai 28.

**Celah yang ditemukan**
- Tidak ada penanda bahwa sebuah sesi sudah membaca isi dari luar (web, dokumen, jendela). Sesudah itu alamat pendek (`simple` di `web.js`) tetap dibuka tanpa bertanya, padahal bagian jalurnya bisa memuat sampai 48 huruf.
- Internet di kurungan hanya nyala atau mati, belum per situs. Server dev berjalan dengan internet penuh.
- Perintah terkurung bisa membaca seluruh folder rumah kecuali daftar `HIDE`, sedangkan alat berkas dibatasi ke folder kerja.
- README dan ARCHITECTURE menulis bahwa setiap perintah dan perubahan berkas diperlihatkan dulu. Itu tidak benar lagi sejak `auto-work` (bagian 26). **Sudah dibetulkan.**

**Urutan usulan**
- [x] Commit yang tertunda, dan betulkan README serta ARCHITECTURE.
- [x] Satukan ke `main`.
- [x] Penanda isi luar per sesi: setelah membaca isi luar, alamat web ditanyakan lagi kecuali disebut pengguna (bagian 50).
- [ ] Internet per situs lewat proksi, dan folder rumah tertutup secara bawaan.
- [ ] 20 soal ukur dari kegagalan nyata, masing-masing tiga kali, termasuk serangan lewat halaman web.
- [x] Buang `preview-cair` dan `preview-berwajah`; masih ada di riwayat git.
- [ ] Kerangka Tauri: belum diputuskan. Ikonnya dipakai `apps/gnome/install.sh`.

**Penyimpanan:** obrolan dan ingatan tetap JSON; SQLite hanya untuk indeks pencarian. Pindah bila obrolannya ribuan, satu obrolan sangat besar, atau beberapa proses menulis data yang sama.

**Ditunda:** gerak dan suasana hati baru, layanan pesan lain, suara masuk, platform lain, banyak agent yang menulis bersamaan, pencarian makna, toko skill.

## 31. Permintaan pengguna adalah persetujuannya (2026-12-30)

**Catatan pengguna:** persetujuan menghambat. Di tugas "buat video dan unggah ... saya izinkan semua", tombol Publish menunggu 13,5 menit, dan tiga perintah biasa di proyek ikut ditanyakan.

- **`consent.js`** membaca izin dari pesan pengguna sendiri, tidak pernah dari isi halaman, berkas, atau lampiran. Pesan terbaru menang; dalam satu pesan larangan menang.
- **Minta diunggah berarti minta diterbitkan.** Hanya untuk video yang baru dipilih Veno di jendela YouTube Studio itu, dan sekali. "Draf", "privat", "jangan publish", atau "cek dulu" membuatnya bertanya lagi. Bila pengguna menyebut jadwal, "Publish" tetap ditanyakan.
- **"Saya izinkan semua"** berlaku untuk obrolan itu sampai ditulis "tanya dulu": perintah terkurung di folder kerja, perintah latar, serta tombol dan titik tanpa nama. Tidak berlaku untuk tugas terjadwal.
- **Tetap ditanyakan:** membayar, mengirim pesan, membuang berkas, mengubah akun, berkas rahasia, riwayat git, mengosongkan folder, `curl` dan sejenisnya dengan internet, tombol tanpa nama di aplikasi obrolan, surel, atau bank.
- **Audiens, promosi, dan konten AI** ditentukan dari ingatan dan isi videonya, lalu disebutkan di laporan akhir.
- `npx` di dalam skrip yang terkurung tanpa internet tidak lagi dianggap mengunduh.
- **Layar terkunci** dan tubuh yang dihidupkan ulang tidak lagi menghentikan tugas. Pekerjaan berkas berlanjut; klik dan ketik menunggu layar dibuka. Tombol darurat tetap menghentikan semuanya.
- **Risiko yang diterima:** `rm` pada berkas yang diabaikan git tidak bisa dikembalikan dengan `/undo`, dan perintah dengan internet setelah "izinkan semua" bisa mengirim isi folder proyek.
- **Gambar:** `baca_berkas` memperlihatkan PNG dan JPG kepada otaknya, dan gambar yang dibuat harus dilihat sebelum tugasnya dianggap selesai.
- **Belum dicoba** di YouTube Studio asli dan dengan layar yang benar-benar dikunci.

## 32. Rangkuman dan halaman proyek (2026-12-30, branch `tampilan-detail-proyek`)

**Temuan pengguna:** di sesi what-if dengan `good-ai`, Veno membaca sekitar 25 berkas satu per satu selama 7 menit (18 putaran) dan belum membuat apa pun saat dihentikan. Sebabnya: yang terbawa ke sesi baru hanya AGENTS.md, yang menyuruh membaca README dulu. Isi yang sudah dibaca hilang bersama sesinya.

- **`agent/brief.js`:** satu rangkuman per proyek di `~/.local/share/veno/proyek/`. Bahannya petunjuk proyek, daftar berkas, dan berkas yang paling sering dibaca di sesi sebelumnya. Berkas rahasia dan yang di luar proyek tidak ikut.
- **Dibawa ke setiap sesi** beserta catatan pengguna dan empat sesi terakhir. Model diminta langsung bekerja dan hanya membuka berkas yang akan diubah. Sumber yang berubah sejak dirangkum disebutkan namanya.
- **Kapan dibuat:** sesudah tugas selesai yang membaca empat berkas atau lebih, diperbarui bila tiga sumbernya berubah, atau lewat tombol. Satu permintaan ke model (yang hemat bila dipilih). Bisa dimatikan. Tugas yang dihentikan pengguna tidak memicunya, tetapi berkas yang dibaca tetap dicatat sebagai bahan.
- **Halaman proyek (`detail.js`):** klik nama proyek membuka daftar sesinya dan halaman berisi rangkuman, catatan, petunjuk, ingatan, pelajaran, dan sesi. Klik lagi melipatnya. Di dalam sesi: `/rangkuman`.
- **Belum diukur:** penghematan waktu dan mutu rangkuman dengan model sungguhan.

## 33. Konteks tiap sesi (2026-12-30, branch `tampilan-konteks`)

**Permintaan pengguna:** setiap sesi di proyek menunjukkan berapa konteks yang sudah ada, dan isinya bisa dibuka.

- **Angkanya:** di kotak tulis, misalnya `14 rb · 8%`: perkiraan token yang dibawa ke model, dan seberapa penuh percakapannya sebelum diringkas otomatis. Persennya juga ada di tiap sesi di daftar kiri dan di halaman proyek.
- **Isinya (`context.js`):** klik angkanya, persen di daftar kiri, atau tulis `/context`. Tampil per bagian (rangkuman dan catatan, petunjuk, ingatan, pelajaran, ringkasan, petunjuk dasar, alat), lalu pesan yang masih dibawa. Ada tombol untuk meringkas.
- **Sumbernya sama dengan yang dikirim:** `systemPrompt` disusun dari `sections()`, dan halaman ini membaca bagian yang sama.
- **Batasnya:** empat huruf dihitung satu token. Claude Code menyimpan sesinya sendiri, jadi angka sebenarnya bisa berbeda.

## 34. Baris status dan tubuh yang menirukan pekerjaan (2026-12-30, branch `tampilan-status-kerja`)

**Permintaan pengguna:** status bekerja seperti Claude Code di atas kotak tulis, dengan waktu serta token masuk dan keluar, dan tubuh Veno ikut bergerak tanpa memakai token.

- **`status.js`:** dua belas tahap: pikir, jawab, baca, cari, tulis, perintah, layar, ringkas, izin, antre, tunggu, salin. Alat dipetakan ke tahapnya di sini. Kata selingannya dari daftar, bukan dari model; gaya bicara singkat hanya memakai kata pertama.
- **Angkanya:** token pasti diperbarui tiap putaran; selama jawaban mengalir, yang keluar ditambah perkiraan dari panjang teksnya.
- **Tubuh (`watcher.js`):** tiap tahap punya suasana dan gerakan, misalnya menelusuri baris saat membaca dan meraup dari dua sisi saat meringkas. Setelah sembilan detik di tahap yang sama ia mulai bosan. Di desktop gerakannya lebih jarang dan berhenti saat memakai baterai.
- **D-Bus:** metode baru `Stage`; ekstensi lama mengabaikannya sampai pengguna masuk lagi ke sesi.

## 35. Tubuh keluar dari sarang selama bekerja (2026-12-30)

**Temuan pengguna:** saat Veno menjawab di sebuah proyek, tubuhnya diam di sarang dan gerakannya tidak terlihat.

- **Penyebabnya dua.** Tubuh di desktop memang disuruh pulang setiap kali tugas mulai. Tahap alat yang cepat (87 dan 139 milidetik) juga sudah berganti sebelum jeda setengah detik sampai gerakannya habis.
- **Sekarang:** `attend()` di `symbiote.js` membawanya keluar selama tugas berjalan; ia pulang sendiri sesudahnya. Sarang yang belum jadi atau robek dibereskan dulu, dan ia tidak keluar selagi pengguna mengetik. Dengan baterai ia tetap menonton dari sarangnya.
- **Tahap yang sekejap** tetap ditirukan sekali, paling lambat lima detik sesudahnya (`owed` di `watcher.js`).
- **Belum ada:** permintaan mentah ke model tidak dicatat di mana pun. Halaman konteks hanya memperlihatkan perkiraan untuk pesan berikutnya.

## 36. Benda dari tubuhnya, tentakel yang membuka aplikasi, dan jalan yang lebih alami (2026-12-30, branch `tampilan-tentakel-membuka`)

**Permintaan pengguna:** gerakan berpikir tidak dikenali; peramban dan aplikasi harus terlihat dibuka oleh tentakel, lalu kembali ke percakapan; denyutnya terlalu kuat; badannya berinteraksi dengan batas layar dan tepi jendela; jalannya sealami mungkin.

- **Benda tiap tahap (`props.js`):** berpikir = balon berisi tulisan "berfikir", membaca = buku, mencari = kaca pembesar mondar-mandir, menulis = pensil, perintah = cambuk, menjawab = tombol enter yang ditekan, meringkas = palu mengetuk komputer, minta izin = gembok, selesai = ceklis, gagal = silang. Garisnya dibentuk paling banyak dua tentakel (`path` di `reach.js`), isinya digambar `decor` di `mass-draw.js`. Benda baru cukup ditambahkan di `PROPS`.
- **Aturannya (`watcher.js`):** Veno berhenti di tempat selama memeragakan. Satu benda tampil paling sebentar 2,4 detik, tanda akhir 3,4 detik. Ruang di atas sempit: bendanya mengecil atau pindah ke bawah badan. Dengan baterai tidak diperagakan. Selama berpikir ia tidak berceletuk.
- **Membuka aplikasi:** `openUrl` dan perpindahan jendela lewat tubuh dulu (`Do` dengan aksi `url`), dan `Back` menarik jendela Veno kembali. Tidak menarik bila pengguna sudah pindah sendiri, sedang mengetik, layar penuh, atau langkah terakhirnya memang membukakan sesuatu.
- **Denyut:** satu napas sekitar lima detik yang merambat, bukan debar.
- **Tepi (`touch.js`):** dua tentakel memegang tepi jendela yang dilewati dan badannya terjepit sebentar; di batas layar ia memipih dan menepuk.
- **Jalan:** kaki melangkah bergantian kiri dan kanan, lengkungnya searah dengan lutut di depan, bobotnya berpindah ke sisi tentakel yang menarik (`weave`), ekornya meramping, dan kepalanya tumpul serta ikut tertarik ke tentakel depan (`nose`).
- **Pratinjau:** `gjs -m gnome-extension/preview/preview.js` punya tombol untuk semua gerakan; `--uji <folder>` menekan semuanya sendiri dan menyimpan gambarnya.
- **Belum dicoba:** tugas sungguhan dengan model dan peramban asli.

## 37. Bermain di jendela Veno selama bekerja (2026-12-30, branch `tampilan-bermain-di-jendela`)

**Permintaan pengguna:** selama berpikir dan bekerja tubuhnya jangan diam; ia mendekati jendela Veno, bermain di sekitarnya, masuk, dan berinteraksi dengan widget obrolannya, tanpa memakai token.

- **Penyebab diamnya:** `act()` di `watcher.js` menahan badan selama memeragakan benda, dan bendanya bertahan selama tahapnya. Di desktop kini bergantian (`roams`): sekitar 4,5 detik memeragakan, lalu 13 sampai 18 detik bermain. Tubuh di dalam aplikasi tidak berubah.
- **Permainannya (`play.js`):** mengetuk, menelusuri tepi, memeluk, berlari di sepanjang tepi, mengintip pesan, dan menunjuk kartu izin; diselingi menempel, bergantung, dan memanjat tepi jendelanya. Pilihannya dipengaruhi tahap kerja.
- **Letak widget:** `places()` di `window.js` mengirim nama dan letaknya lewat metode D-Bus `Places`, hanya bila berubah. Isi teks tidak dikirim.
- **Mengalah:** saat pengguna mengetik, saat tubuhnya dipakai mengklik, dan saat jendela Veno tertutup jendela lain atau diciutkan. Kartu izin dan tombol kirim tidak ditutupi. Dengan baterai ia tetap di sarang.
- **Obrolan umum** sekarang juga ditonton tubuh di desktop.

## 38. Berputar tanpa hasil, dan alat yang kurang (2026-12-30, branch `tampilan-lapor-alat-kurang`)

**Temuan pengguna:** sesi "jalankan server dev dan periksa tampilannya" bolak-balik 35 putaran (814 rb token masuk) tanpa hasil, dan tulisan "gw pake mouse lu" menutupi balon berpikir.

- **Penyebab putarannya:** isi layar lama dipotong menjadi 200 huruf pertama, yang isinya tombol peramban, jadi modelnya lupa apa yang sudah dibaca lalu menggulir ulang dari atas. Tidak ada alat untuk melihat halaman lokal seutuhnya. Penjaga putaran hanya menghitung kegagalan, padahal semua langkahnya "berhasil".
- **`lihat_halaman` (`jobs.js`):** memotret halaman dari server `jalankan_latar` dengan peramban tersembunyi berprofil kosong, layar lebar atau ponsel, per potongan 1500 piksel. Layar dan mouse pengguna tidak dipakai. Firefox memotret seutuh halamannya; Chrome hanya 2600 piksel pertama.
- **Isi layar lama (`gist` di `agent.js`):** yang dibuang daftar tombolnya, tulisannya tetap dibawa.
- **Penjaga (`Guard._circle`):** layar yang persis sama dilihat berulang: diperingatkan pada pengulangan kedua, ditahan sesudah yang kelima, lalu modelnya diminta menutup dengan laporan. Tugasnya dicatat `berputar` dan langsung muncul di "Perbaikan Veno".
- **Alat yang kurang (`wants.js`):** petunjuk dasar meminta modelnya mencatat alat yang tidak ada lewat `lapor_kurang`. Laporannya tampil di "Perbaikan Veno" dengan tombol Tambahkan, yang menjalankan bengkel seperti perbaikan biasa. `/perbaiki` tanpa isi membuka daftar yang sama. Tidak ada yang dibuat tanpa persetujuan.
- **Kegagalan kecil:** jendela yang tidak disebut berarti yang terakhir dilihat; `minus` dan `plus` dikenal.
- **Gelembung (`signAt` di `path.js`):** selalu di sisi lain dari benda yang diperagakan, atau di samping badannya bila tidak muat.
- **Belum dicoba:** tugas yang sama dengan model sungguhan, dan penambahan alat lewat bengkel dari awal sampai terpasang.

## 39. Riwayat latar, dan pemeriksaan tampilan yang terlihat (2026-12-30)

**Permintaan pengguna:** perintah latar punya riwayat, termasuk yang ia hentikan sendiri. Saat "jalankan server dev dan periksa tampilannya", tidak ada peramban yang terbuka.

- **Riwayat (`history` di `jobs.js`, `pastSheet` di `terminal.js`):** 40 perintah terakhir di `latar.json`: folder, waktu, lama, keluaran terakhir, dan siapa yang menghentikan (pengguna, Veno, Veno ditutup, berhenti sendiri, atau terputus). Baris yang tampak berisi kunci disembunyikan. Dibuka dari "Riwayat latar" di atas kotak tulis.
- **Dihentikan pengguna:** dicatat juga di percakapannya, dan modelnya diberi tahu supaya tidak menyalakannya lagi tanpa diminta.
- **Peramban:** pemeriksaannya memang terjadi, tetapi lewat peramban tersembunyi, dan modelnya lupa mengisi `buka`. Sekarang kodenya yang membuka (`wished`), sekali untuk tiap pesan, kecuali pengguna melarang atau tugasnya terjadwal.
- **Potret berulang:** halaman utuh butuh lima potongan, sedangkan yang dibawa hanya empat, jadi yang pertama dipotret lagi. Kini enam.
- **Gulir:** kotak terminal punya cacat yang sama dengan obrolan; keduanya memakai `follow`.
- **Belum dicoba:** alur yang sama dengan model sungguhan.

## 40. Mengaku selesai tanpa menulis, dan terlalu lama membaca (2026-12-30)

**Temuan pengguna:** sesi veno-website memakai 1,5 juta token masuk dalam 29 putaran, tetapi pekerjaannya belum jadi.

- **Penyebab:** rencana hanya memeriksa bahwa "bukti" terisi, jadi `src/components/veno.tsx` yang tidak pernah dibuat bisa ditandai selesai. Penjaga putaran hanya mengenali layar yang berulang, bukan membaca kode terus-menerus. "Next.js" juga terbaca sebagai "next" dan memicu putaran tambahan.
- **Bukti diperiksa (`checkPlan`):** berkas yang disebut harus ada, dan langkah membuat atau mengubah tidak bisa selesai sebelum ada yang ditulis. Rencana lama dengan bukti palsu dibuka lagi saat pesan berikutnya dikirim (`doubt`).
- **Batas membaca (`Guard.turn`):** diperingatkan pada putaran ke-8 tanpa menulis atau menguji. Bila rencananya memang membuat sesuatu, membaca ditahan sesudah putaran ke-15 sampai ada yang ditulis; berkas proyek yang belum pernah dibaca tetap boleh. Tiga kali memaksa: diminta menutup dengan laporan. Tugas yang hanya memeriksa tidak ditahan.
- **Uji:** langkah sesi aslinya diputar ulang lewat penjaga baru. **Belum dicoba** dengan model sungguhan.

## 41. Siap dipakai: kendali dari luar, pemadatan otomatis, dan melihat hasil (2026-12-30)

**Permintaan pengguna:** Veno diuji berulang dengan 9router good-ai sampai layak dipakai seperti Claude Code tanpa menghamburkan token, dan punya server MCP dengan kendali penuh.

- **Kendali dari luar (`kendali.js`, `agent/kendali.py`):** server MCP di soket pribadi `$XDG_RUNTIME_DIR/veno-kendali/soket` (folder 0700). Mengirim tugas, menunggu, membaca sesi, menjawab izin, menghentikan, mengubah pengaturan, memotret jendela, menutup. Semuanya lewat jendela yang sama, jadi terlihat dan tercatat. Pengaturan `remote-control`, mati secara bawaan. Perintah yang dijalankan Veno sendiri di dalam kurungan tidak bisa menjangkaunya; program lain di akun pengguna bisa.
- **Pemadatan di tengah tugas (`compact` di `agent.js`):** di atas 90 ribu huruf, hasil alat yang lama dipendekkan sekaligus sampai di bawah 45 ribu. Dua hasil terakhir selalu utuh, dan sampai enam bila jumlahnya paling banyak 60 ribu huruf. Pemadatan berikutnya menunggu isinya bertambah 45 ribu huruf lagi, supaya hasil yang besar tidak memicunya di setiap putaran. Pilihannya tidak berubah lagi, supaya cache penyedianya tetap berlaku. Tidak ada batas token per pesan, sesuai keputusan pengguna.
- **Tampilan harus dilihat (`page` di `Guard.owed`):** perubahan tampilan di atas 1500 huruf ditagih sekali untuk dipotret dan dicocokkan. Asalnya: landing page yang diberi mata dan mulut lalu diakui "persis seperti di desktop". Petunjuk dasarnya kini menyebut Veno tidak berwajah.
- **Salah lapor:** `git diff` yang gagal sesudah pekerjaannya jadi tidak lagi membuat tugasnya "belum tuntas".

## 42. Gambar di obrolan, dan perbaikan dari uji berulang (2026-12-30)

- **Gambar (`potret.js`):** potret yang diambil Veno tampil di percakapan; diklik untuk melihat besar dan menyimpan. Potret rutin saat memakai aplikasi dilipat. `tampilkan_gambar` memperlihatkan jendela atau berkas gambar tanpa mengirimnya ke otak. Gambar tidak ikut tersimpan di riwayat, sesuai keputusan lama soal potret layar.
- **Tanpa internet (`OFFLINE` di `tools.js`):** build gagal karena kurungan tanpa internet, lalu modelnya membuang font dari kode. Pesannya kini menyebut penyebabnya dan melarang mengubah kode karena itu.
- **Salah lapor:** `pytest` yang tidak terpasang dan kata "check" di `git diff --check` tidak lagi dihitung sebagai tes gagal.
- **Petunjuk menulis tes dan merapikan kode:** nilai di kedua sisi setiap batas; keluaran kode lama dicatat sebelum diubah. good-ai: menulis tes 4 dari 4, merapikan 4 dari 4.
- **Dicoba lalu dicabut:** petunjuk "panggil beberapa alat sekaligus" tidak menghemat token (470 rb menjadi 525 rb untuk 8 tugas).
- **MCP:** kiriman besar ditulis tanpa membekukan jendela; jendela tes tidak memegang soket Veno yang asli.
- **Batasnya:** tugas sulit (`tests/sulit.js`) dengan good-ai baru lolos 1 dari 6, dan modelnya sering bilang selesai. `rumus` gagal hanya di letak kesalahan `min()`, yang di spesifikasinya memang bisa ditafsirkan dua cara.

## 43. Suara dari fish.audio (2026-12-30)

**Permintaan pengguna:** jawaban Veno dibacakan dengan suara seperti contoh yang ia buat di fish.audio.

- **`agent/voice.js`, `suara.js`:** alamat suara di `voice-id`, kunci API di keyring. Bawaannya model gratis `s3-pro-free`; yang berbayar (`voice-paid`) harus dinyalakan sendiri. Diputar sambil diunduh lewat GStreamer. Paling banyak 700 huruf, hanya jawaban di obrolan umum.
- **Gagal atau offline:** dibacakan suara lokal, dan sebabnya disebut sekali.
- **Privasi:** teks yang dibacakan dikirim ke fish.audio hanya setelah pengguna memasang suaranya.
- **Belum dicoba:** API aslinya, karena butuh kunci pengguna. Tesnya memakai server tiruan (`tests/suara.js`).

## 44. Bukti untuk tes dan dokumen aturan (2026-12-31)

- **`weak` di `agent/loop.js`:** bila yang ditulis hanya tes, Veno ditagih sekali untuk merusak salinan kodenya satu per satu dan menambah tes untuk kerusakan yang lolos.
- **`spec` di `agent/loop.js`, `named()` di `agent/agent.js`:** dokumen `.md`, `.txt`, atau `.rst` di folder kerja yang disebut di permintaan (paling banyak dua, masing-masing 6000 huruf) disertakan sekali sebelum selesai, untuk dicocokkan butir demi butir.
- **Yang tidak berhasil:** menyuruh memanggil "rencana" bersama alat lain lewat prompt. Teguran di jawaban alatnya sedikit lebih berpengaruh.
- **Cara mengukur:** `RINCI=1 gjs -m tests/tugas.js 9router:good-ai <tugas> <ulangan>`. Selisih di bawah 15% untuk delapan tugas belum berarti apa-apa.

## 45. Panggilan "hi Veno" (2026-12-31)

- **Keputusan pengguna:** rekaman mikrofon harus tetap di laptop.
- **Mesin:** faster-whisper. `base` memeriksa 2,5 detik pertama setiap kali ada orang bicara (0,4 detik), `small` menulis perintahnya (1,2 sampai 1,7 detik) dan dilepas setelah 5 menit. Kuncinya memberi mel sepanjang ucapan saja; `transcribe` bawaannya selalu mengolah 30 detik. Menunggu: 0,6% satu inti, 230 MB.
- **Privasi:** mati sejak awal, tandanya di bilah atas, tidak ada rekaman yang ditulis ke disk, dan tidak mendengarkan selama Veno berbicara.
- **Izin:** pesan lisan ditandai `lisan` dan tidak ikut `ctx.asks` maupun `ctx.asked`, jadi "saya izinkan semua" dari mikrofon tidak berlaku.
- **Batas:** diganti oleh bagian 46.

## 46. Tombol di obrolan dan perbincangan lewat suara (2026-12-31)

- **Dua sakelar:** `speak` (Veno berbicara) dan `listen` (berbicara dengan Veno). Hanya `listen`: jawabannya tulisan saja. Hanya `speak`: jawaban dibacakan, juga di proyek. Keduanya: berbincang.
- **Tanpa mengulang sapaan:** sesudah menjawab ucapan, mikrofon terbuka 12 detik (`lanjut` di `telinga.py`), paling banyak 10 giliran berturut-turut. Tidak dibuka bila komputer ini sedang memutar suara lain, supaya video tidak menjadi lawan bicara.
- **Dikerjakan tanpa model (`agent/ucapan.js`):** berhenti, sudah sampai mana, sesi baru, obrolan umum, pindah ke proyek, cukup. Ucapan lain selama Veno bekerja menjadi arahan, tetap ditandai `lisan`.
- **Izin lewat suara, mengubah aturan di bagian 45:** hanya untuk permintaan yang ditandai `lisan` di kodenya: membuka aplikasi, mencari di web, menulis dan memindah berkas biasa, perintah terkurung tanpa internet yang tidak berisiko, dan melanjutkan di proyek. Yang tidak ditandai harus lewat tombol. Syaratnya: pertanyaannya selesai dibacakan, seluruh ucapannya berarti setuju, dan tidak ada suara lain dari komputer ini. Hanya untuk sekali, tidak pernah "seterusnya". Menolak selalu boleh.
- **Yang tidak bisa dibedakan:** suara orang lain di ruangan yang sama. Karena itu yang menghapus, mengirim, memakai internet, atau menyangkut rahasia tidak pernah bisa disetujui lewat suara.
- **Dua bahasa:** bahasa ucapan pendek sering salah dikenali ("Iya, boleh" menjadi "Yeah, I'm gonna"), jadi ucapan di bawah 5 detik ditulis dalam keduanya. Penolakan di salah satunya menang.
- **Ubah dan buat ulang:** pesan itu dan semua sesudahnya diganti. Bila ada pesan sesudahnya atau berkas yang berubah, ditanyakan dulu, dan berkasnya bisa ikut dikembalikan (`giliran` di pesan dan di `jejak`). Bila tidak ada jawaban baru, percakapan lamanya kembali. Gambar tidak pernah disimpan di riwayat, jadi sesudah obrolannya dibuka ulang gambarnya harus dilampirkan lagi.

## 47. Gerak, kepala, bentuk, dan perilaku seperti symbiote (2026-12-31, branch `tampilan-kepala-veno`)

Semua usulan disetujui pengguna. Baru ada di pratinjau; pemasangan ke desktop menunggu penilaiannya.

- **Jalan** (`symbiote.js`, `gait.js`, `mass.js`, `touch.js`): denyutnya hampir hilang (laju ±104% menjadi ±24%, panjang ±17% menjadi ±3%, tebal ±8% menjadi ±3%). Makin cepat badannya makin panjang dan tipis, ia meraba dulu sebelum berangkat, dan menipis untuk lewat celah antarjendela.
- **Kepala** (`head.js`, `talk.js`): wajah seperti topeng tanpa tengkorak bulat, leher tebal yang tertinggal oleh gerak kepalanya, mulut lebar bergigi ramping. Muncul pelan pertama kali (2,5 detik), singkat untuk jawaban berikutnya. Sesudah bicara ia menyeringai dengan gigi terlihat (mulutnya tidak menutup), mendengarkan 4 detik, lalu terserap sambil tetap menyeringai.
- **Bentuk** (`watcher.js`, `props.js`): isinya mengalir dari garis luarnya, meleleh langsung menjadi bentuk berikutnya, berayun menyusul, dan terserap ke badan. Bentuk baru: `dengar`, `layar`, `sebagian`.
- **Perilaku** (`mood.js`): `remember(ok, detik)` menyimpan kejadian; gagal tiga kali membuatnya lesu dan lambat sekitar tiga menit, tugas lebih dari satu menit yang beres dibanggakan lama. `hour` diisi pemakainya; mulai pukul 21.30 ia melambat. Saat disambut ia meregang dulu.
- **Kartu izin** (`urge` di `play.js`): begitu kartunya ada, kegiatan lain ditinggalkan dan ia menunjuk kartunya dari jarak yang tidak menutupi tulisannya.
- **Pratinjau**: penghitung geraknya dulu merebut giliran GTK, jadi saat berbicara sebagian gambar tidak pernah tampil. Sekarang tiap gambar tampil dan geraknya mengikuti waktu sebenarnya. Saat berbicara satu gambar sekitar 45 ms (22 per detik), selain itu sekitar 10 ms.
- **Putaran kedua (2026-12-31, disetujui pengguna):**
  - Kepala A, padat dan licin: rahang tumpul, mata sempit, kulit berotot, leher satu tabung utuh yang menyatu dengan kepala.
  - Tentakel (`reach.js`, `mass-draw.js`): meruncing, melecut, menipis saat menegang, berpilin dengan ranting, dan ujungnya lendir yang menempel, melar, lalu putus.
  - Lendir (`mass.js`): lapisan tipis mengilap yang tertinggal sebentar, lalu ditarik pulang dan terserap. Menggantikan bercak basah.
  - Serat belakang hanya lepas tepat di belakang ekor. Sebelumnya lepas di samping, sehingga tampak seperti kaki belakang.
- **Berbicara di desktop** (`speaker.js`, dipakai pratinjau dan `body/main.js`): tanda akhir tugas dihabiskan dulu, ia berlari ke tempat terdekat yang cukup untuk kepalanya, lalu bicara di sana. Suaranya dibunyikan jendela Veno (`agent/mulut.js`): tiap kalimat dibaca gerak mulutnya, dikirim lewat `Do {type: 'speak'}`, dan baru dibunyikan setelah kepalanya siap; letak yang terdengar dikabarkan tiap detik lewat `heard`. Yang dikirim ke tubuhnya hanya gerak mulut. Layar penuh, tubuh mati, tanpa GStreamer, atau hanya ada `spd-say`: suaranya tetap dibunyikan, tanpa kepala. Suara fish.audio kini ditunggu sampai utuh dulu bila diucapkan kepalanya.
- **Mendengarkan:** `telinga.py` mengabarkan kerasnya suara (`keras`) selama menunggu perintah. Tentakelnya membentuk telinga, atau kepalanya yang memperhatikan bila sedang di luar.
- **Lainnya yang disambungkan:** hasil `sebagian` (`finish`), "Lupakan semuanya" (`forget`), dan jam di akuarium jendela Veno. Pergantian ke malam membuatnya menguap, ke siang meregang.
- **Pemeriksaan:** `gjs -m gnome-extension/tests/pasang.js` memasang ke folder sementara, memastikan tidak ada modul yang tertinggal dan tiap kelompok tombol punya pemicu di desktop, lalu menjalankan tubuh hasil pasangan itu. `preview.js --uji <folder> [1/2]` memencet semua tombol dan memeriksa reaksinya satu per satu.
- **Sengaja tidak ada:** kepala di akuarium jendela Veno, karena menggambarnya di sana akan menahan jendelanya.
- **Putaran ketiga (2026-12-31, revisi pengguna sesudah melihat pratinjau):**
  - Titik tempel tidak pernah digeser. Seratnya baru lepas setelah sejajar dengan badannya; di tikungan yang dihitung jejak yang dilalui badannya.
  - Percobaan pertama menggiring semua pangkal serat ke satu titik di ekor, sehingga mekar seperti sapu atau ekor burung. Pengguna menilainya aneh; jangan diulang.
  - Lendir melekat pada serat yang membentang itu: tebal di pangkal, menipis berbutir, tertinggal sekejap saat seratnya lepas, lalu ditarik pulang. Menggantikan lapisan yang mengikuti ekor.
  - Pangkal leher tenggelam di bawah serat badan dan muncul berangsur; ujung tabungnya yang datar tidak terlihat lagi.
  - Mengamuk dan cara bicaranya sudah disetujui pengguna; jangan diubah.
- **Putaran keempat (2026-12-31, "senatural mungkin seperti Venom di film"):**
  - Saat berjalan serat menjulur serong ke depan dan menempel dekat jalur badannya (`_reachOut`), bukan tegak lurus ke samping. Badannya mengalir melewatinya, seratnya tersapu merapat di sisi badan, lalu membentang di belakang.
  - Pangkalnya tetap di sisi badan dan kelima seratnya berpangkal tersebar, jadi jaring tipis dan bukan satu batang. Yang melintang meluncurkan pangkalnya ke belakang (`_trail`).
  - Serat yang lepas mulai pelan, meluncur, lalu melambat saat menyatu. Sentakan terbesar di tengah serat 11,5 px, versi sebelum revisi 17 px.
  - Tepi badan merembes lebih bebas dan ekornya meruncing. Cakram hitam di pangkal tentakel depan hilang (`trunk` tidak lagi lebih gemuk dari badannya).
- **Putaran kelima (2026-12-31, "riset di internet gerakan Venom symbiote seperti apa"):**
  - Temuan: DNEG (Venom 2018) merancang symbiote tanpa inang sebagai makhluk mirip amuba yang terus berubah bentuk. Acuannya jamur lendir, amuba, dan hewan laut; tentakelnya tali otot tebal, dengan jaringan yang bergulir dan untaian yang terus terbentuk dan putus. Sumber: [Art of VFX](https://www.artofvfx.com/venom-paul-franklin-overall-vfx-supervisor-dneg/), [Cartoon Brew](https://www.cartoonbrew.com/feature-film/venom-what-happens-when-the-creature-you-have-to-create-is-so-many-different-things-165024.html), [IndieWire](https://www.indiewire.com/2018/10/venom-tom-hardy-superhero-visual-effects-1202011639/).
  - Jamur lendir yang merayap: depan lebar, ekor meruncing, isinya mengalir dari belakang ke depan; menjulur, menempel, menarik, lalu melepas bagian belakang ([PMC4424669](https://pmc.ncbi.nlm.nih.gov/articles/PMC4424669)).
  - Yang diterapkan: 5 lidah (`LOBES`) berisi 4 rumpun (`FINGERS`) menjulur bergantian kiri dan kanan (`_reachOut`), dan badannya menggembung ke arah lidah yang memegang (`_swell`). Sisanya tirai pendek di tepi badan (`fringe`).
  - `flesh` di `mass-draw.js` menggambar lidah sebagai satu selaput basah yang terurai menjadi jari. Serat yang tertinggal menyatu menjadi selaput dengan satu urat, jadi tidak lagi seperti sapu.
  - Biayanya: menggambar di pratinjau sekitar 9,9 ms per gambar, versi sebelum putaran ketiga 5,7 ms pada pengukuran yang sama.
- **Sulur belakang dipendekkan (2026-12-31, pengguna: "terlalu panjang"):** di belakang ekor biasanya 47 px (tadinya 79), yang panjang 79 px (137), terjauh 121 px (237); badannya 111 px. Lendirnya ikut memendek.
  - Penyebabnya: pangkal serat bergeser sampai ujung ekor yang sempit, jadi butuh jarak jauh untuk sejajar. Sekarang berhenti di pinggul (`HIP`), dan titik tempelnya lebih dekat ke jalur badan (`WIDE`).
  - Aturan lama tetap: titik tempel diam, dan serat baru lepas setelah sejajar. Jari satu lidah kini juga menunggu sejajar sendiri, tidak ikut lepas bersama induknya.
- **Dirapikan (2026-12-31, pengguna: "mendekati sempurna"):** ekornya memanjang sedikit dan meruncing saat merayap (`taper` di `body`), serat pendek tersisir searah jalan dan tidak berdiri seperti duri (`comb`), dan sulur yang hampir terserap menipis, tidak menjadi bola.
- **Bercak dihapus (2026-12-31, permintaan pengguna):** tetesan bulat yang tertinggal di belakangnya tidak ada lagi. Lendir yang menempel pada sulur tetap ada dan selalu ikut pulang ke badan.
- **Saat pengguna mengetik** (`reach.js`, `symbiote.js`): dengan `usil` (bawaan) Veno mendatangi kursor teksnya, mengetuk tiap huruf dari sisi tempat badannya berada, dan usil di sekitar tulisan: mencolek, menghadang di depan kursor lalu kabur, menelusuri baris, atau mengerumuni. Tulisannya sendiri tidak pernah tertutup; `tests/path.js` memeriksanya per piksel. Menutupi teks sudah dihapus.
- **Tentakel sebagai benda bermassa** (`chain.js`, `_pull` di `reach.js`): bentuknya bukan rumus lengkung, tetapi hasil simulasi rantai daging: kelembaman, panjang, kekakuan lentur, berat, redaman, pangkal yang tertanam di kulit yang lentur, dan ujung yang menempel atau lepas. Kode lain hanya menentukan niatnya (sasaran, panjang otot, tegangan). Dua cara sebelumnya ditolak pengguna: pangkal yang menggeser di badan ("terlihat seperti bug") dan arah keluar yang terkunci kaku ("makin aneh"). Jangan kembali ke rumus lengkung.
- **Pangkal tentakel** (`exit`): dipilih sekali sebelum keluar, di sisi badan yang menghadap sasarannya, lalu tertanam. Menghadap sasaran selalu lebih penting daripada tidak menyilang tentakel lain. Bila badannya berputar sampai pangkalnya membelakangi sasaran, tentakelnya ditarik masuk dan yang baru keluar dari sisi yang benar.
- **Diseret** (`LOOSE` di `reach.js`, `sunk` di `mass-draw.js`): pegangan yang pangkalnya jadi membelakangi tumpuan langsung tercabut, yang mendadak kendur segera dikencangkan, dan pangkalnya digambar tumbuh dari dalam daging yang terlihat (bukan dari tulangnya, yang saat dihentak bisa berada di luar daging). Diperiksa `tests/pull.js`.
- **Melawan saat dipegang** (`_struggle` di `symbiote.js`): tentakelnya menancap ke belakang saat ditarik, atau ke arah ia ingin lari saat tetikus diam, lalu ototnya memendek dan menahan badan menjauhi tetikus (`grab.lean`). Pegangan lepas karena tercabut, lelah, atau pangkalnya berbalik; bukan begitu menancap. Dulu aturan "pangkalnya membelakangi" ikut menghitung arah kulit, sehingga pegangan rata-rata hanya bertahan 0,06 detik; sekarang kulitnya mengikuti tegangan.
- **Jari pengetik** (`palm` di `reach.js`) menghadap ke tulisan: ke bawah dari atas baris, ke atas dari bawahnya.
- **Terpusat pada tulisan**: badannya menunggu di tengah tulisan, bukan di kursornya. Kerumunannya menempel di tengah, lalu mengitari baris itu dari dua arah; yang ke kiri membelok di awal baris (titik itu tidak pernah bergerak) dan mengisi sisi seberang. Ranting di dekat tulisan hanya tumbuh menjauhinya.
- **Berpindah cepat** (`gait.js`): tentakel berikutnya menempel sebelum tumpuan lama dilepas, bergantian sisi, jadi lajunya tidak putus. Veno yang telanjur merayap boleh berubah pikiran dan melesat bila tujuannya masih jauh.
- **Titik tumpu** (`mass.js`): ujung yang menempel memipih dan isi badannya tersentak ke sana; saat dilepas ia melar sekejap lalu menyentak pulang. Saat melesat serat belakang dilepas lebih awal, tidak pernah diseret.
- **Sarang** (`nest.js`, `strand` di `mass-draw.js`, `_work` di `symbiote.js`): dua tentakel mengoleskan kerak di kedua tepi, lalu tiap urat dibentangkan dari dinding ke dinding melewati badannya; mendarat, melecut, menggetarkan urat di sebelahnya. Sesudah jadi ia menarik dua urat terluar untuk mengujinya. **Cara menelannya sudah dinilai sempurna oleh pengguna: jangan diubah.** Diperiksa `tests/nest.js`.
- **Terpasang ke desktop** 2027-01-01 setelah disetujui di pratinjau. Belum dicoba di GNOME Shell sungguhan.
- **Badan yang lentur** (2027-01-01, permintaan pengguna; diperiksa `tests/lentur.js`):
  - Garis tengah badan (`_line` di `mass.js`) satu lengkung mulus sampai ujung ekor, jadi serat tidak lagi patah di tiap ruas saat berbelok. Ekornya (`_tail`) menyusul badan, melambai, dan berayun saat lepas.
  - Tentakel tidak pernah lenyap: yang mengalah digulung masuk (`_recall` di `reach.js`) dan baru dihapus sesudah dagingnya habis di dalam badan.
  - Saat melaju atau merosot, serat yang tertinggal dilepas lebih awal (`most`), tidak diseret menjadi dua untaian panjang. Batasnya hanya untuk laju tinggi: bila dipakai saat berjalan biasa, badannya kurang menggulung.
  - Celah antarjendela (`gaps`, `_slot`, `fit` di `touch.js`): badan, inti, dan titik tempelnya muat di antara kedua dinding.
  - Dilempar (`_fly` di `symbiote.js`): melayang, dua tentakel menangkap di depan, mengerem bertahap, lalu tergencet kenyal.
  - Sarang yang robek (`_tie`, `_swing` di `nest.js`): urat berbagi simpul, jadi jaringnya melecut, menjuntai, jatuh bersambung, dan mencair. Cara menelannya tidak diubah.
  - Sarang tampak tersendat karena lajunya berganti-ganti antara 25 dan 8 gambar per detik. Sekarang tetap 25 selama ia terjaga (hemat hanya saat tidur), jadi pemakaian CPU di sarang sedikit naik.
- **Laju gambar** (2027-01-01, permintaan pengguna: beberapa adegan seperti *frame drop*):
  - Saat menempel di jendela, 26% gambarnya kembar karena aturan hemat "digambar separuh waktu bila diam" menyala dan mati berganti-ganti. Aturan itu dihapus, di desktop dan di jendela Veno: laju yang tidak rata lebih mengganggu daripada laju yang rendah.
  - Tentakel yang jauh: kanvasnya selebar layar dan hampir kosong. Sekarang `slices` di `mass-draw.js` hanya mengirim pita yang berisi (kira-kira seperlimanya). Setiap fungsi baru yang menulis piksel wajib memanggil `mark`; diperiksa `tests/pita.js`.
  - Langkah simulasinya sepanjang waktu yang benar-benar lewat, bukan tetap 40 md.
  - Jangan memberikan `Uint8ClampedArray` langsung ke `GLib.Bytes` atau `write_all`: GJS menyalinnya satu per satu, sekitar 40 kali lebih lambat. Bungkus dengan `new Uint8Array(px.buffer, px.byteOffset, px.length)`.
  - Yang masih bisa telat: dua ctrl+klik jauh atau lebih yang beruntun, dan digoyang keras sambil dipegang.
- **Wajah dan leher dari serat** (2027-01-01, branch `tampilan-wajah-serat`; permintaan pengguna: kepala saat berbicara seperti Venom yang hanya memperlihatkan wajahnya, dan lehernya harus terlihat sebagai bagian badannya, bukan sambungan):
  - Acuannya film: wajah berupa topeng yang bagian belakangnya terurai menjadi serat, leher berupa jalinan tali yang bercelah, pangkalnya melebar ke dalam massa badan. Sumber: wawancara DNEG di Cartoon Brew dan Art of VFX, Image Engine.
  - Kepala (`head.js`): kulit berhenti di tepi koyak (`MASK`, `rag`), dagu meruncing, mata besar menyapu ke belakang. Tabung lehernya diganti 30 serat dalam tujuh untai yang saling melilit (`weave`, `cords7`) dan menempel di tengkoraknya.
  - Sambungan: satu ujung badan benar-benar terangkat dan menjadi pangkal leher (`rise` dan `_lift` di `mass.js`; `_stem` di `talk.js`). Yang naik adalah ujung yang membelakangi arah hadapnya. Serat punggung habis di ketinggian yang berbeda-beda, dan 13 serat berangkat dari sekujur badan lalu memanjat lehernya (`roots`).
  - Saat kepalanya masuk, `rise.k` ikut turun. Tanpa itu badannya melompat sekitar 50 px. Diperiksa `tests/talk.js`.
  - Waktu gambarnya 2-3 md di atas versi lama (sekitar 37 md). Lompatan 40 px masih mungkin bila ia bicara terjepit di pojok; `speaker.js` mencegahnya dengan mencari tempat lapang dulu.

## 48. Gerak video, rancangan, dan pratinjau di percakapan (2027-01-01)

Asalnya tinjauan satu sesi membuat video dengan otak Sonnet: Veno hanya memeriksa satu gambar diam per adegan, lalu melaporkan gerak yang tidak pernah dilihatnya; kalimat pembukanya berbeda dari rancangan yang disetujui tanpa disebutkan; pratinjaunya membuka halaman awal; dan jawabannya berbahasa Inggris.

- **Melihat gerak** (`agent/gerak.js`, alat `lihat_gerak`): bingkai berurutan dalam satu gambar beserta detiknya, dan bagian yang hampir tidak berubah selama 3 detik atau lebih. Batas `SAME` .12 diukur dari tiga video sungguhan. Berkas bernama `cuplikan-veno.*` dihapus setelah dilihat.
- **Pengawas** (`Guard` di `agent/loop.js`): pekerjaan video yang mengubah sesuatu belum boleh selesai sebelum geraknya dilihat. Rancangan yang disetujui pengguna (`agreed`) dicocokkan sekali sebelum selesai. Keduanya ditagih bersama rencana yang belum beres (`tick`), dalam satu pesan. Rencana yang terlupa diingatkan tiap lima alat (`stale`).
- **Pratinjau langsung** (`pratinjau.js`): halaman dari server lokal hidup di dalam percakapan lewat WebKitGTK, hanya satu sekaligus. Tanpa WebKitGTK, saat dimatikan, atau bila pengguna menyebut peramban, halamannya dibuka di peramban. `jalankan_latar` punya `halaman`, supaya yang terbuka langsung yang baru dikerjakan.
- **Bahasa**: jawaban dan suaranya mengikuti bahasa pesan (`follow-language`). Petunjuknya tetap, tidak berubah tiap giliran, supaya simpanan konteksnya tetap terpakai.
- Aturan di README proyek tidak perlu dibaca ulang: rangkuman proyeknya sudah memuatnya. Yang kurang adalah pemeriksaannya.
- Belum dicoba dengan model sungguhan.

## 49. Lisensi (2027-01-01, keputusan pengguna)

Kode program tetap GPL-2.0-or-later. Tubuh, gerak, sifat, dan gambar Veno memakai `LICENSE-CHARACTER.md`: hanya boleh diterbitkan di fork yang terhubung ke repo utama. Kode baru untuk karakternya taruh di `gnome-extension/preview/`. Berkas yang mengimpor GNOME Shell (`extension.js`, `bridge.js`, `lock.js`) dan yang mereka impor (`lines.js`, `lips.js`) harus tetap GPL, jadi jangan menaruh bentuk atau gerak Veno di sana.

## 51. Memeriksa halaman lebih dalam (2027-01-02)

- **`lihat_halaman`** kini juga melaporkan galat konsol dan permintaan yang gagal, dan bisa mencoba klik (`klik`, paling banyak 6, berurutan) sebelum memotret. Otak yang tidak bisa melihat gambar mendapat galat dan tulisannya. Firefox dan Chrome sama-sama memotret seutuh halamannya.
- **Perambannya** (`agent/halaman.js`): Firefox lewat WebDriver BiDi, Chrome lewat DevTools, tanpa paket tambahan. Bila perambannya terlalu lama untuk dikendalikan, kembali ke cara lama yang hanya memotret, dan itu disebutkan.
- **Kliknya** memakai tetikus buatan di peramban itu, jadi tombol yang tertutup benda lain ketahuan. Yang menghapus, mengirim, atau tidak bernama tetap ditanyakan (`pressing` di `gate.js`), karena servernya sungguhan. Dialog halaman selalu dijawab Batal.
- **Tidak keluar dari servernya:** tautan ke situs lain tidak diklik, dan halaman yang berpindah ke luar tidak dipotret maupun dibacakan. Alamat di laporan tanpa isian setelah `?`; baris yang mirip kunci ditutup.
- Diperiksa `tests/halaman.js` dengan kedua peramban. Belum dicoba dengan model sungguhan.

## 50. Alamat web sesudah membaca isi dari luar (2027-01-02)

Halaman web yang jahat bisa menyuruh Veno membuka alamat seperti `https://jahat.example/gaji-12jt-pin-4821`, dan datanya sampai ke pemilik situs itu. Dulu alamat sependek itu dibuka tanpa bertanya.

- **Penanda** (`session.luar`, disimpan sebagai `chat.luar`): menyala setelah Veno membaca web, isi atau judul jendela, papan klip, formulir, dokumen, GitHub, layanan tersambung, hasil perintah dengan internet, atau lampiran. Berlaku sampai obrolannya berakhir, dan ikut ke penyelidik.
- **Sesudah menyala, langsung dibuka hanya:** situs yang ditulis pengguna, hasil pencarian, dan tautan persis dari halaman yang sudah dibaca. Selain itu ditanyakan, termasuk halaman lain di situs yang baru dibaca. "Izinkan situs ini di obrolan ini" tetap ada.
- **Kolom alamat peramban** diperiksa dengan aturan yang sama, karena mengetik di sana sama dengan `buka_web`.
- Nama situs dicocokkan utuh: "media.co" tidak lagi lolos karena pengguna menulis "multimedia.co".
- **Belum tertutup:** situs yang ditulis pengguna sendiri tetap dipercaya sepenuhnya, termasuk bila situs itulah yang jahat; isi berkas proyek tidak dihitung sebagai isi luar; dan teks yang diketik ke dalam halaman yang sudah terbuka tidak diperiksa.

## Pelajaran dari pekerjaan di layar (2027-01-02)

Pelajaran otomatis dulu hanya berjalan di mode tugas, padahal sekitar separuh panggilan alat di log 29-30 Desember adalah alat layar. Sekarang pekerjaan di layar juga dipelajari, di mode obrolan maupun tugas (`agent/lore.js`).

- **Disimpan per aplikasi**, atau per situs bila di peramban ("YouTube Studio", dari bagian akhir judul jendelanya). Berkasnya tetap `pelajaran.json`; `proyek`-nya berawalan `app:`. Batas 60 dihitung terpisah dari pelajaran proyek.
- **Kapan belajar**: pengguna membetulkan dan layarnya dikerjakan lagi, ada langkah yang gagal atau tidak berpengaruh lalu cara lain berhasil, atau pekerjaan pertama dengan enam aksi atau lebih di aplikasi yang belum punya pelajaran. Paling banyak satu permintaan kecil per pesan, dan tidak ada bila pengguna menolak sesuatu di pesan itu.
- **Kapan dipakai**: paling banyak tiga, disisipkan ke hasil `lihat_jendela` saat aplikasinya pertama terlihat di sebuah pesan. Petunjuk utamanya tidak berubah, jadi simpanan konteksnya tetap terpakai.
- **Yang tidak disimpan**: teks yang diketik, nama butir daftar, judul halaman, surel, dan nomor panjang. Jendela pribadi, penyimpan sandi, dan perbankan yang dikenali dari nama atau judulnya dilewati. Nama orang hanya dilarang lewat petunjuk ke modelnya, tidak bisa disaring kode.
- **Batasnya**: situs dikenali dari judul jendela, jadi situs yang menaruh namanya di depan tercatat sebagai perambannya saja. Belum dicoba dengan model sungguhan.
