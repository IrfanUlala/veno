#!/bin/sh
# Memasang pendengar "hi Veno" (faster-whisper) untuk pengguna ini saja. Suaranya diolah di komputer ini dan tidak disimpan.
set -eu
for p in uv parec; do command -v "$p" >/dev/null || { echo "Belum ada: $p" >&2; exit 1; }; done
dir="${XDG_DATA_HOME:-$HOME/.local/share}/veno/telinga"
uv venv -q --allow-existing --python 3.12 "$dir"
uv pip install -q --python "$dir/bin/python" 'faster-whisper==1.2.1' numpy
echo "Mengunduh model pendengarnya, sekitar 630 MB bila belum ada."
"$dir/bin/python" -I -c 'from faster_whisper import download_model as d; d("base"); d("small")'
touch "$dir/siap"
echo "Pendengar Veno terpasang di $dir. Nyalakan di Pengaturan, Interaksi, Panggilan suara."
