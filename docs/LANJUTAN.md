# Lanjutan pekerjaan Veno

Diperbarui 2026-12-31. Centang setiap yang selesai. Rinciannya di `PERAN-DAN-INGATAN.md` bagian 41 sampai 46.

**Bila pengguna menulis "lanjutkan":** tidak ada pekerjaan yang tertinggal setengah jalan. Kepala Veno yang berbicara menunggu penilaian pengguna di pratinjau. Sesudah dinilai, sambungkan ke desktop bersama gerak ke tengah layar dan bahasa celetukan, supaya pengguna cukup sekali keluar dan masuk ke GNOME.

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

- [x] Tombol lampiran membuka pilihan gambar atau dokumen; tombol suara berisi dua sakelar; tombol speaker, salin, ubah, dan buat ulang di bawah setiap pesan; perbincangan lewat suara bila kedua sakelar menyala (`suara.js`, `agent/ucapan.js`, bagian 46). Diuji dengan suara buatan, belum dengan suara pengguna

## Belum dikerjakan

- [ ] Pengguna menilai perbincangan lewat suara, terutama: seberapa sering ucapannya salah tertulis, dan apakah 12 detik menunggu lanjutan terlalu pendek atau terlalu panjang (`NEXT`, `ASK` di `apps/gnome/suara.js`)
- [ ] Veno belum bisa disela dengan suara selagi berbicara, karena mikrofonnya ditutup supaya tidak mendengar dirinya sendiri

- [ ] Pengguna mencoba "hi Veno" dengan suaranya sendiri; bila sering tidak terpanggil, longgarkan `WAKE` atau batas keras suara di `Voice`
- [ ] Pengguna menilai suaranya langsung di Veno
- [ ] Celetukan di desktop baru mengikuti pilihan bahasa setelah `install-symbiote.sh` dan masuk ulang, karena ekstensi punya salinan skema sendiri
- [ ] Gerak saat berbicara (permintaan pengguna 2026-12-30): selama membacakan jawaban, Veno keluar dari sarang dan berada di sekitar tengah layar. Setelah selesai atau dihentikan ia **tidak** langsung pulang: geraknya benar-benar bebas, apa pun yang ia bisa. Jangan dibatasi pada daftar gerak tertentu. Mengubah tubuh di `gnome-extension/`, jadi perlu `install-symbiote.sh` dan masuk ulang ke GNOME; kerjakan di branch tampilan terpisah. Pasang sekalian dengan pilihan bahasa untuk celetukan
- [ ] **Sedang dinilai pengguna (2026-12-31), cabang `tampilan-kepala-veno`:** contohnya sudah dikirim dan kepalanya sudah jadi di pratinjau (grup "Berbicara"). Belum disambungkan ke desktop: `agent/pocket.js` harus mengirim jejak dari `lips.js` dan letak suaranya ke ekstensi, `install-symbiote.sh` harus ikut menyalin `head talk lips`, dan petunjuk "tanpa wajah" di `agent.js` diperbarui. Dibuat ulang lebih realistis 2026-12-31 atas permintaan pengguna (boleh lebih berat asal lancar): lekuk wajah, serat dan pantulan basah yang dihitung sekali (`bake()`, sekitar 0,3 detik), bayangan dari kedalaman, gigi tak beraturan, air liur, leher berongga. Warna putih dan perak (pengguna memakai putih) dibingkai hitam di mata dan bibir lewat `Head.color`; ekstensi harus mengisinya. Satu gambar sekitar 31 ms dari jatah 40 ms, 25 gambar per detik di laptop pengguna. Tubuh di desktop digambar proses terpisah (`host.js`), jadi GNOME Shell tidak ikut tertahan, tetapi mesin suara bekerja bersamaan; ukur lagi di sana
- [ ] **Menunggu penilaian pengguna di pratinjau (bagian 47):** gerak jalan, kepala baru, bentuk yang meleleh, ingatan, jam malam, dan kartu izin. Sesudah disetujui: pasang kepala di `body/main.js` dan `install-symbiote.sh` (`head`, `talk`, `lips`), sambungkan bentuk `dengar` dan hasil `sebagian`
- [ ] Suara tiruan bahasa Inggris: menunggu pengguna menyetujui syarat model resmi Kyutai di Hugging Face
- [ ] Gambar Veno di landing page masih kasar. Kodenya di branch `veno-interaktif` di veno-website, hanya ada di laptop pengguna; jangan di-push tanpa diminta
- [ ] Sisa kelemahan tugas sulit: perilaku lama yang ikut hilang saat kode diubah (`cari` di `migrasi`), dan aturan yang tertulis di dalam berkas kodenya sendiri (`jadwal`)
- [ ] Pembuktian tes masih bisa diakali: saat diminta merusak kode yang diuji, model merusak berkas tesnya sendiri dan tetap diterima (`weak` di `apps/gnome/agent/loop.js`)
