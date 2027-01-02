# Petunjuk untuk agen koding

Kode jendela ada di `apps/gnome`, tubuh di `gnome-extension/preview`, dan penyambungnya ke desktop di `gnome-extension/symbiote@venoslime`. Semuanya GJS tanpa tahap build. Tubuh Veno tidak punya wajah, kecuali selama berbicara: kepalanya keluar dari badan (`preview/head.js`, `talk.js`, `lips.js`), sejauh ini baru di pratinjau.

## Memeriksa

Jalankan hanya tes yang terkait dengan berkas yang diubah: `gjs -m <berkas>`. Jangan menjalankan semuanya untuk perubahan kecil, dan paling banyak dua tes sekaligus.

| Yang diubah | Tesnya |
|---|---|
| `preview/tint.js`, warna, `style.css`, teks | `apps/gnome/tests/test.js` |
| gerak di `preview/` | `gnome-extension/tests/` `physics`, `pull`, `lentur`, `path`, `bond`, `visit`, `play` |
| gambar di `preview/mass-draw.js` | `gnome-extension/tests/` `pita`, `lentur`, `pull` |
| sarang (`preview/nest.js`) | `gnome-extension/tests/` `nest`, `lentur` |
| kepala dan mulut saat berbicara | `gnome-extension/tests/talk.js` |
| alat dan izin di `agent/` | `apps/gnome/tests/` `gate`, `loop`, `agent` |
| giliran layar antar percakapan (`agent/giliran.js`) | `apps/gnome/tests/giliran.js` |
| peta aplikasi dan kanal per proyek (`agent/peta.js`, `agent/upload.js`) | `apps/gnome/tests/` `peta`, `upload`, `gate` |
| aksi yang menunggu tentakel (`extension.js`, `bridge.js`, `body/main.js`) | `gnome-extension/tests/selaras.js` |
| peramban tersembunyi (`agent/halaman.js`) | `apps/gnome/tests/halaman.js`, butuh Firefox atau Chrome |
| hook pengguna (`agent/hooks.js`) | `apps/gnome/tests/hook.js` |
| proyek dan riwayat | `apps/gnome/tests/proyek.js` |

Di dalam kurungan Veno, `links`, `setara`, dan `kerangka` selalu gagal karena Sampah tidak tersedia di sana. Itu bukan akibat perubahanmu. `ui.js` butuh layar virtual; jangan dicoba di dalam kurungan.

## Menambah warna tubuh

Nama warnanya harus sama di lima tempat; `test.js` memeriksanya:

1. `TINT` di `gnome-extension/preview/tint.js`
2. `COLORS` di `apps/gnome/body.js`
3. `.warna.<nama>` di `apps/gnome/style.css`
4. `body-color` di `TUNABLE`, `apps/gnome/agent/tools.js`
5. `body-color` di `apps/gnome/schemas/io.github.irfanulala.veno.gschema.xml`

## Selesai

Perubahan baru terlihat setelah `apps/gnome/install.sh` dan `gnome-extension/install-symbiote.sh`, lalu keluar dan masuk lagi. Memasang, commit, dan push hanya bila pengguna memintanya.
