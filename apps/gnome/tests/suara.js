// Tes suara fish.audio dengan server tiruan: permintaannya, pemutaran, berhenti, dan cadangan lokal. Tanpa suara dan tanpa jaringan luar.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {exit} from 'system';
import {hush, player, speak, voiceId} from '../agent/voice.js';
import * as pocket from '../agent/pocket.js';
import {sleep} from '../agent/run.js';

let n = 0, code = 1;
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const loop = new GLib.MainLoop(null, false);
async function main() {
    const id = '933563129e564b19a115bedd57b7406a';
    ok(voiceId(`https://fish.audio/m/${id}/`) === id && voiceId(`https://fish.audio/id/m/${id}?x=1`) === id && voiceId(`https://fish.audio/text-to-speech/?modelId=${id.toUpperCase()}`) === id && voiceId(id) === id, 'alamat suara dikenal');
    ok(!voiceId('https://fish.audio/') && !voiceId('halo') && !voiceId(`${id}ab`), 'yang bukan suara ditolak');
    ok(player(p => p === 'ffplay')[0] === 'ffplay' && player(() => true)[0] === 'gst-launch-1.0' && player(() => false) === null, 'pemutar');
    ok([0, 11, 15, 21, 100, 110, 999, 1000, 1999, 25000, 1000000].map(pocket.terbilang).join('|') === 'nol|sebelas|lima belas|dua puluh satu|seratus|seratus sepuluh|sembilan ratus sembilan puluh sembilan|seribu|seribu sembilan ratus sembilan puluh sembilan|dua puluh lima ribu|satu juta', 'terbilang');
    const cut = pocket.sentences('Selesai: 1.500 berkas, 20%. Buka app.js sekarang! ...', 'id'); ok(cut.join('|') === 'Selesai:|seribu lima ratus berkas, dua puluh persen.|Buka app.js sekarang!', `kalimat: ${cut.join('|')}`);
    ok(pocket.sentences('kata '.repeat(100), 'en').every(l => l.length <= 140), 'kalimat panjang dipotong'); ok(!pocket.ready('jv') && !pocket.ready('id', '/tidak/ada'), 'belum siap');
    const dir = GLib.dir_make_tmp('veno-suara-XXXXXX'), out = `${dir}/hasil`, bin = `${dir}/bin`, spoke = `${dir}/lokal`; GLib.mkdir(bin, 0o700);
    const read = p => GLib.file_test(p, GLib.FileTest.EXISTS) ? new TextDecoder().decode(GLib.file_get_contents(p)[1]) : '';
    GLib.file_set_contents(`${bin}/spd-say`, `#!/bin/sh\necho "$@" >> ${spoke}\n`); GLib.chmod(`${bin}/spd-say`, 0o700); GLib.setenv('PATH', `${bin}:${GLib.getenv('PATH')}`, true); // suara lokal tiruan
    let got = null, status = 200; const big = 'M'.repeat(300000), server = new Soup.Server();
    server.add_handler('/v1/tts', (_s, msg) => { const h = msg.get_request_headers(); got = {auth: h.get_one('Authorization'), model: h.get_one('model'), body: JSON.parse(new TextDecoder().decode(msg.get_request_body().flatten().toArray()))}; msg.set_status(status, null); msg.set_response(status === 200 ? 'audio/mpeg' : 'application/json', Soup.MemoryUse.COPY, new TextEncoder().encode(status === 200 ? big : '{"message":"Invalid key rahasia"}')); });
    server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY); const host = `http://127.0.0.1:${server.get_uris()[0].get_port()}`, cloud = {key: 'k1', voice: id, host, pocket: {dir: '/tidak/ada'}, argv: ['sh', '-c', `cat > ${out}`]};
    ok(await speak('Halo  https://x.com/a dunia', 'id', cloud) === null && got.auth === 'Bearer k1' && got.model === 's3-pro-free' && got.body.text === 'Halo dunia' && got.body.reference_id === id && got.body.format === 'mp3', `permintaannya: ${JSON.stringify(got)}`);
    ok(read(out).length === big.length && !read(spoke), 'suaranya utuh sampai ke pemutar, tanpa suara lokal');
    await speak('x', 'id', {...cloud, paid: true}); ok(got.model === 's3-pro', 'model berbayar hanya bila dipilih'); got = null; await speak('  ', 'id', cloud); ok(!got, 'teks kosong tidak dikirim');
    status = 401; const bad = await speak('Halo', 'id', cloud); await sleep(200); ok(bad?.status === 401 && !bad.message.includes('k1') && read(spoke).includes('Halo'), `kunci ditolak: suara lokal, ${bad?.message}`);
    status = 200; GLib.unlink(spoke); got = null; await speak('Lokal', 'id', {pocket: {dir: '/tidak/ada'}}); await sleep(200); ok(!got && read(spoke).includes('Lokal'), 'tanpa suara terpasang tidak ada yang dikirim'); GLib.unlink(spoke);
    const t0 = GLib.get_monotonic_time(), long = speak('Panjang', 'id', {...cloud, argv: ['sh', '-c', 'cat > /dev/null; exec sleep 20']}); await sleep(400); hush(); ok(await long === null && GLib.get_monotonic_time() - t0 < 3e6 && !read(spoke), 'dihentikan di tengah: diam, bukan pindah ke suara lokal');
    // Pocket TTS sungguhan, bila terpasang di komputer ini
    for (const lang of ['id', 'en']) if (pocket.ready(lang)) {
        const wav = {id: 'Halo. Semua tesnya lolos.', en: 'Hello. All the tests have passed.'}, more = {argv: cloud.argv, idle: 1}, t = GLib.get_monotonic_time();
        await pocket.read(wav[lang], lang, new Gio.Cancellable(), more); const size = Number(Gio.File.new_for_path(out).query_info('standard::size', 0, null).get_size()) / 88200; print(`${lang}: ${size.toFixed(1)} detik suara dalam ${((GLib.get_monotonic_time() - t) / 1e6).toFixed(1)} detik`); ok(size > 1.5 && size < 9, `panjang suara ${lang}: ${size}`);
        if (lang === 'id') { const c = new Gio.Cancellable(), p = pocket.read('Satu dua tiga. Empat lima enam.', lang, c, more).then(() => null, e => e); await sleep(700); c.cancel(); ok(await p, 'bisa dihentikan'); }
    }
    await sleep(2500); ok(!new TextDecoder().decode(GLib.spawn_command_line_sync(`pgrep -P ${new Gio.Credentials().get_unix_pid()} -f pocket-tts`)[1]).trim(), 'servernya mati sendiri');
    server.disconnect(); for (const p of [out, spoke, `${bin}/spd-say`]) if (GLib.file_test(p, GLib.FileTest.EXISTS)) GLib.unlink(p); GLib.rmdir(bin); GLib.rmdir(dir);
}
main().then(() => { print(`${n} pemeriksaan suara lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
await loop.runAsync(); exit(code);
