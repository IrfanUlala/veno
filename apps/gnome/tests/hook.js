// Tes hook pengguna: penyimpanannya, sesudah berkas diubah, dan sebelum tugas ditutup. Penyedianya tiruan.
// gjs -m apps/gnome/tests/hook.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Soup from 'gi://Soup?version=3.0';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {FakeKeyring} from '../keys.js';
import {PROVIDERS, parseCustoms} from '../providers.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {Agent} from '../agent/agent.js';
import {newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {Hooks, fits} from '../agent/hooks.js';
import {caged} from '../agent/run.js';
import {Skills} from '../agent/skills.js';
import * as snap from '../agent/snap.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const throws = (f, part, m) => { let e = null; try { f(); } catch (x) { e = x; } ok(e?.message.includes(part), `${m}: ${e?.message}`); };
const dir = GLib.dir_make_tmp('veno-hook-XXXXXX'), work = `${dir}/kerja`;
GLib.mkdir_with_parents(work, 0o755);
const put = (name, text) => GLib.file_set_contents(`${work}/${name}`, text), read = name => new TextDecoder().decode(GLib.file_get_contents(`${work}/${name}`)[1]), there = p => GLib.file_test(p, GLib.FileTest.EXISTS);

const asked = [], replies = [], server = new Soup.Server();
server.add_handler('/', (_s, m) => {
    asked.push(JSON.parse(new TextDecoder().decode(m.get_request_body().flatten().get_data())));
    const r = replies.shift() ?? {status: 400, json: {error: {message: 'antrean kosong'}}};
    m.set_status(r.status ?? 200, null);
    m.set_response(r.json ? 'application/json' : 'text/event-stream', Soup.MemoryUse.COPY, new TextEncoder().encode(r.json ? JSON.stringify(r.json) : r.events.map(e => `data: ${typeof e === 'string' ? e : JSON.stringify(e)}\n\n`).join('')));
});
server.listen_local(0, Soup.ServerListenOptions.IPV4_ONLY);
const says = t => ({events: [{choices: [{delta: {content: t}, finish_reason: 'stop'}]}, '[DONE]']});
let id = 0;
const calls = (name, args) => ({events: [{choices: [{delta: {tool_calls: [{index: 0, id: `c${++id}`, type: 'function', function: {name, arguments: JSON.stringify(args)}}]}, finish_reason: 'tool_calls'}]}, '[DONE]']});
const write = (letak, isi) => calls('tulis_berkas', {letak, isi}), last = () => asked.at(-1).messages.at(-1).content;

function setup(trail = null) {
    const settings = loadSettings(Gio.memory_settings_backend_new()), activity = new Activity(), hooks = new Hooks();
    settings.set_string('customs', JSON.stringify([{id: 'kustom-uji', name: 'Uji', url: `http://127.0.0.1:${server.get_uris()[0].get_port()}/v1`, api: 'openai'}]));
    settings.set_value('models', new GLib.Variant('a{ss}', {'kustom-uji': 'm1'}));
    settings.set_string('brain', 'kustom-uji'); settings.set_boolean('allow-work', true); settings.set_int('daily-limit', 0);
    const app = {settings, store: new Store(), desktop: new FakeDesktop(), activity, hooks, trail, skills: new Skills(settings, `${dir}/rumah`), keyring: new FakeKeyring(['kustom-uji']), programs: {}, get models() { return settings.get_value('models').deepUnpack(); },
        provider: i => [...PROVIDERS, ...parseCustoms(settings.get_string('customs'))].find(p => p.id === i), urlOf: p => p.base};
    const notes = [], undos = [], ui = {round() {}, text() {}, note: (t, r) => { notes.push([t, r.ok]); if (r.undo) undos.push(r.undo); }, approve: async () => 'yes'}, agent = new Agent(app), chat = newChat('work', work);
    asked.length = replies.length = 0;
    return {app, agent, hooks, activity, notes, undos, ui, chat, settings, go: async (...r) => { replies.push(...r); const text = await agent.send(chat, 'kerjakan', ui); return [chat.state, text, replies.length]; }, ran: () => notes.filter(x => x[0].startsWith('Hook: ')).map(x => x[1])};
}

async function main() {
    // Penyimpanan
    const path = `${dir}/data/hook.json`; let h = new Hooks(path);
    for (const [args, part] of [[[work, 'tutup', ' '], 'belum diisi'], [[work, 'nanti', 'ls'], 'kapan'], [['', 'tutup', 'ls'], 'proyek'], [[work, 'tutup', 'sudo ls'], 'administrator'], [[work, 'ubah', 'ls', '*.{js,ts}'], 'hanya mengenal']]) throws(() => h.add(...args), part, `ditolak: ${args}`);
    const one = h.add(work, 'tutup', ' npm run lint ', '*.js'), two = h.add(work, 'ubah', 'rapikan', '*.js *.ts'); h.add('/lain', 'tutup', 'npm run lint');
    throws(() => h.add(work, 'tutup', 'npm run lint'), 'sudah ada', 'ganda'); eq([one.perintah, one.pola, two.pola], ['npm run lint', '', '*.js, *.ts'], 'dirapikan');
    h.toggle(two.id, false); h = new Hooks(path); eq(h.of(work).map(x => [x.perintah, x.aktif]), [['npm run lint', true], ['rapikan', false]], 'tersimpan per proyek');
    const back = h.remove(one.id); eq(h.of(work).length, 1, 'dibuang'); back(); eq(new Hooks(path).of(work)[0].id, one.id, 'dikembalikan di tempatnya');
    eq((Gio.File.new_for_path(path).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777).toString(8), '600', 'hanya untuk pemiliknya');
    GLib.file_set_contents(path, '[{"id":"x"},{"id":"a","proyek":"/p","perintah":"ls","kapan":"toString"},null]'); eq(new Hooks(path).items, [], 'isi rusak diabaikan');
    eq([fits('', 'a/b.js'), fits('*.js', 'a/b.js'), fits('*.js, *.ts', 'b.ts'), fits('*.js', 'b.json'), fits('src/*.js', 'src/a.js'), fits('src/*.js', 'lib/a.js')], [true, true, true, false, true, false], 'pola berkas');

    // Sebelum tugas ditutup: gagal, diperbaiki, lalu lolos
    let t = setup(); t.hooks.add(work, 'tutup', 'grep -q baik a.txt || { echo belum-baik; exit 3; }'); t.hooks.add('/lain', 'tutup', 'touch lain');
    eq(await t.go(write('a.txt', 'buruk'), says('Beres.'), write('a.txt', 'baik'), says('Sudah baik.')), ['selesai', 'Sudah baik.', 0], 'ditagih sampai lolos');
    const nag = t.chat.messages.find(m => m.auto); ok(nag.text.includes('belum-baik') && nag.text.includes('kode="3"') && nag.text.includes('grep -q baik'), `alasannya disampaikan: ${nag.text}`);
    eq(t.ran(), [false, true], 'pengguna melihat keduanya'); ok(!there(`${work}/lain`), 'hook proyek lain tidak ikut');
    eq(t.activity.kept.filter(e => e.alat === 'hook').map(e => [e.sasaran, e.hasil, e.kode]), [['tutup', 'gagal', 3], ['tutup', 'berhasil', 0]], 'tercatat'); ok(!JSON.stringify(t.activity.kept).includes('belum-baik') && !JSON.stringify(t.activity.kept).includes('grep'), 'tanpa isi perintahnya');
    // Hanya bila ada yang berubah
    t.notes.length = 0; eq((await t.go(says('Halo.')))[0], 'selesai', 'menjawab saja'); eq(t.ran(), [], 'tidak dijalankan tanpa perubahan');
    t.hooks.toggle(t.hooks.items[0].id, false); await t.go(write('a.txt', 'buruk'), says('Ya.')); eq(t.ran(), [], 'yang dimatikan tidak jalan');

    // Modelnya tidak berbuat apa-apa: tidak dijalankan lagi, dan tidak diaku selesai
    t = setup(); t.hooks.add(work, 'tutup', 'exit 1');
    eq(await t.go(write('a.txt', '1'), says('Beres.'), says('Itu bukan dari perubahanku.')), ['sebagian', 'Itu bukan dari perubahanku.', 0], 'belum tuntas'); eq(t.ran(), [false], 'sekali saja'); ok(t.notes.at(-1)[0].includes('belum lolos'), 'pengguna diberi tahu');
    // Terus mencoba tetapi terus gagal: ada batasnya
    t = setup(); t.hooks.add(work, 'tutup', 'exit 1');
    eq((await t.go(write('a.txt', '1'), says('a'), write('a.txt', '2'), says('b'), write('a.txt', '3'), says('c'))).slice(0, 2), ['sebagian', 'c'], 'berhenti menagih'); eq(t.ran(), [false, false, false], 'dua kali ditagih');
    // Dihentikan pengguna selama hooknya berjalan
    t = setup(); t.hooks.add(work, 'tutup', 'sleep 30'); const stop = new Gio.Cancellable(), t0 = GLib.get_monotonic_time(); t.ui.live = () => { GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { stop.cancel(); return GLib.SOURCE_REMOVE; }); return () => {}; };
    replies.push(write('a.txt', '1'), says('Beres.')); let err = null; try { await t.agent.send(t.chat, 'x', t.ui, stop); } catch (e) { err = e; } ok(err && t.chat.state === 'terhenti' && GLib.get_monotonic_time() - t0 < 1e7, 'bisa dihentikan');
    // Hanya hooknya yang dihentikan: tidak ditagih
    t = setup(); t.hooks.add(work, 'tutup', 'sleep 30'); t.ui.live = (_s, src) => { GLib.timeout_add(GLib.PRIORITY_DEFAULT, 200, () => { src.stop(); return GLib.SOURCE_REMOVE; }); return () => {}; };
    eq(await t.go(write('a.txt', '1'), says('Beres.')), ['sebagian', 'Beres.', 0], 'hooknya dilewati pengguna');
    // Pesan pengguna yang masuk selama hooknya berjalan tetap dijawab
    t = setup(); t.hooks.add(work, 'tutup', 'sleep 1'); let once = true; t.ui.live = () => { if (once) t.agent.steer(t.chat, 'satu lagi'); once = false; return () => {}; };
    eq(await t.go(write('a.txt', '1'), says('Beres.'), says('Yang itu juga.')), ['selesai', 'Yang itu juga.', 0], 'arahan selama hook');

    // Sesudah berkas diubah
    t = setup(); t.hooks.add(work, 'ubah', 'echo rapi >> "$VENO_BERKAS"', '*.txt'); t.hooks.add(work, 'ubah', 'echo salah-gaya; exit 2', '*.css');
    await t.go(write('b$(touch x) c.txt', 'isi\n'), says('Ya.')); eq(read('b$(touch x) c.txt'), 'isi\nrapi\n', 'nama berkas yang aneh tidak dijalankan'); ok(!there(`${work}/x`) && last().includes('mengubah isi berkas ini') && !last().includes('PERINGATAN'), 'modelnya diberi tahu isinya berubah');
    t.undos[0](); ok(!there(`${work}/b$(touch x) c.txt`), 'tetap bisa diurungkan');
    await t.go(write('c.css', 'a {}\n'), says('Ya.')); ok(last().includes('tersimpan') && last().includes('salah-gaya') && last().includes('kode 2'), `kegagalannya sampai: ${last()}`); eq(t.ran(), [false], 'dan terlihat pengguna');
    t.hooks.add(work, 'ubah', 'cat "$VENO_BERKAS"; exit 1'); await t.go(write('.env', 'KUNCI=rahasia'), says('Ya.')); ok(!last().includes('rahasia'), 'berkas rahasia dilewati');

    // Pengurungnya sama dengan perintah Veno
    if (caged()) {
        t = setup(); t.hooks.add(work, 'tutup', `touch "${dir}/bocor"; ls /sys/class/net; (exec 3<>/dev/tcp/127.0.0.1/${server.get_uris()[0].get_port()}) && echo tembus; exit 1`);
        await t.go(write('a.txt', '1'), says('Ya.'), says('Ya.')); const seen = t.chat.messages.find(m => m.auto).text; ok(!there(`${dir}/bocor`) && !seen.split('gagal:')[1].includes('\ntembus'), `terkurung tanpa internet: ${seen}`);
    }
    // Perubahan lewat perintah terminal, dan perintah yang tidak mengubah apa-apa
    if (caged() && snap.able()) {
        t = setup(`${dir}/jejak`); t.hooks.add(work, 'tutup', 'true');
        await t.go(calls('jalankan', {perintah: 'python3 -c "open(\'d.txt\', \'w\').write(\'x\')"', alasan: ''}), says('Ya.')); eq(t.ran(), [true], 'perubahan lewat terminal dikenali');
        t.notes.length = 0; await t.go(calls('jalankan', {perintah: 'python3 -c "print(1)"', alasan: ''}), says('Ya.')); eq(t.ran(), [], 'menjalankan tes saja tidak memicunya');
    }
}

function sweep(path) {
    const f = Gio.File.new_for_path(path);
    if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) {
        const e = f.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
        for (let i; (i = e.next_file(null));) sweep(`${path}/${i.get_name()}`);
    }
    f.delete(null);
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan hook lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
