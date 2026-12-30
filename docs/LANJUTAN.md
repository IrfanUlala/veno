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

## Di branch `tampilan-gambar-di-obrolan`, belum di `main`

- `potret.js`, alat `tampilkan_gambar`, dan gambar dari `r.image` di obrolan (`chat.js`).
- Penulisan MCP tidak lagi membekukan jendela (`serve` di `agent/claude.js`), dan jendela tes tidak lagi mengambil soket Veno yang asli (`window.js`).
- Petunjuk memanggil beberapa alat sekaligus, dan jam dipindah ke akhir petunjuk supaya cache awet (`agent/agent.js`).
- Batas waktu `tests/tugas.js` dinaikkan (150 dan 420 detik).

## Yang harus dikerjakan

1. Loloskan `tests/kendali.js` (butuh layar virtual), lalu `screen`, `agent`, `kerangka`, `links`, `test`, dan `ui.js`.
2. Cadangkan `~/.local/share/veno-app`, pasang, gabungkan ke `main`, push, buka lagi Veno.
3. Ulangi `tests/tugas.js 9router:good-ai` untuk `ngoding`, `sulit`, dan tugas umum. Bandingkan jumlah putaran dan token dengan angka di bawah.
4. Selesaikan uji landing page di `~/.cache/veno-uji/web2` (sesi "pada bagian landing page…"), nilai hasilnya, lalu simpan ke branch baru di `veno-website` lewat worktree.
5. Bersihkan: sesi dan proyek `web2` dari Veno, dan kembalikan `work-folder` ke `veno-website`.
6. Perbarui `PERAN-DAN-INGATAN.md` (bagian 42), lalu laporan akhir.

## Angka sejauh ini (good-ai)

| Uji | Hasil |
|---|---|
| ngoding, sebelum | 10 dari 10 benar, 1 salah lapor, 631 rb token |
| umum | 15 dari 18; tiga sisanya kena batas waktu 75 detik |
| sulit, sebelum | 1 dari 3 |
| sulit, sesudah pemadatan | 1 dari 6; empat kena batas waktu 240 detik, satu salah di kasus `min()` |
| landing page | 256 rb token (176 rb dari cache), 219 detik; sesi lama 1,5 juta dan tidak tuntas |
