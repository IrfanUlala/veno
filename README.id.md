<p align="center"><img src="assets/veno.png" width="260" alt="Veno, lendir keemasan dengan urat bercabang"></p>

# Veno

[English](README.md)

**Lendir hidup yang akan menjadi agent AI di desktop Anda.** Veno merayap di layar, bereaksi terhadap Anda, dan menjalankan aksi desktop. Ia terinspirasi dari *Physarum polycephalum*, jamur lendir tanpa otak yang tetap bisa menemukan jalan.

> [!NOTE]
> Masih prototipe awal. Tubuhnya di GNOME sudah berfungsi, tetapi agent AI-nya belum dibuat.

| Bagian | Status |
|---|---|
| Tubuh beranimasi dan aksi dasar, GNOME Shell 50 | Prototipe berfungsi |
| Aplikasi desktop untuk obrolan, riwayat, dan persetujuan | Baru kerangka |
| Agent AI | Direncanakan |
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

Veno hanya menjalankan aksi dari daftar tetap, tidak pernah perintah shell. Menutup jendela selalu meminta konfirmasi. Ekstensi ini tidak mengakses jaringan.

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

[GPL-2.0-or-later](LICENSE)
