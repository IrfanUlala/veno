#!/bin/sh
# Memasang Veno Symbiote berdampingan dengan veno@venoslime. Tubuhnya memakai modul yang sama dengan pratinjau.
set -eu
cd "$(dirname "$0")"
dest="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/symbiote@venoslime"
mkdir -p "$dest"
cp -r symbiote@venoslime/. "$dest/"
cp veno@venoslime/commands.js preview/lines.js preview/lips.js "$dest/"
cp ../apps/gnome/schemas/*.gschema.xml "$dest/schemas/" # pengaturan bersama dengan jendela Veno
for m in symbiote gait bond mass mass-draw mood nest reach chain rect touch visit play tint watcher props lines head talk lips speaker; do cp "preview/$m.js" "$dest/body/"; done
glib-compile-schemas --strict "$dest/schemas"
echo "Terpasang di $dest"
echo "Keluar-masuk sesi, lalu: gnome-extensions enable symbiote@venoslime"
