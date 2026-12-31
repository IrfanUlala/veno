# Lanjutan pekerjaan Veno

Diperbarui 2026-12-31. Centang setiap yang selesai. Rinciannya di `PERAN-DAN-INGATAN.md` bagian 41 sampai 45.

**Bila pengguna menulis "lanjutkan":** tidak ada pekerjaan yang tertinggal setengah jalan. Tanyakan contoh tampilan kepala Veno bila belum dikirim. Bila sudah ada, kerjakan gerak ke tengah layar, kepalanya, dan bahasa celetukan sekaligus, supaya pengguna cukup sekali keluar dan masuk ke GNOME. Bila belum ada, kerjakan gerak ke tengah layar dulu. Tombol lampiran dan tombol suara di kotak tulis tidak perlu masuk ulang, jadi bisa dikerjakan kapan saja.

## Sudah beres (terpasang dan di `main`)

- [x] Gulir obrolan saat ada pesan baru
- [x] Riwayat pekerjaan latar, termasuk yang dihentikan pengguna
- [x] Laporan palsu ditolak; rencana butuh bukti; membaca tanpa menulis dibatasi
- [x] MCP kontrol penuh Veno (10 alat)
- [x] Auto compact untuk tugas panjang
- [x] Veno melihat halaman web yang diubahnya
- [x] Tangkapan layar tampil di obrolan
- [x] Alat tes yang tidak ada tidak lagi dihitung sebagai tes gagal; petunjuk menulis tes dan merapikan kode
- [x] Uji good-ai: ngoding 9/10 tanpa laporan palsu, umum 7/7 pada pengulangan, merapikan kode 4/4
- [x] Suara fish.audio (`suara.js`, `agent/voice.js`), diuji dengan server tiruan saja
- [x] Landing page: branch lokal `veno-interaktif` di veno-website, sengaja belum di-push

- [x] Suara lokal Pocket TTS (`agent/pocket.js`, `pasang-suara.sh`): Indonesia meniru contoh pengguna, Inggris suara bawaan dengan efek monster. Urutannya fish.audio bila dipasang, Pocket TTS, lalu espeak
- [x] Bahasa jawaban: hanya Inggris dan Indonesia, bawaannya Inggris
- [x] Token naik 16%: ternyata sebagian besar naik-turun biasa (uji ulang memakai 353 ribu, rata-rata versi awal 362 ribu). Jawaban alat `rencana` sekarang melarang memperbarui rencana sendirian; pengaruhnya belum konsisten (`ganti` 13 dan 18 putaran, dulu 21 dan 25)
- [x] Tes buatan Veno: harus terbukti bisa gagal, 4 dari 4 benar, sekitar 97 ribu token per tugas (dulu 55 ribu)
- [x] Tugas sulit: dokumen yang disebut di permintaan dicocokkan butir demi butir. Hasil 4 dari 6 (`rumus` 2/2, `migrasi` 1/2, `jadwal` 1/2), tanpa laporan palsu. Sebagian kenaikannya karena soal `rumus` diperbaiki
- [x] Panggilan "hi Veno" (`agent/telinga.py`, `agent/telinga.js`, `Calls` di `suara.js`, `pasang-telinga.sh`). Diuji dengan suara buatan dan rekaman Common Voice, belum dengan suara pengguna
- [x] Perbaikan diri salah arah (chat Veno 2026-12-31 06.40: "tidak tersambung" dikerjakan sebagai "berputar", hanya menambah tes, lalu dilaporkan beres). Sekarang: tugas dihitung pulih setelah otak yang sama berhasil tiga kali; tombol Perbaiki memeriksa servernya dulu; langkah "Perbaiki" dan hasil bengkel ditolak bila yang berubah hanya tes. Belum dicoba dengan model sungguhan

## Belum dikerjakan

- [ ] Pengguna mencoba "hi Veno" dengan suaranya sendiri; bila sering tidak terpanggil, longgarkan `WAKE` atau batas keras suara di `Voice`
- [ ] Pengguna menilai suaranya langsung di Veno
- [ ] Celetukan di desktop baru mengikuti pilihan bahasa setelah `install-symbiote.sh` dan masuk ulang, karena ekstensi punya salinan skema sendiri
- [ ] Gerak saat berbicara (permintaan pengguna 2026-12-30): selama membacakan jawaban, Veno keluar dari sarang dan berada di sekitar tengah layar. Setelah selesai atau dihentikan ia **tidak** langsung pulang: geraknya benar-benar bebas, apa pun yang ia bisa. Jangan dibatasi pada daftar gerak tertentu. Mengubah tubuh di `gnome-extension/`, jadi perlu `install-symbiote.sh` dan masuk ulang ke GNOME; kerjakan di branch tampilan terpisah. Pasang sekalian dengan pilihan bahasa untuk celetukan
- [ ] **Sedang dinilai pengguna (2026-12-31), cabang `tampilan-kepala-veno`:** contohnya sudah dikirim dan kepalanya sudah jadi di pratinjau (grup "Berbicara"). Belum disambungkan ke desktop: `agent/pocket.js` harus mengirim jejak dari `lips.js` dan letak suaranya ke ekstensi, `install-symbiote.sh` harus ikut menyalin `head talk lips`, dan petunjuk "tanpa wajah" di `agent.js` diperbarui. Satu gambar dengan kepala sekitar 20 ms, badan saja 5 ms; ringankan dulu sebelum dipasang di GNOME Shell
- [ ] Kepala saat berbicara (lanjutan dari gerak di atas): selama berbicara, Veno mengeluarkan kepala yang berbicara ke arah layar. **Tunggu contoh tampilan dari pengguna; jangan dirancang sebelum contohnya ada.** Ini mengubah aturan "Tubuh Veno tidak punya wajah" di `AGENTS.md` dan "tanpa wajah" di petunjuk `apps/gnome/agent/agent.js`; perbarui keduanya saat dikerjakan
- [ ] Tombol lampiran di kotak tulis (permintaan pengguna 2026-12-31): tombol penjepit harus membuka popup untuk memilih apa yang akan dilampirkan, misalnya gambar atau dokumen. Sekarang tombolnya langsung membuka jendela pilih berkas (`clip` dan `pickFiles()` di `apps/gnome/chat.js`)
- [ ] Tombol suara di kotak tulis (permintaan pengguna 2026-12-31): di samping kiri tombol penjepit ada tombol bergambar mikrofon dan speaker. Saat diklik muncul popup berisi dua **switch**, masing-masing bisa dinyalakan sendiri:
  - Veno bisa berbicara: sambungkan ke `speak` (jawaban dibacakan)
  - Pengguna bisa berbicara dengan Veno: sambungkan ke `listen` (panggilan "hi Veno")
  - **Bila keduanya menyala, Veno dan pengguna saling berbincang lewat suara** untuk semua hal: berpindah proyek, melaporkan sesuatu, mengerjakan proyek, persetujuan, dan lain-lain. Daftar ini contoh, bukan batas
  - Persetujuan lewat suara mengubah aturan sekarang, yaitu ucapan tidak pernah dianggap persetujuan (`PERAN-DAN-INGATAN.md` bagian 45). Saat dikerjakan, tentukan dulu cara memastikan yang menyetujui memang pengguna, bukan suara Veno sendiri, video, atau orang lain, terutama untuk aksi yang tidak bisa dibatalkan
  - Yang belum ada di kode sekarang (`Calls` di `apps/gnome/suara.js`): ucapan ditolak selama Veno bekerja, padahal persetujuan diminta justru saat itu; setiap ucapan harus diawali "hi Veno"; dan ucapan selalu dijawab dengan suara walau `speak` mati
  - Urutan yang disarankan: (1) popup lampiran dan tombol dengan dua switch, (2) percakapan tanpa mengulang "hi Veno" dan ucapan yang diterima selama Veno bekerja, (3) persetujuan lewat suara
  - Saran, belum diputuskan pengguna: izin biasa cukup dijawab "ya"; menghapus, mengirim, dan membayar tetap lewat tombol di layar
  - Kerjakan bersama popup lampiran di branch tampilan terpisah
- [ ] Tombol di bawah setiap pesan obrolan (permintaan pengguna 2026-12-31). Kerjakan bersama tombol di kotak tulis, di branch tampilan yang sama:
  - Pesan Veno dan pesan pengguna: gambar speaker (membacakan pesan itu) dan salin
  - Hanya pesan pengguna: edit
  - Hanya pesan Veno: regenerate (membuat ulang jawabannya)
- [ ] Suara tiruan bahasa Inggris: menunggu pengguna menyetujui syarat model resmi Kyutai di Hugging Face
- [ ] Gambar Veno di landing page masih kasar. Kodenya di branch `veno-interaktif` di veno-website, hanya ada di laptop pengguna; jangan di-push tanpa diminta
- [ ] Sisa kelemahan tugas sulit: perilaku lama yang ikut hilang saat kode diubah (`cari` di `migrasi`), dan aturan yang tertulis di dalam berkas kodenya sendiri (`jadwal`)
- [ ] Pembuktian tes masih bisa diakali: saat diminta merusak kode yang diuji, model merusak berkas tesnya sendiri dan tetap diterima (`weak` di `apps/gnome/agent/loop.js`)
