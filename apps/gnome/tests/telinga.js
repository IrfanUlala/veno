// Tes panggilan "hi Veno": program tiruan, lalu pendengar sungguhan bila terpasang. Mikrofon tidak pernah dibuka: parec diganti tiruan.
// Rekaman untuk pendengar sungguhan: gjs -m tests/telinga.js rekaman.pcm (16 kHz, mono, s16le, diawali "hi Veno").
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit, programArgs} from 'system';
import {Ears, canHear, noisy} from '../agent/telinga.js';
import {answer, either, meant, order, tongue} from '../agent/ucapan.js';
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
    // Perbincangan: mikrofon dibuka tanpa sapaan, dan ditutup lagi
    const more = new Ears(on, {argv: ['sh', '-c', `cat > ${sent}`], talks: () => false}); more.start(); more.open(12); more.close(); await sleep(200); more.stop(); await sleep(200); ok(new TextDecoder().decode(GLib.file_get_contents(sent)[1]) === 'lanjut 12\ntutup\n', 'dibuka tanpa sapaan'); more.open(5);
    ok(!await noisy(async () => '[]') && !await noisy(async () => '[{"corked":true,"mute":false}]') && await noisy(async () => '[{"corked":false,"mute":false,"properties":{"application.name":"Firefox"}}]') && await noisy(async () => 'rusak') && await noisy(async () => { throw new Error('x'); }), 'suara lain dari komputer ini');
    // Suara bacaannya mengikuti bahasa jawabannya
    for (const [text, usual, want] of [['Videonya sudah jadi dan bisa dilihat di sini.', 'en', 'id'], ['The video is ready and you can play it here.', 'id', 'en'], ['Beres.', 'en', 'en'], ['', 'id', 'id'], ['Sudah saya ubah di `the and of to is are` untuk adegan ini.', 'en', 'id']]) if (tongue(text, usual) !== want) throw new Error(`bahasa: ${text}`);
    // Jawaban izin: "ya" harus seluruh ucapannya
    for (const t of ['Ya.', 'Iya, boleh.', 'Oke', 'Ya, saya izinkan.', 'Yes, go ahead.', 'Setuju', 'Ya Veno', 'Lanjutkan aja.']) ok(answer(t) === 'ya', `setuju: ${t}`);
    for (const t of ['Tidak.', 'Jangan dulu', 'Ya, jangan.', "Don't do it", 'No', 'Nggak usah', 'Batal']) ok(answer(t) === 'tidak', `menolak: ${t}`);
    for (const t of ['', 'Ya ampun', 'Ya, kemarin saya ke pasar', 'saya', 'do it', 'go', 'Boleh aku pinjam bukunya', 'Terima kasih.', 'You', 'Ya kan sudah kubilang dari tadi']) ok(answer(t) === null, `bukan jawaban: ${t} ${answer(t)}`);
    ok(either("Yeah, I'm gonna", 'Iya, boleh.') === 'ya' && either('Yes.', 'Tidak.') === 'tidak' && either('Now', 'No.') === 'tidak' && either('halo') === null, 'dua bahasa, penolakan menang');
    const list1 = [{name: 'veno', root: '/a'}, {name: 'tukang-ngayoutube', root: '/b'}, {name: 'veno-website', root: '/c'}], into = t => { const o = order(t); return o?.apa === 'proyek' ? `${o.nama.map(x => meant(x, list1)?.name).find(Boolean)}|${o.lanjut}` : o?.apa ?? null; };
    for (const [t, want] of [['Pindah ke proyek Veno.', 'veno|'], ['Buka proyek tukang nga YouTube', 'tukang-ngayoutube|'], ['Switch to the veno website project', 'veno-website|'], ['Pindah ke project Feno, lalu jalankan tesnya.', 'veno|jalankan tesnya.'], ['Buka proyek dapur', 'undefined|'], ['Berhenti!', 'henti'], ['Stop it', 'henti'], ['Hentikan tugasnya', 'henti'], ['Sudah sampai mana?', 'status'], ["How's it going?", 'status'], ['Cukup, terima kasih.', 'cukup'], ['Thank you.', 'cukup'], ['Mulai sesi baru', 'baru'], ['Kembali ke obrolan umum', 'umum'],
        ['Hentikan server yang jalan di port tiga ribu', null], ['Cukup ubah warnanya saja', null], ['Buka peramban', null], ['Jelaskan proyek ini', null], ['Buat proyek baru', null], ['Berhent', 'henti'], ['Suga sampai mana?', 'status'], ['Bindako pre-feno', 'veno|'], ['Switch to Progerot Vino.', 'veno|'], ['Pindah ke mode gelap', 'undefined|']]) ok(into(t) === want, `perintah: ${t} -> ${into(t)}`);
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
