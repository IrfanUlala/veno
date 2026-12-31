// Membacakan jawaban. Bawaannya suara yang sudah ada di komputer ini (Speech Dispatcher atau eSpeak), tanpa jaringan.
// Urutannya: fish.audio bila pengguna memasangnya (teksnya dikirim ke sana), lalu Pocket TTS di komputer ini, lalu eSpeak.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {pour} from './http.js';
import {mouth} from './mulut.js';
import * as pocket from './pocket.js';

Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
Gio._promisify(Gio.Subprocess.prototype, 'communicate_async', 'communicate_finish');
let now = null;
const has = p => !!GLib.find_program_in_path(p);
export const KEY = 'fish-audio', HOST = 'https://api.fish.audio';
export const canSpeak = () => ['spd-say', 'espeak-ng'].some(has);
// Nomor suara dari alamat halamannya, atau nomornya sendiri. Kosong bila tidak dikenal.
export const voiceId = text => /(?:^|[/=\s])([0-9a-f]{32})(?![0-9a-f])/i.exec(text.trim())?.[1].toLowerCase() ?? '';
const spoken = text => text.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^\s*(#+|[-*>]|\d+\.)\s+/gm, '').replace(/[*`|]+|__/g, '').replace(/([^\s.!?:;,])[ \t]*\n+/g, '$1. ').replace(/https?:\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 700);
export function argvFor(text, lang, have = has) {
    const v = lang === 'en' ? 'en' : 'id', said = spoken(text); // jawa dan sunda dibaca dengan suara indonesia
    if (!said) return null;
    return have('spd-say') ? ['spd-say', '-w', '-l', v, '--', said] : have('espeak-ng') ? ['espeak-ng', '-v', v, '--', said] : null;
}
// Pemutar yang menerima MP3 dari masukannya, supaya suaranya mulai sebelum unduhannya selesai.
export const player = (have = has) => have('gst-launch-1.0') ? ['gst-launch-1.0', '-q', 'fdsrc', '!', 'decodebin', '!', 'audioconvert', '!', 'audioresample', '!', 'autoaudiosink'] : have('ffplay') ? ['ffplay', '-nodisp', '-autoexit', '-loglevel', 'error', '-i', '-'] : null;

export const talking = () => !!now;
export function hush() { const n = now; now = null; n?.(); }
const RATE = 44100;
// Hasil sebuah program sebagai PCM, untuk diucapkan kepalanya.
async function sound(argv, input, cancel) {
    const p = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE | (input ? Gio.SubprocessFlags.STDIN_PIPE : 0)), [all] = await p.communicate_async(input, cancel);
    if (!p.get_successful() || !all?.get_size()) throw new Error('Suaranya tidak bisa dibaca.');
    return all;
}
const decode = (input, cancel) => sound(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-ar', `${RATE}`, '-ac', '1', '-f', 's16le', 'pipe:1'], input, cancel);
async function local(text, lang, more = {}) {
    const utter = more.argv ? null : await mouth(), ready = pocket.ready(lang, more.dir), said = spoken(text);
    if (ready || utter && said && ['espeak-ng', 'ffmpeg'].every(has)) {
        const cancel = new Gio.Cancellable(), stop = now = () => cancel.cancel();
        try {
            if (ready) await pocket.read(said, lang, cancel, {...more, utter});
            else await utter((await decode(await sound(['espeak-ng', '--stdout', '-v', lang === 'en' ? 'en' : 'id', '--', said], null, cancel), cancel)).toArray(), RATE, cancel);
            return;
        } catch (e) {
            if (cancel.is_cancelled() || e.heard) return;
            logError(e, 'Veno');
        } finally { if (now === stop) now = null; }
    }
    plain(text, lang);
}
function plain(text, lang) {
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
    const utter = cloud?.key && cloud.voice && !cloud.argv && has('ffmpeg') ? await mouth() : null;
    if (!cloud?.key || !cloud.voice || !argv && !utter) { await local(text, lang, cloud?.pocket); return null; }
    const cancel = new Gio.Cancellable(), stop = now = () => { cancel.cancel(); proc?.send_signal(15); };
    let proc = null, heard = false;
    try {
        const kept = utter && Gio.MemoryOutputStream.new_resizable(); // diucapkan kepalanya: seluruhnya ditunggu dulu, supaya gerak mulutnya bisa dibaca
        const n = await pour(`${cloud.host ?? HOST}/v1/tts`, {Authorization: `Bearer ${cloud.key}`, model: cloud.paid ? 's3-pro' : 's3-pro-free'}, {text: said, reference_id: cloud.voice, format: 'mp3', latency: 'balanced'},
            () => { if (kept) return kept; proc = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE); return proc.get_stdin_pipe(); }, cancel);
        if (!n) throw new Error('Suaranya kosong.');
        if (kept) { const pcm = (await decode(kept.steal_as_bytes(), cancel)).toArray(); heard = true; await utter(pcm, RATE, cancel); } else await proc.wait_async(null);
        return null;
    } catch (e) {
        if (cancel.is_cancelled()) return null; // dihentikan, bukan gagal
        if (!proc && !heard) await local(text, lang, cloud.pocket); // belum ada yang terdengar
        return e;
    } finally { if (now === stop) now = null; }
}
