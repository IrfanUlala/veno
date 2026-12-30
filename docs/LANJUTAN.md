# Catatan lanjutan (30 Desember 2026)

Untuk siapa pun yang meneruskan. Hapus berkas ini bila daftarnya habis. Rincian keputusannya ada di `PERAN-DAN-INGATAN.md` bagian 39 sampai 41.

## Permintaan pengguna

1. Veno diuji berulang dengan 9router `good-ai` sampai layak dipakai untuk ngoding dan pekerjaan lain seperti Claude Code, tanpa menghamburkan token. Tubuhnya (`gnome-extension/`) tidak diubah, supaya tidak perlu keluar dan masuk sesi.
2. Server MCP dengan kendali penuh atas Veno.
3. Tangkapan layar tampil sebagai gambar di obrolan.
4. Hasil uji landing page disimpan di branch baru `veno-website`, tidak di-push, dan perubahan pengguna di sana tidak disentuh.
5. Di akhir: laporan apa saja yang dikerjakan dan peningkatannya.

## Sudah di `main` dan terpasang

- Riwayat perintah latar, penolakan bukti palsu, batas membaca tanpa menulis.
- MCP (`kendali.js`, `agent/kendali.py`, pengaturan `remote-control`), pemadatan otomatis di tengah tugas, tampilan besar harus dipotret sebelum selesai.

## Menyusul, sekarang juga di `main`

- `potret.js`, alat `tampilkan_gambar`, dan gambar dari `r.image` di obrolan (`chat.js`).
- Penulisan MCP tidak lagi membekukan jendela (`serve` di `agent/claude.js`), dan jendela tes tidak lagi mengambil soket Veno yang asli (`window.js`).
- Petunjuk memanggil beberapa alat sekaligus, dan jam dipindah ke akhir petunjuk supaya cache awet (`agent/agent.js`).
- Batas waktu `tests/tugas.js` dinaikkan (150 dan 420 detik).

## Yang harus dikerjakan

1. Suara (menunggu pilihan pengguna: fish.audio atau lokal dengan efek). Kunci API di keyring; suara lokal jadi cadangan. Suara karakter Venom hanya untuk pemakaian pribadi, jangan jadi bawaan.
2. Panggilan "hi Veno": pendeteksi kata di laptop, mikrofon mati secara bawaan, ada tanda saat mendengar, izin berisiko tetap diklik. Laptopnya i5-5300U, RAM 8 GB. Model kata kunci bahasa Indonesia belum ditemukan.
3. Tugas sulit dengan good-ai masih lemah; lihat bagian 42 di `PERAN-DAN-INGATAN.md`.

Hasil landing page ada di branch lokal `veno-interaktif` di `veno-website`, belum di-push.
