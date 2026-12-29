// Membacakan jawaban dengan suara yang sudah ada di komputer ini (Speech Dispatcher atau eSpeak). Tidak ada yang dikirim ke jaringan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

let now = null;
export const canSpeak = () => ['spd-say', 'espeak-ng'].some(p => GLib.find_program_in_path(p));
export function argvFor(text, lang, have = p => !!GLib.find_program_in_path(p)) {
    const v = lang === 'en' ? 'en' : 'id', said = text.replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 700); // jawa dan sunda dibaca dengan suara indonesia
    if (!said) return null;
    return have('spd-say') ? ['spd-say', '-w', '-l', v, '--', said] : have('espeak-ng') ? ['espeak-ng', '-v', v, '--', said] : null;
}
export function hush() { const p = now; now = null; if (p) { p.send_signal(15); if (GLib.find_program_in_path('spd-say')) Gio.Subprocess.new(['spd-say', '-S'], Gio.SubprocessFlags.STDERR_SILENCE); } }
export function speak(text, lang) {
    hush();
    const argv = argvFor(text, lang);
    if (!argv) return;
    const p = now = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);
    p.wait_async(null, () => { if (now === p) now = null; });
}
