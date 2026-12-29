#!/bin/sh
# Memasang jendela Veno untuk pengguna ini saja, tanpa sudo. Aman dijalankan ulang untuk memperbarui.
set -eu
cd "$(dirname "$(readlink -f "$0")")"
data="${XDG_DATA_HOME:-$HOME/.local/share}"
app="$data/veno-app" bin="$HOME/.local/bin"
for p in gjs glib-compile-schemas python3; do command -v "$p" >/dev/null || { echo "Belum ada: $p" >&2; exit 1; }; done
gjs -c 'imports.gi.versions.Adw = "1"; imports.gi.versions.Soup = "3.0"; imports.gi.Adw; imports.gi.Soup; imports.gi.Secret' || { echo "Pasang dulu libadwaita, libsoup3, dan libsecret." >&2; exit 1; }
python3 -c 'import gi; gi.require_version("Atspi", "2.0"); from gi.repository import Atspi' 2>/dev/null || echo "Catatan: python3-gobject atau at-spi2-core belum ada, jadi Veno belum bisa membaca isi jendela." >&2
if [ -e "$bin/veno" ] && ! grep -q veno-app "$bin/veno"; then echo "$bin/veno sudah ada dan bukan milik Veno ini. Pindahkan dulu." >&2; exit 1; fi

# Isi lama diganti dengan salinan yang utuh. Ingatan, obrolan, dan kunci ada di tempat lain dan tidak disentuh.
icons="$data/icons/hicolor/256x256/apps"
mkdir -p "$icons" "$app/apps/gnome" "$app/gnome-extension/preview" "$bin" "$data/applications"
cp -r ./*.js style.css veno agent schemas "$app/apps/gnome/"
cp ../../gnome-extension/preview/*.js "$app/gnome-extension/preview/"
cp ../desktop/src-tauri/icons/128x128@2x.png "$icons/io.github.irfanulala.Veno.png"
glib-compile-schemas --strict "$app/apps/gnome/schemas"
printf '#!/bin/sh\nexec gjs -m "%s/apps/gnome/main.js" "$@"\n' "$app" > "$bin/veno"
chmod +x "$bin/veno"
cat > "$data/applications/io.github.irfanulala.Veno.desktop" <<D
[Desktop Entry]
Type=Application
Name=Veno
Comment=Mengobrol dengan Veno dan mengatur perilakunya
Exec="$bin/veno"
Icon=io.github.irfanulala.Veno
Categories=Utility;
StartupNotify=true
D
echo "Jendela Veno terpasang. Buka lewat menu aplikasi, atau jalankan: veno"
