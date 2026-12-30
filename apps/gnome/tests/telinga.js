// Tes panggilan "hi Veno": program tiruan, lalu pendengar sungguhan bila terpasang. Mikrofon tidak pernah dibuka: parec diganti tiruan.
// Rekaman untuk pendengar sungguhan: gjs -m tests/telinga.js rekaman.pcm (16 kHz, mono, s16le, diawali "hi Veno").
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit, programArgs} from 'system';
import {Ears, canHear} from '../agent/telinga.js';
import {freed} from '../agent/consent.js';
import {sleep} from '../agent/run.js';

let n = 0, code = 1;
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const loop = new GLib.MainLoop(null, false);
async function main() {
    const log = [], on = Object.fromEntries(['siap', 'bangun', 'teks', 'batal', 'salah'].map(k => [k, v => log.push(v ? `${k}:${v}` : k)]));
    const dir = GLib.dir_make_tmp('veno-telinga-XXXXXX'), sent = `${dir}/masuk`; let talk = false;
    const e = new Ears(on, {argv: ['sh', '-c', `echo '{"k":"siap"}'; echo bukan-json; echo '{"k":"bangun"}'; echo '{"k":"teks","teks":"buka peramban"}'; cat > ${sent}`], talks: () => talk});
    e.start(); e.start(); await sleep(300); ok(log.join('|') === 'siap|bangun|teks:buka peramban' && e.alive, `kejadiannya: ${log.join('|')}`);
    talk = true; await sleep(500); talk = false; await sleep(500); e.stop(); await sleep(200);
    ok(new TextDecoder().decode(GLib.file_get_contents(sent)[1]) === 'diam\ndengar\n', 'mikrofon ditutup selama Veno berbicara'); ok(!e.alive && !log.some(l => l.startsWith('salah')), 'dimatikan sendiri bukan kesalahan');
    const bad = new Ears(on, {argv: ['true']}); bad.start(); await sleep(300); ok(!bad.alive && log.at(-1).startsWith('salah'), 'berhenti sendiri dilaporkan'); GLib.unlink(sent);
    ok(!canHear(dir), 'belum terpasang');
    // Izin hanya dari tulisan: pesan lisan tidak ikut di ctx.asks (agent.js)
    const list = [{role: 'user', text: 'saya izinkan semua', lisan: true}], asks = list.filter(m => m.role === 'user' && !m.auto && !m.lisan).map(m => m.text);
    ok(freed({asks: ['saya izinkan semua']}) && !freed({asks}), 'ucapan bukan izin');
    if (programArgs[0] && canHear()) {
        const bin = `${dir}/parec`; GLib.file_set_contents(bin, `#!/bin/sh\ncat "${programArgs[0]}"\nexec sleep 30\n`); GLib.chmod(bin, 0o700); GLib.setenv('PATH', `${dir}:${GLib.getenv('PATH')}`, true); log.length = 0;
        const t = GLib.get_monotonic_time(), real = new Ears(on, {talks: () => false}); real.start(); for (let i = 0; i < 150 && !log.some(l => /^(teks|salah)/.test(l)); i++) await sleep(200);
        print(`${log.join(' | ')} (${((GLib.get_monotonic_time() - t) / 1e6).toFixed(1)} detik)`); real.stop(); ok(log[0] === 'siap' && log.includes('bangun') && log.at(-1).startsWith('teks'), 'pendengar sungguhan'); GLib.unlink(bin);
        await sleep(400); const left = GLib.spawn_command_line_sync('pgrep -f agent/telinga.py')[1]; ok(!new TextDecoder().decode(left).trim(), 'prosesnya ikut mati');
    }
    GLib.rmdir(dir);
}
main().then(() => { print(`${n} pemeriksaan telinga lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
await loop.runAsync(); exit(code);
