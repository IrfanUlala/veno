// Membacakan jawaban. Bawaannya suara yang sudah ada di komputer ini (Speech Dispatcher atau eSpeak), tanpa jaringan.
// Bila pengguna memasang suara fish.audio, teks jawabannya dikirim ke sana; bila gagal, kembali ke suara lokal.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {pour} from './http.js';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
let now = null;
const has = p => !!GLib.find_program_in_path(p);
export const KEY = 'fish-audio', HOST = 'https://api.fish.audio';
export const canSpeak = () => ['spd-say', 'espeak-ng'].some(has);
// Nomor suara dari alamat halamannya, atau nomornya sendiri. Kosong bila tidak dikenal.
export const voiceId = text => /(?:^|[/=\s])([0-9a-f]{32})(?![0-9a-f])/i.exec(text.trim())?.[1].toLowerCase() ?? '';
const spoken = text => text.replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 700);
export function argvFor(text, lang, have = has) {
    const v = lang === 'en' ? 'en' : 'id', said = spoken(text); // jawa dan sunda dibaca dengan suara indonesia
    if (!said) return null;
    return have('spd-say') ? ['spd-say', '-w', '-l', v, '--', said] : have('espeak-ng') ? ['espeak-ng', '-v', v, '--', said] : null;
}
// Pemutar yang menerima MP3 dari masukannya, supaya suaranya mulai sebelum unduhannya selesai.
export const player = (have = has) => have('gst-launch-1.0') ? ['gst-launch-1.0', '-q', 'fdsrc', '!', 'decodebin', '!', 'audioconvert', '!', 'audioresample', '!', 'autoaudiosink'] : have('ffplay') ? ['ffplay', '-nodisp', '-autoexit', '-loglevel', 'error', '-i', '-'] : null;

export function hush() { const n = now; now = null; n?.(); }
function local(text, lang) {
    const argv = argvFor(text, lang);
    if (!argv) return;
    const p = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE), stop = now = () => { p.send_signal(15); if (argv[0] === 'spd-say') Gio.Subprocess.new(['spd-say', '-S'], Gio.SubprocessFlags.STDERR_SILENCE); };
    p.wait_async(null).then(() => { if (now === stop) now = null; }, () => {});
}
// cloud: {key, voice, paid, host?, argv?} atau null. Hasil: null, atau kesalahan suara fish.audio.
export async function speak(text, lang, cloud = null) {
    hush();
    const said = spoken(text), argv = cloud?.argv ?? player();
    if (!said) return null;
    if (!cloud?.key || !cloud.voice || !argv) { local(text, lang); return null; }
    const cancel = new Gio.Cancellable(), stop = now = () => { cancel.cancel(); proc?.send_signal(15); };
    let proc = null;
    try {
        const n = await pour(`${cloud.host ?? HOST}/v1/tts`, {Authorization: `Bearer ${cloud.key}`, model: cloud.paid ? 's3-pro' : 's3-pro-free'}, {text: said, reference_id: cloud.voice, format: 'mp3', latency: 'balanced'},
            () => { proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE); return proc.get_stdin_pipe(); }, cancel);
        if (!n) throw new Error('Suaranya kosong.');
        await proc.wait_async(null);
        return null;
    } catch (e) {
        if (cancel.is_cancelled()) return null; // dihentikan, bukan gagal
        if (!proc) local(text, lang); // belum ada yang terdengar
        return e;
    } finally { if (now === stop) now = null; }
}
