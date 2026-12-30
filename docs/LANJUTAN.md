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

## Sedang dikerjakan: suara lokal Pocket TTS (branch `suara-lokal`)

Keputusan pengguna: Indonesia meniru contoh suara pertama; Inggris memakai suara bawaan `javert` dengan efek monster. Pilihan bahasa jawaban hanya Inggris dan Indonesia, bawaannya Inggris. Rekaman mikrofon harus tetap di laptop.

- [x] Dicoba di laptop ini: 2,2 kali lebih cepat dari durasinya, memori 364 MB, kalimat pertama di bawah 1 detik
- [x] `apps/gnome/pasang-suara.sh`, sudah dijalankan; hasilnya di `~/.local/share/veno/suara`
- [x] `apps/gnome/agent/pocket.js` ditulis, **belum pernah dijalankan**
- [ ] Uji `pocket.js`: `read()`, `sentences()`, `terbilang()`, `stop()`, server mati sendiri, dan HF_HUB_OFFLINE
- [ ] Sambungkan di `agent/voice.js`: fish.audio bila dipasang, lalu Pocket TTS, lalu espeak. `hush()` harus menghentikannya. Bersihkan Markdown dari teks yang dibacakan
- [ ] `window.js` `close()` memanggil `stop()` dari `pocket.js`
- [ ] Bahasa: skema `language` hanya `en` dan `id`, bawaan `en`; `TUNABLE` di `agent/tools.js`; pilihan di `body.js` (jangan ubah `LANGS` di `preview/lines.js`); `tests/agent.js:114` memakai `jv`
- [ ] Ekstensi punya salinan skema sendiri: celetukan di desktop baru ikut setelah `install-symbiote.sh` dan masuk ulang
- [ ] Keterangan di halaman Interaksi, tes `tests/suara.js`, lalu pasang, gabung ke `main`, push

## Belum dikerjakan

- [ ] Panggilan "hi Veno" dan bicara lewat mikrofon: semuanya lokal, mati sampai dinyalakan, ada tanda sedang mendengar, rekaman tidak disimpan, izin berisiko tetap diklik. Whisper small butuh sekitar 7 detik per ucapan; cari yang lebih ringan
- [ ] Hemat token: versi sekarang memakai sekitar 16% lebih banyak token daripada awal pada tugas kecil (843 ribu dibanding 725 ribu, sama-sama 8/8 benar). Cari sebabnya
- [ ] Tugas sulit masih lemah: 1 dari 6 dengan good-ai
- [ ] Tes buatan Veno kadang melewatkan satu batas (`tes` gagal di uji terakhir)
- [ ] Suara tiruan bahasa Inggris: menunggu pengguna menyetujui syarat model resmi Kyutai di Hugging Face
- [ ] Gambar Veno di landing page masih kasar
