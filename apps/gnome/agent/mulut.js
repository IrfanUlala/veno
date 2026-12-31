// Suara yang diucapkan kepala Veno di desktop: tiap potongnya dibaca gerak mulutnya, dikirim ke tubuhnya, lalu dibunyikan di sini bersamaan.
// Yang dikirim hanya gerak mulut, bukan suara atau tulisannya. Tanpa GStreamer atau tanpa tubuh di desktop, suaranya dibunyikan dengan cara biasa.
import GLib from 'gi://GLib';
import {listen, pack} from '../../../gnome-extension/preview/lips.js';
import {sleep} from './run.js';

const EVERY = 1, PART = .25; // detik antara dua kabar letak yang terdengar, dan panjang tiap kiriman ke pemutar
let body = null, Gst;
// Tubuh yang meminjamkan kepalanya, dari desktop.js. sink: pengganti pemutarnya, untuk tes.
let sink = 'autoaudiosink';
export const lend = (desktop, out = 'autoaudiosink') => { body = desktop; sink = out; };
export async function mouth() {
    if (!body?.alive || !body.speak) return null;
    if (Gst === undefined) try { Gst = (await import('gi://Gst?version=1.0')).default; Gst.init(null); } catch { Gst = null; }
    return Gst ? utter : null;
}

// bytes: PCM 16 bit satu saluran. Selesai setelah seluruhnya terdengar; dibatalkan: melempar.
async function utter(bytes, rate, cancel) {
    const own = bytes.slice(0, bytes.length & ~1), led = await body.speak(pack(listen(new Int16Array(own.buffer), rate)));
    const stopped = () => { if (cancel.is_cancelled()) { body.quiet(); throw new Error('Dihentikan.'); } };
    stopped();
    const pipe = Gst.parse_launch(`appsrc name=masuk format=time caps=audio/x-raw,format=S16LE,rate=${rate},channels=1,layout=interleaved ! audioconvert ! audioresample ! ${sink}`), bus = pipe.get_bus();
    try {
        const from = pipe.get_by_name('masuk'); let told = -EVERY;
        pipe.set_state(Gst.State.PLAYING);
        for (let i = 0, size = Math.round(rate * PART) * 2; i < own.length; i += size) {
            const part = Gst.Buffer.new_wrapped(own.subarray(i, i + size)); part.pts = i / 2 / rate * 1e9; part.duration = part.get_size() / 2 / rate * 1e9;
            from.emit('push-buffer', part);
        }
        from.emit('end-of-stream');
        for (const last = GLib.get_monotonic_time() + (own.length / 2 / rate + 10) * 1e6; GLib.get_monotonic_time() < last;) {
            const m = bus.pop_filtered(Gst.MessageType.EOS | Gst.MessageType.ERROR);
            if (m?.type === Gst.MessageType.ERROR) throw new Error(m.parse_error()[0].message);
            if (m) return;
            stopped();
            const [ok, at] = pipe.query_position(Gst.Format.TIME), s = at / 1e9;
            if (led && ok && s > 0 && s - told >= EVERY) { told = s; body.heard(s); }
            await sleep(40);
        }
    } finally { pipe.set_state(Gst.State.NULL); }
}
