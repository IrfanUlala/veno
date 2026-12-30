# Lanjutan pekerjaan Veno

Diperbarui 2026-12-30, 23.45. Centang setiap yang selesai. Rinciannya di `PERAN-DAN-INGATAN.md` bagian 41 sampai 43.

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

## Sedang dikerjakan (urutan dari pengguna, 2026-12-31)

1. Sebab token naik 16% pada tugas kecil
2. Tugas sulit yang lemah
3. Tes buatan Veno yang melewatkan batas

Catatan terakhir:

- Token: kenaikan 16% sebagian besar naik-turun biasa. Yang boros adalah putaran yang isinya hanya memperbarui `rencana` (5 dari 21 di tugas `ganti`). Sedang diuji: petunjuk supaya `rencana` dipanggil bersama alat berikutnya (`agent/agent.js`, `agent/tools.js`). Pakai `RINCI=1` di `tests/tugas.js` untuk melihat urutan alat dan hasil yang dinilai salah
- Tugas sulit: `rumus` dulu gagal hampir selalu karena soalnya tidak tegas (posisi galat `min()`), sekarang 0 dan 4 diterima. Sebagian kegagalan lama hanya karena batas 240 detik, sekarang 420. Yang benar-benar lemah `migrasi`
- Tes yang melewatkan batas: `agent/loop.js` menagih sekali bukti bahwa tesnya bisa gagal, bila yang ditulis hanya tes. Dengan good-ai 4 dari 4 benar, sekitar 97 ribu token per tugas (dulu 55 ribu)
- `migrasi` gagal karena satu butir CARA.md terlewat (spasi ganda di tengah nama). Sekarang dokumen yang disebut di permintaan dicocokkan butir demi butir sekali sebelum selesai (`named()` di `agent/agent.js`, `spec` di `agent/loop.js`). Sedang diukur
- Petunjuk "panggil rencana bersama alat lain" di prompt tidak berpengaruh; larangannya dipindah ke jawaban alat `rencana`. Sedang diukur
- Kodenya di branch `hemat-dan-tes`, belum dipasang dan belum digabung ke `main`

## Belum dikerjakan

- [ ] Pengguna menilai suaranya langsung di Veno
- [ ] Celetukan di desktop baru mengikuti pilihan bahasa setelah `install-symbiote.sh` dan masuk ulang, karena ekstensi punya salinan skema sendiri
- [ ] Panggilan "hi Veno" dan bicara lewat mikrofon: semuanya lokal, mati sampai dinyalakan, ada tanda sedang mendengar, rekaman tidak disimpan, izin berisiko tetap diklik. Whisper small butuh sekitar 7 detik per ucapan; cari yang lebih ringan
- [ ] Gerak saat berbicara (permintaan pengguna 2026-12-30): selama membacakan jawaban, Veno keluar dari sarang dan berada di sekitar tengah layar. Setelah selesai atau dihentikan ia **tidak** langsung pulang: geraknya benar-benar bebas, apa pun yang ia bisa. Jangan dibatasi pada daftar gerak tertentu. Mengubah tubuh di `gnome-extension/`, jadi perlu `install-symbiote.sh` dan masuk ulang ke GNOME; kerjakan di branch tampilan terpisah. Pasang sekalian dengan pilihan bahasa untuk celetukan
- [ ] Kepala saat berbicara (lanjutan dari gerak di atas): selama berbicara, Veno mengeluarkan kepala yang berbicara ke arah layar. **Tunggu contoh tampilan dari pengguna; jangan dirancang sebelum contohnya ada.** Ini mengubah aturan "Tubuh Veno tidak punya wajah" di `AGENTS.md` dan "tanpa wajah" di petunjuk `apps/gnome/agent/agent.js`; perbarui keduanya saat dikerjakan
- [ ] Hemat token: versi sekarang memakai sekitar 16% lebih banyak token daripada awal pada tugas kecil (843 ribu dibanding 725 ribu, sama-sama 8/8 benar). Cari sebabnya
- [ ] Tugas sulit masih lemah: 1 dari 6 dengan good-ai
- [ ] Tes buatan Veno kadang melewatkan satu batas (`tes` gagal di uji terakhir)
- [ ] Suara tiruan bahasa Inggris: menunggu pengguna menyetujui syarat model resmi Kyutai di Hugging Face
- [ ] Gambar Veno di landing page masih kasar
