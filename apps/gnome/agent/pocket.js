// Suara lokal dari Pocket TTS: server kecil di komputer ini, hanya menyala saat membacakan. Tidak ada yang dikirim ke luar.
// Dipasang dengan pasang-suara.sh. Indonesia meniru contoh suara milik pengguna; Inggris memakai suara bawaan dengan efek monster.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {sleep} from './run.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_async', 'communicate_finish');
Gio._promisify(Soup.Session.prototype, 'send_and_read_async', 'send_and_read_finish');
const HOME = GLib.build_filenamev([GLib.get_user_data_dir(), 'veno', 'suara']), IDLE = 120, RATE = 44100;
const there = p => GLib.file_test(p, GLib.FileTest.EXISTS), found = p => !!GLib.find_program_in_path(p);
const session = new Soup.Session({timeout: 60});
// Suara tiap bahasa. Berkasnya di folder suara; efeknya dijalankan ffmpeg per kalimat.
const LOUD = 'loudnorm=I=-16';
export const VOICES = {
    id: {needs: ['id.yaml', 'id.safetensors'], args: d => ['--config', `${d}/id.yaml`, '--default-voice', `${d}/id.safetensors`], effect: `[0]${LOUD}`},
    en: {needs: ['en.siap'], args: () => ['--language', 'english', '--default-voice', 'javert'], effect: `[0]aresample=44100,asplit=3[a][b][c];[a]asetrate=44100*0.80,aresample=44100,atempo=1.2[a1];[b]asetrate=44100*0.62,aresample=44100,atempo=1.5,volume=0.7[b1];[c]asetrate=44100*0.78,aresample=44100,atempo=1.23,tremolo=f=28:d=0.5,volume=0.5[c1];[a1][b1][c1]amix=3:normalize=0,bass=g=5,lowpass=6500,aecho=0.8:0.6:35:0.2,acompressor,${LOUD}`},
};
export const ready = (lang, dir = HOME) => !!VOICES[lang] && ['pocket-tts', ...VOICES[lang].needs].every(f => there(`${dir}/${f}`)) && found('ffmpeg') && found('gst-launch-1.0');

// Bilangan bulat sebagai kata: model Indonesianya tidak mengenal angka.
const ONES = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];
export function terbilang(n) {
    const rest = (r, head) => r ? `${head} ${terbilang(r)}` : head;
    if (n < 12) return ONES[n];
    if (n < 20) return `${ONES[n - 10]} belas`;
    if (n < 100) return rest(n % 10, `${ONES[Math.floor(n / 10)]} puluh`);
    if (n < 200) return rest(n - 100, 'seratus');
    if (n < 1000) return rest(n % 100, `${ONES[Math.floor(n / 100)]} ratus`);
    if (n < 2000) return rest(n - 1000, 'seribu');
    for (const [size, name] of [[1e9, 'miliar'], [1e6, 'juta'], [1e3, 'ribu']]) if (n >= size) return rest(n % size, `${terbilang(Math.floor(n / size))} ${name}`);
}
const spell = s => s.replace(/(\d)\.(?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1 koma ').replace(/%/g, ' persen').replace(/\d+/g, d => d.length > 12 || /^0\d/.test(d) ? [...d].map(c => ONES[+c]).join(' ') : terbilang(+d));
// Kalimat yang akan diucapkan. Pendek-pendek, karena teks panjang membuat modelnya ngawur.
export function sentences(text, lang) {
    const said = lang === 'id' ? spell(text) : text, out = [];
    for (const s of said.split(/(?<=[.!?;:])\s+|\n+/)) {
        let line = '';
        for (const w of s.trim().split(/\s+/)) { if (line && line.length + w.length > 140) { out.push(line); line = ''; } line += (line ? ' ' : '') + w; }
        if (/[\p{L}\p{N}]/u.test(line)) out.push(line);
    }
    return out;
}

let server = null, timer = 0;
const rest = () => { if (timer) GLib.source_remove(timer); timer = 0; };
export function stop() { rest(); server?.proc.send_signal(15); server = null; }
function freePort() { const l = new Gio.SocketListener(), port = l.add_any_inet_port(null); l.close(); return port; }
async function start(lang, dir, cancel) {
    rest();
    if (server?.lang === lang && server.dir === dir && !server.dead) return server;
    stop();
    // setpriv: servernya ikut mati bila Veno mati mendadak. Tanpa internet: semua modelnya sudah terunduh saat dipasang.
    const port = freePort(), l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE}); l.setenv('HF_HUB_OFFLINE', '1', true);
    const me = server = {lang, dir, url: `http://127.0.0.1:${port}`, dead: false, proc: l.spawnv([...found('setpriv') ? ['setpriv', '--pdeathsig', 'TERM'] : [], 'nice', `${dir}/pocket-tts`, 'serve', '--quantize', '--host', '127.0.0.1', '--port', `${port}`, ...VOICES[lang].args(dir)])};
    me.proc.wait_async(null, () => { me.dead = true; if (server === me) server = null; });
    for (let i = 0; i < 150; i++) {
        if (cancel.is_cancelled()) throw new Error('Dihentikan.');
        if (me.dead) break;
        const m = Soup.Message.new('GET', `${me.url}/health`);
        try { await session.send_and_read_async(m, GLib.PRIORITY_DEFAULT, cancel); if (m.status_code) return me; } catch { /* belum siap */ }
        await sleep(200);
    }
    if (server === me) stop();
    throw new Error('Mesin suaranya tidak mau menyala.');
}
async function make(at, text, cancel) {
    const m = Soup.Message.new('POST', `${at.url}/tts`), form = new Soup.Multipart(Soup.FORM_MIME_TYPE_MULTIPART);
    form.append_form_string('text', text);
    m.set_request_body_from_bytes(null, form.to_message(m.get_request_headers()));
    const wav = await session.send_and_read_async(m, GLib.PRIORITY_DEFAULT, cancel);
    if (m.status_code !== 200 || wav.get_size() < 100) throw new Error(`Mesin suaranya gagal (${m.status_code}).`);
    const p = Gio.Subprocess.new(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-filter_complex', VOICES[at.lang].effect, '-ar', `${RATE}`, '-ac', '1', '-f', 's16le', 'pipe:1'], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_SILENCE);
    const [pcm] = await p.communicate_async(wav, cancel);
    if (!p.get_successful() || !pcm?.get_size()) throw new Error('Efek suaranya gagal.');
    return pcm;
}
const PLAYER = ['gst-launch-1.0', '-q', 'fdsrc', '!', 'rawaudioparse', 'format=pcm', 'pcm-format=s16le', `sample-rate=${RATE}`, 'num-channels=1', '!', 'audioconvert', '!', 'audioresample', '!', 'autoaudiosink'];
// utter: cara membunyikan tiap kalimat sendiri-sendiri, dari mulut.js.
// Membacakan sampai selesai. Kalimat berikutnya disiapkan selagi yang sebelumnya terdengar. Kesalahannya membawa `heard`: sudah ada yang terdengar.
export async function read(text, lang, cancel, {dir = HOME, argv = PLAYER, idle = IDLE, utter = null} = {}) {
    const lines = sentences(text, lang);
    if (!lines.length) return;
    let player = null, id = 0, heard = false;
    try {
        const at = await start(lang, dir, cancel); let next = make(at, lines[0], cancel);
        for (let i = 0; i < lines.length; i++) {
            const pcm = await next; next = i + 1 < lines.length ? make(at, lines[i + 1], cancel) : null; next?.catch(() => {});
            if (utter) { heard = true; await utter(pcm.toArray(), RATE, cancel); continue; }
            if (!player) { player = Gio.Subprocess.new(argv, Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE); id = cancel.connect(() => player.send_signal(15)); }
            const all = pcm.toArray(), pipe = player.get_stdin_pipe();
            for (let n = 0; n < all.length;) n += await pipe.write_bytes_async(new GLib.Bytes(all.subarray(n, n + 65536)), GLib.PRIORITY_DEFAULT, cancel);
        }
        if (player) { player.get_stdin_pipe().close(null); await player.wait_async(null); }
    } catch (e) { player?.send_signal(15); e.heard = heard || !!player; throw e; } finally {
        if (id) GLib.idle_add(GLib.PRIORITY_DEFAULT, () => { cancel.disconnect(id); return GLib.SOURCE_REMOVE; });
        rest(); if (server) timer = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, idle, () => { timer = 0; stop(); return GLib.SOURCE_REMOVE; });
    }
}
