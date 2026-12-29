#!/bin/sh
set -eu
cd "$(dirname "$0")"
dest="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/veno@venoslime"
mkdir -p "$dest"
cp -r veno@venoslime/. "$dest/"
glib-compile-schemas --strict "$dest/schemas"
echo "Terpasang. Keluar-masuk sesi, lalu: gnome-extensions enable veno@venoslime"
