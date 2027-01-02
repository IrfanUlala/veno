<p align="center"><img src="assets/veno.png" width="260" alt="Veno, wajah lendir keemasan yang menyeringai dengan mata bertentakel"></p>

# Veno

[English](README.md)

**Lendir hidup yang menjadi agent AI di desktop Anda.** Veno merayap di layar, bereaksi terhadap Anda, dan menjalankan aksi desktop. Ia terinspirasi dari *Physarum polycephalum*, jamur lendir tanpa otak yang tetap bisa menemukan jalan.

> [!NOTE]
> Masih prototipe awal. Tubuh dan agent AI-nya di GNOME sudah bisa dicoba.

| Bagian | Status |
|---|---|
| Tubuh beranimasi dan aksi dasar, GNOME Shell 50 | Prototipe berfungsi |
| Jendela untuk obrolan, tugas, riwayat, dan persetujuan, GNOME | Prototipe berfungsi |
| Agent AI, GNOME | Prototipe berfungsi |
| Aplikasi lintas platform (Tauri) | Baru kerangka |
| Kendali desktop di platform lain | Direncanakan |

Fokus saat ini adalah Fedora dengan GNOME.

## Coba di Fedora

```sh
git clone https://github.com/IrfanUlala/veno.git
cd veno
./gnome-extension/install.sh
```

Keluar lalu masuk lagi ke sesi Anda, kemudian jalankan `gnome-extensions enable veno@venoslime`.

| Tindakan | Cara |
|---|---|
| Beri perintah | `Super+Alt+V`, atau klik Veno |
| Seret | Dekati pelan-pelan, lalu tahan klik kiri |
| Tidur atau bangun | Klik kanan Veno |
| Tombol darurat | `Super+Alt+Esc` (hidupkan lagi dari menu panel) |

Perintah bisa dalam bahasa Indonesia atau Inggris: `buka browser`, `fokus terminal`, `workspace 2`, `tutup jendela`.

### Memperbarui

```sh
cd veno
git pull
./gnome-extension/install.sh
```

Keluar lalu masuk lagi untuk memuat versi baru.

### Menonaktifkan atau menghapus

```sh
gnome-extensions disable veno@venoslime     # matikan, tetap terpasang
gnome-extensions uninstall veno@venoslime   # hapus
```

### Veno tidak muncul

1. Cek versi dengan `gnome-shell --version`. Hanya GNOME 50 yang didukung.
2. Jika `gnome-extensions info veno@venoslime` menyatakan ekstensi tidak ada, jalankan lagi `install.sh`, lalu keluar dan masuk lagi.
3. Pastikan ekstensi diizinkan: `gsettings set org.gnome.shell disable-user-extensions false`
4. Jalankan `gnome-extensions enable veno@venoslime`.
5. Jika tulisan "Veno" ada di panel atas tetapi lendirnya tidak terlihat, mungkin ia sedang dihentikan. Pilih **Hentikan / hidupkan** dari menu itu. Veno juga bersembunyi saat ada jendela layar penuh, dan hanya hidup di monitor utama.
6. Masih tidak muncul? Cari pesan error dengan `journalctl --user -b -o cat /usr/bin/gnome-shell | grep -i veno`, lalu sertakan dalam [laporan bug](https://github.com/IrfanUlala/veno/issues/new/choose).

## Keamanan

Ekstensinya hanya menjalankan aksi dari daftar tetap dan tidak mengakses jaringan. Menutup jendela selalu dikonfirmasi di layar.

Memakai komputer (melihat isi jendela, mengklik, mengetik) butuh satu izin di layar, yang habis setelah 30 menit tidak dipakai, saat Veno ditutup, atau saat dihentikan darurat. Di halaman Izin, kemampuan ini bisa dimatikan atau dibebaskan dari izin itu. Mengetik ke terminal dikonfirmasi, kecuali perintah satu baris yang tidak berisiko dan Anda tulis sendiri. Tombol seperti Kirim, Hapus, atau Bayar, tombol tanpa nama, titik yang tidak dikenali, dan Enter di luar kolom pencarian, kolom alamat, dan penyunting teks ditanyakan di obrolan, dan kolom kata sandi tidak pernah dibaca atau diisi. Untuk membaca jendela, Veno menyalakan layanan aksesibilitas desktop.

Jendela Veno mengirim obrolan, ingatan yang relevan, dan isi jendela yang ia lihat, kadang berupa potret, ke penyedia otak yang aktif. Kata pencarian dikirim ke Brave Search dan ke Google di peramban Anda. Kunci disimpan di keyring sistem. Mode tugas mati sejak awal. Jika dinyalakan, Veno mengubah berkas dan menjalankan perintah terkurung yang tidak berisiko tanpa bertanya di proyek yang bisa dikembalikan; matikan ini di halaman Izin bila ingin selalu ditanya. Menghapus, perintah dengan internet, commit, push, dan berkas rahasia tetap ditanyakan, tetapi server dev bawaan proyek langsung dijalankan bila Anda memintanya, dan berjalan dengan internet. Bila `bubblewrap` terpasang, perintah berjalan terkurung: hanya folder itu yang bisa diubah, kunci dan profil peramban tidak terlihat, dan tanpa internet kecuali Anda setujui. Tanpa itu, perintah berjalan dengan semua hak akses Anda. Baca dulu sebelum mengizinkan. Di proyek, `/undo` mengembalikan perubahan berkas, termasuk oleh perintah terminal, kecuali berkas yang diabaikan git, berkas rahasia, berkas yang sangat besar, dan apa pun di luar folder proyek. Di obrolan umum, perubahan oleh perintah terminal tidak bisa diurungkan. Potongan obrolan lama dan dokumen yang cocok juga dikirim ke otak saat Veno mencarinya; dokumen hanya dari folder yang Anda pilih. Isian alat MCP dan API dikirim ke layanan yang Anda daftarkan, dan program server MCP berjalan dengan hak Anda, tanpa pengurung. Aksinya dicatat di `~/.local/share/veno/aktivitas.jsonl` selama 30 hari, tanpa teks yang diketik atau isi jendela dan berkas. `Super+Alt+Esc` menghentikan semuanya.

## Jendela Veno (GNOME)

Tempat Anda berbicara dengan Veno dan mengatur segalanya. Tekan `Super+Alt+V` atau klik tubuhnya di desktop untuk membukanya.

- **Obrolan**: mencari di web, memakai aplikasi seperti Firefox untuk Anda, membuka aplikasi, berpindah jendela dan workspace, mengingat hal tentang Anda, mencari di obrolan lama dan dokumen
- **Tugas**: otaknya bekerja di satu folder pilihan Anda, membaca dan mengubah berkas serta menjalankan perintah, sementara Veno menonton dan makin bosan. Mati sejak awal
- **Otak**: 9router, Anthropic, Claude (login Claude Code), Gemini, GPT, Ollama, atau penyedia lain dengan alamat dan token sendiri. Yang sudah ada di laptop bisa diimpor
- **Hook proyek**: perintah Anda sendiri, misalnya lint, yang selalu dijalankan setelah Veno mengubah berkas atau sebelum tugas ditutup. Ditambahkan di halaman proyek. Berjalan di pengurung yang sama seperti perintah Veno, tanpa internet; tanpa `bubblewrap` perintahnya berjalan dengan semua hak Anda. Keluarannya dikirim ke otak yang aktif
- **Kemampuan**: skill dan plugin dari Claude Code, Codex, dan lainnya. Hanya skill di dalam plugin yang didukung, bukan server MCP atau hook-nya
- **Sambungan**: server MCP dan layanan API yang Anda daftarkan sendiri
- **Aktivitas**: keadaan Veno, masalah yang berulang, jadwal, dan log
- **Kebutuhan**: apa yang diperlukan Veno di komputer ini, apa yang kurang, dan cara melengkapinya
- **Interaksi**: bahasa Veno, reaksinya terhadap ketikan dan kursor, dan aplikasi yang tidak boleh diganggu

Ketik `/` di obrolan untuk perintah seperti `/usage`, `/effort`, dan `/compact`. Tekan F1 untuk bantuan.

```sh
./gnome-extension/install-symbiote.sh   # tubuhnya di desktop; keluar lalu masuk lagi ke sesi
./apps/gnome/install.sh                 # jendelanya, muncul di menu aplikasi
```

Langsung dari folder ini, tanpa memasang:

```sh
./apps/gnome/veno          # jendela sungguhan
./apps/gnome/veno --demo   # contoh isi, tidak menyimpan apa pun
```

## Aplikasi desktop

Dibuat dengan [Tauri](https://tauri.app). Alur rilis sudah disiapkan untuk `.deb`, `.rpm`, `.AppImage`, `.dmg`, dan `.exe`. Draf `PKGBUILD` untuk Arch ada di `packaging/arch`. Belum ada rilis.

```sh
sudo dnf install webkit2gtk4.1-devel librsvg2-devel openssl-devel gcc rpm-build
cd apps/desktop
npm install
npm run dev
```

## Selengkapnya

Dokumen berikut berbahasa Inggris: [Arsitektur](docs/ARCHITECTURE.md) · [Roadmap](docs/ROADMAP.md) · [Kontribusi](CONTRIBUTING.md) · [Keamanan](SECURITY.md)

## Lisensi

Veno memakai dua lisensi:

- **Kode program**: open source, [GPL-2.0-or-later](LICENSE)
- **Karakter Veno** (tubuh, wajah, gerak, perilaku, sifat, dan gambarnya): kodenya terbuka untuk dilihat, tetapi terbatas, [Veno Character License](LICENSE-CHARACTER.md)

Karakternya boleh dilihat, dijalankan, diubah, dan diterbitkan di fork yang tetap terhubung ke repo ini. **Dilarang menyalin atau menulis ulang karakternya ke repo, aplikasi, atau produk lain** tanpa izin tertulis.
