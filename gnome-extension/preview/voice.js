// Suara untuk pratinjau: mesin suara yang sama dengan Veno, tetapi hasilnya disimpan ke berkas supaya bisa diputar ulang dan dibaca gerak mulutnya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {read, ready, stop} from '../../apps/gnome/agent/pocket.js';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
Gio._promisify(Gio.OutputStream.prototype, 'write_bytes_async', 'write_bytes_finish');
const DIR = GLib.build_filenamev([GLib.get_user_cache_dir(), 'veno', 'pratinjau-suara']);
export const quiet = stop;
const wave = (pcm, rate) => { // kepala berkas WAV, 16 bit satu saluran
    const b = new Uint8Array(44 + pcm.length), v = new DataView(b.buffer), put = (at, s) => [...s].forEach((c, i) => { b[at + i] = c.charCodeAt(0); });
    put(0, 'RIFF'); v.setUint32(4, 36 + pcm.length, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, pcm.length, true); b.set(pcm, 44);
    return b;
};
// Hasil: {path, pcm, rate}. Kalimat yang sama tidak dibuat dua kali.
export async function voiceOf(text, lang, cancel) {
    const path = `${DIR}/${GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, `${lang}\n${text}`, -1).slice(0, 24)}.wav`;
    if (!GLib.file_test(path, GLib.FileTest.EXISTS)) {
        GLib.mkdir_with_parents(DIR, 0o700);
        const raw = `${path}.pcm`;
        if (ready(lang)) {
            try { await read(text, lang, cancel, {argv: ['tee', raw]}); const [, pcm] = GLib.file_get_contents(raw); GLib.file_set_contents(path, wave(pcm, 44100)); } finally { try { Gio.File.new_for_path(raw).delete(null); } catch { /* tidak sempat dibuat */ } }
        } else { // belum memasang Pocket TTS
            if (!GLib.find_program_in_path('espeak-ng')) throw new Error('Belum ada mesin suara di komputer ini.');
            const p = Gio.Subprocess.new(['espeak-ng', '-v', lang, '-w', path, '--', text], Gio.SubprocessFlags.STDERR_SILENCE); await p.wait_async(cancel);
            if (!p.get_successful()) throw new Error('eSpeak gagal.');
        }
    }
    const [, all] = GLib.file_get_contents(path), v = new DataView(all.buffer, all.byteOffset), rate = v.getUint32(24, true), n = Math.floor((all.length - 44) / 2), pcm = new Int16Array(n);
    for (let i = 0; i < n; i++) pcm[i] = v.getInt16(44 + i * 2, true);
    return {path, pcm, rate};
}
