// gjs -m pasang.js: yang terpasang harus lengkap dan melakukan semua yang ada di pratinjau. Dipasang ke folder sementara, bukan ke desktop.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {fine, listen, pack} from '../preview/lips.js';
import {tint} from '../preview/tint.js';

Gio._promisify(Gio.DataInputStream.prototype, 'read_line_async', 'read_line_finish_utf8');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
let n = 0; const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]), ROOT = GLib.canonicalize_filename('../..', HERE), read = p => new TextDecoder().decode(GLib.file_get_contents(p)[1]);
const dir = GLib.dir_make_tmp('veno-pasang-XXXXXX'), there = p => GLib.file_test(p, GLib.FileTest.EXISTS);
const run = async (argv, env = {}) => { const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDOUT_SILENCE}); for (const k in env) l.setenv(k, env[k], true); const p = l.spawnv(argv); await p.wait_async(null); return p.get_successful(); };
const wipe = f => { if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) { const e = f.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null); for (let i; (i = e.next_file(null));) wipe(f.get_child(i.get_name())); } f.delete(null); };

async function main() {
    ok(await run(['sh', `${ROOT}/gnome-extension/install-symbiote.sh`], {XDG_DATA_HOME: dir}), 'pemasangnya gagal');
    const at = `${dir}/gnome-shell/extensions/symbiote@venoslime`, seen = new Set();
    // Semua berkas yang disebut, langsung atau lewat berkas lain, ikut tersalin dan sama dengan sumbernya.
    const follow = file => {
        if (seen.has(file)) return; seen.add(file);
        ok(there(file), `tidak ikut terpasang: ${file.slice(at.length + 1)}`);
        for (const [, to] of read(file).matchAll(/^import .*from '(\.[^']+)';/gm)) follow(GLib.canonicalize_filename(to, GLib.path_get_dirname(file)));
    };
    for (const f of ['extension.js', 'prefs.js', 'body/main.js'].filter(f => f === 'body/main.js' || there(`${ROOT}/gnome-extension/symbiote@venoslime/${f}`))) follow(`${at}/${f}`);
    for (const m of ['head', 'talk', 'lips', 'speaker', 'watcher', 'props', 'mood', 'play', 'visit', 'nest', 'bond']) ok(seen.has(`${at}/body/${m}.js`) && read(`${at}/body/${m}.js`) === read(`${ROOT}/gnome-extension/preview/${m}.js`), `${m}.js tidak dipakai atau berbeda dari pratinjau`);

    // Tiap kelompok tombol di pratinjau punya pemicunya di pemakaian sungguhan: [berkas, yang harus ada di sana].
    const A = 'apps/gnome/', E = 'gnome-extension/symbiote@venoslime/', USED = {
        'berbicara': [[`${A}agent/mulut.js`, /body\.speak\(pack\(/], [`${A}agent/voice.js`, /await mouth\(\)/], [`${A}window.js`, /lend\(this\.desktop\)/], [`${E}bridge.js`, /'speak' && fine/], [`${E}extension.js`, /_do\('speak'/]],
        'berhenti bicara': [[`${A}agent/mulut.js`, /body\.quiet\(\)/], [`${E}bridge.js`, /'quiet'/]],
        'tahap pekerjaan': [[`${A}window.js`, /desktop\.stage\?\.\(name\)/], [`${E}extension.js`, /_do\('stage'/]],
        'selesai, sebagian, gagal': [[`${A}chat.js`, /_rest\(state === 'sebagian' \? state/], [`${A}agent/desktop.js`, /type: 'finish'/], [`${E}bridge.js`, /'finish'/]],
        'mendengarkan': [[`${A}suara.js`, /app\.hearing\(true, level\)/], [`${A}window.js`, /desktop\.hear\?\./], [`${A}agent/telinga.py`, /say\("keras"/], [`${E}bridge.js`, /_do\('hear', c\.on/]],
        'kartu izin': [[`${A}window.js`, /desktop\.asked\(\)/], [`${E}body/main.js`, /watcher\.card = /]],
        'lupakan': [[`${A}memory.js`, /app\.forgotten\(\)/], [`${A}window.js`, /desktop\.forget\?\./], [`${E}bridge.js`, /'forget'/]],
        'jam': [[`${E}body/main.js`, /mood\.hour = /], [`${A}tank.js`, /mood\.hour = /]],
        'kembali ke laptop': [[`${E}extension.js`, /_do\('greet'/]],
        'sarang, makan, tidur, amuk, geli': [[`${E}extension.js`, /_do\('nest'\)/], [`${E}extension.js`, /_do\('feed'/], [`${E}extension.js`, /_do\('sleep'/], [`${E}extension.js`, /_do\('down'/], [`${E}body/main.js`, /veno\.tear\(/], [`${E}extension.js`, /_do\('tickle'/]],
        'menarik jendela dan membuka aplikasi': [[`${E}extension.js`, /'seize', /], [`${E}extension.js`, /'strike', /]],
        'jendela dan tepi layar': [[`${E}extension.js`, /send\('r'/], [`${E}extension.js`, /send\('b'/]], 'warna': [[`${E}extension.js`, /color: p\.get_string\('body-color'\)/]]};
    for (const [what, list] of Object.entries(USED)) for (const [file, want] of list) ok(want.test(read(`${ROOT}/${file}`)), `${what}: tidak ada pemicunya di ${file}`);

    // Tubuh yang terpasang dijalankan sungguhan, seperti oleh desktop.
    const p = Gio.Subprocess.new(['nice', 'gjs', '-m', `${at}/body/main.js`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE), lines = new Gio.DataInputStream({base_stream: p.get_stdout_pipe()});
    const next = async () => { const [l] = await lines.read_line_async(GLib.PRIORITY_DEFAULT, null); if (l === null) throw new Error('tubuhnya mati'); return JSON.parse(l); };
    const home = (await next()).dir, cfg = {speed: 1, color: 'putih', outings: 'sedang', kinds: null, typing: 'usil', startle: true, social: true, lang: 'id', voice: 'kita'}; let first = true, last = null, slow = 0, frames = 0;
    // dt dikirim apa adanya, tetapi letak suara dihitung dari jam sungguhan; jadi langkahnya mengikuti jam.
    let clock = GLib.get_monotonic_time();
    const step = async (...a) => {
        const now = GLib.get_monotonic_time(), wait = 40 - (now - clock) / 1000; if (wait > 1) await new Promise(done => GLib.timeout_add(GLib.PRIORITY_DEFAULT, wait, () => { done(); return GLib.SOURCE_REMOVE; }));
        const t = GLib.get_monotonic_time(), dt = Math.min(.2, (t - clock) / 1e6); clock = t;
        p.get_stdin_pipe().write_all(new TextEncoder().encode(`${JSON.stringify({dt: Math.max(.02, dt), p: [20, 700], ...first ? {c: cfg, b: {x: 0, y: 32, width: 1366, height: 736}, r: [], v: null} : {}, ...a.length ? {a} : {}})}\n`), null);
        first = false; last = await next(); slow += (GLib.get_monotonic_time() - t) / 1000; frames++; return last;
    };
    // until: berhenti begitu syaratnya terpenuhi. Hasil: terpenuhi atau tidak.
    const wait = async (secs, until = () => false) => { for (const end = GLib.get_monotonic_time() + secs * 1e6; GLib.get_monotonic_time() < end;) if (until(await step())) return true; return false; };
    const tall = o => o.img[4], teeth = o => { const [slot, , , w, h] = o.img, px = GLib.file_get_contents(`${home}/body${slot}`)[1]; let c = 0; for (let i = 0, end = w * h * 4; i < end; i += 4) if (px[i + 3] > 250 && px[i] > 150 && px[i] - px[i + 2] > 18) c++; return c; }; // gigi: gading, bukan putih badannya
    ok(tint(new Uint8ClampedArray([0, 0, 0, 255]), 'putih')[0] > 0, 'warna'); await wait(1); const plain = teeth(last);

    const R = 22050, pcm = Int16Array.from({length: R * 2.4}, (_, i) => 9000 * Math.sin(i / R * 4400) * (Math.sin(i / R * 16) > 0)), track = pack(listen(pcm, R)); ok(fine(track), 'jejaknya ditolak');
    await step(['speak', 71, track]); ok(await wait(12, o => o.hits?.includes(71)), 'kepalanya tidak pernah siap'); ok(!last.calm, 'dianggap diam saat berbicara');
    const up = tall(last), bite = teeth(last); ok(up > 170, `kepalanya tidak terlihat: ${up} px`); ok(bite > plain + 60, `giginya ikut diwarnai: ${bite}`);
    await step(['heard', .05]); await wait(1); await step(['speak', 72, track]); ok(last.hits?.includes(72) || await wait(1, o => o.hits?.includes(72)), 'kalimat kedua tidak langsung menyambung');
    await step(['quiet']); await wait(.3); await step(['hear', true, .7]); await wait(5.5); ok(tall(last) > 150, 'kepalanya masuk selagi mendengarkan');
    await step(['hear', false]); await wait(5.5); ok(teeth(last) < plain + 60, 'kepalanya tidak masuk lagi');
    await step(['hear', true, .5]); ok(await wait(4, o => o.prop !== 0), 'telinganya tidak terbentuk'); await step(['hear', false]); ok(await wait(3, o => o.prop === 0), 'telinganya tertinggal');
    await step(['watch', true]); await step(['stage', 'baca']); ok(await wait(12, o => o.prop !== 0), 'tahapnya tidak diperagakan'); await wait(2);
    await step(['watch', false, 'sebagian']); ok(await wait(3, o => o.prop !== 0) && await wait(7, o => o.prop === 0), 'tanda belum tuntas');
    await step(['forget']); ok(last.news === 'lupa' || await wait(1, o => o.news === 'lupa'), 'lupa tidak terasa');
    await step(['sleep', true]); ok(last.sleeping, 'tidur'); await step(['speak', 73, track]); ok(await wait(12, o => o.hits?.includes(73)) && !last.sleeping, 'tidak bangun untuk berbicara');
    await step(['quiet', true]); await wait(1.5); p.get_stdin_pipe().close(null); await p.wait_async(null); ok(p.get_successful() && !there(home), 'tubuhnya tidak menutup dengan bersih');
    print(`tubuh terpasang: ${(slow / frames).toFixed(0)} ms per gambar`);
}
const loop = new GLib.MainLoop(null, false); let bad = null;
main().catch(e => { bad = e; }).finally(() => { wipe(Gio.File.new_for_path(dir)); loop.quit(); });
await loop.runAsync();
if (bad) { printerr(`${bad}\n${bad.stack}`); imports.system.exit(1); }
print(`Pemasangan: ${n} lulus`);
