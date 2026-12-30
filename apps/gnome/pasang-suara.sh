#!/bin/sh
# Memasang suara lokal Veno (Pocket TTS, Kyutai) untuk pengguna ini saja. Pakai: sh pasang-suara.sh contoh-suara.mp3
# Contoh suaranya, 10 sampai 20 detik, ditiru untuk bahasa Indonesia dan tetap di komputer ini. Pakai suara yang memang boleh Anda pakai.
set -eu
[ $# = 1 ] && [ -f "$1" ] || { echo "Pakai: sh pasang-suara.sh contoh-suara.mp3" >&2; exit 1; }
for p in curl ffmpeg tar sha256sum gst-launch-1.0; do command -v "$p" >/dev/null || { echo "Belum ada: $p" >&2; exit 1; }; done
[ "$(uname -m)" = x86_64 ] || { echo "Baru tersedia untuk x86_64." >&2; exit 1; }
dir="${XDG_DATA_HOME:-$HOME/.local/share}/veno/suara" tmp="$(mktemp -d)"
trap 'rm -r -- "$tmp"' EXIT
mkdir -p "$dir"
name=pocket-tts-4.0.1-x86_64-unknown-linux-gnu
curl -fL --progress-bar -o "$tmp/p.tar.gz" "https://github.com/kyutai-labs/pocket-tts/releases/download/v4.0.2/$name.tar.gz"
echo "f89e1d3c85d5290796eb732407f3ef563243504f01473caf2c8640e5402ba79f  $tmp/p.tar.gz" | sha256sum -c --quiet -
tar xzf "$tmp/p.tar.gz" -C "$tmp"
install -m 755 "$tmp/$name/pocket-tts" "$dir/pocket-tts.baru" && mv "$dir/pocket-tts.baru" "$dir/pocket-tts"
# Model Indonesia buatan komunitas (CC-BY-4.0), dikunci pada satu versi. Ambang berhentinya mengikuti anjuran pembuatnya.
curl -fsL -o "$tmp/id.yaml" https://huggingface.co/anak10thn/pocket-tts-indonesian/resolve/17257664e384561c957b02ac92edd1a24807f0e5/indonesian_6l.yaml
sed 's/^default_temperature: .*/&\ndefault_eos_threshold: -6.0/' "$tmp/id.yaml" > "$dir/id.yaml"
ffmpeg -v error -y -i "$1" -t 20 -ac 1 -ar 24000 "$tmp/contoh.wav"
echo "Menyiapkan suara Indonesia. Unduhan pertamanya sekitar 440 MB."
"$dir/pocket-tts" export-voice -q --config "$dir/id.yaml" "$tmp/contoh.wav" "$dir/id.safetensors"
"$dir/pocket-tts" generate -q --quantize --config "$dir/id.yaml" --voice "$dir/id.safetensors" --text "Kami adalah Veno." --output-path "$tmp/id.wav"
echo "Menyiapkan suara Inggris. Unduhan pertamanya sekitar 220 MB."
"$dir/pocket-tts" generate -q --quantize --language english --voice javert --text "We are Veno." --output-path "$tmp/en.wav"
touch "$dir/en.siap"
echo "Suara Veno terpasang di $dir"
