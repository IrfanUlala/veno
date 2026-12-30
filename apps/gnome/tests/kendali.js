// Tes kendali dari luar: MCP lewat soket, sesi, izin, pengaturan, dan bahwa perintah Veno sendiri tidak bisa menjangkaunya.
// dbus-run-session -- mutter --headless --wayland --no-x11 --virtual-monitor 1280x800 -- gjs -m apps/gnome/tests/kendali.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Adw from 'gi://Adw?version=1';
import {exit, programArgs} from 'system';
import Gtk from 'gi://Gtk?version=4.0';
import {picture} from '../agent/attach.js';
import {VenoWindow, loadStyle} from '../window.js';
import {loadSettings} from '../settings.js';
import {Kendali} from '../kendali.js';
import {demoKeys, demoPrograms, demoStore} from '../demo.js';
import {Activity} from '../agent/activity.js';
import {Chats} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {caged, shell, sleep} from '../agent/run.js';

let n = 0, code = 1;
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const app = new Adw.Application({application_id: 'io.github.irfanulala.Veno.Kendali', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.connect('activate', () => { loadStyle(); run().then(() => { print(`${n} pemeriksaan kendali lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => app.quit()); });

async function run() {
    const dir = GLib.dir_make_tmp('veno-kendali-XXXXXX'), proj = `${GLib.get_user_cache_dir()}/veno-kendali-uji`; GLib.mkdir_with_parents(proj, 0o755);
    const settings = loadSettings(Gio.memory_settings_backend_new()); settings.set_string('brain', 'claude'); settings.set_boolean('allow-work', true);
    const w = new VenoWindow(app, {settings, store: demoStore(), keyring: demoKeys(), chats: new Chats(), desktop: new FakeDesktop(), activity: new Activity(), programs: demoPrograms(), demo: false});
    w.win.present(); await w.ready;
    const k = new Kendali(w, `${dir}/soket-uji`); ok(!k.service, 'mati secara bawaan'); settings.set_boolean('remote-control', true); ok(!w.kendali, 'jendela tes tidak memegang soket Veno yang asli');
    ok(k.service && Gio.File.new_for_path(k.path).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') % 0o1000 === 0o700, 'folder soketnya hanya untuk pemiliknya');
    const conn = await new Promise((yes, no) => new Gio.SocketClient().connect_async(new Gio.UnixSocketAddress({path: `${k.path}/soket`}), null, (c, r) => { try { yes(c.connect_finish(r)); } catch (e) { no(e); } }));
    const input = new Gio.DataInputStream({base_stream: conn.get_input_stream()}); let id = 0;
    const ask = async (method, params = {}) => { conn.get_output_stream().write_all(new TextEncoder().encode(`${JSON.stringify({jsonrpc: '2.0', id: ++id, method, params})}\n`), null); return JSON.parse((await input.read_line_async(GLib.PRIORITY_DEFAULT, null))[0]).result; };
    const use = async (name, args = {}) => { const r = await ask('tools/call', {name, arguments: args}); return {bad: r.isError, text: r.content[0].text, image: r.content[1], get head() { return JSON.parse(r.content[0].text.split('\n\n')[0]); }}; };
    ok((await ask('initialize', {protocolVersion: '2025-06-18'})).serverInfo.name === 'veno' && (await ask('tools/list')).tools.length === 10, 'daftar alat');
    ok((await use('ngawur')).bad && (await use('constructor')).bad && (await use('kirim', {pesan: ' '})).bad && (await use('kirim', {pesan: 'x', folder: '/tidak/ada'})).bad && (await use('tunggu', {sesi: '../../etc'})).bad, 'yang keliru ditolak');
    // Tugas dengan izin
    let said = null, steps = 0;
    w.agent.send = async (c, text, ui, cancel) => { c.messages.push({role: 'user', text}); steps++; if (text === 'lama') { while (!cancel.is_cancelled()) await sleep(50); cancel.set_error_if_cancelled(); } if (text === 'rusak') throw new Error('penyedia mati'); if (text !== 'biasa') said = await ui.approve({title: 'Hapus?', detail: 'rm x'}); c.messages.push({role: 'assistant', text: `Beres: ${said}`}); Object.assign(c, {state: 'selesai', last: {rounds: 2, use: {masuk: 5}}}); return 'Beres'; };
    let r = await use('kirim', {pesan: 'hapus x', folder: proj, detik: 5}); const sesi = r.head.sesi; ok(r.head.keadaan === 'menunggu izin' && r.head.izin.rincian === 'rm x', `izin terlihat: ${r.text}`);
    ok((await use('keadaan')).head.berjalan[0].izin.judul === 'Hapus?' && (await use('kirim', {pesan: 'lagi', sesi})).bad && (await use('jawab_izin', {sesi, jawaban: 'always'})).bad, 'izinnya dijawab dulu, dengan pilihan yang ada');
    r = await use('jawab_izin', {sesi, jawaban: 'yes', detik: 5}); ok(said === 'yes' && r.head.keadaan === 'selesai' && r.head.token.masuk === 5 && r.text.includes('Beres: yes'), `diizinkan: ${r.text}`);
    r = await use('kirim', {pesan: 'hapus y', sesi, detik: 5}); r = await use('jawab_izin', {sesi, jawaban: 'no', detik: 5}); ok(said === 'no' && r.head.sesi === sesi, 'ditolak, di sesi yang sama');
    r = await use('kirim', {pesan: 'lama', sesi, detik: 1}); ok(r.head.keadaan === 'berjalan', 'kembali walau belum selesai'); r = await use('hentikan', {sesi}); ok(r.head.keadaan === 'terhenti', `dihentikan: ${r.text}`);
    r = await use('kirim', {pesan: 'rusak', sesi, detik: 5}); ok(r.head.galat === 'penyedia mati', 'galatnya terlihat');
    r = await use('kirim', {pesan: 'biasa', detik: 5}); ok(r.head.sesi !== sesi && w.talk === w.chat, 'tanpa folder: obrolan umum'); ok((await use('baca_sesi', {sesi})).text.includes('hapus x') && (await use('daftar_sesi')).text.includes(sesi), 'riwayat terbaca');
    ok((await use('pengaturan', {nama: 'task-tokens', nilai: '50'})).text === 'task-tokens = 50' && settings.get_int('task-tokens') === 50 && (await use('pengaturan', {nama: 'task-tokens', nilai: '-5'})).bad && (await use('pengaturan', {nama: 'task-tokens', nilai: "'a'"})).bad && (await use('pengaturan')).text.includes('brain ='), 'pengaturan');
    r = await use('potret', {halaman: 'link'}); ok(r.image?.mimeType === 'image/png' && r.image.data.length > 5000, 'potret jendela'); ok((await use('tutup')).bad, 'menutup perlu yakin');
    // Perintah yang dijalankan Veno sendiri tidak boleh bisa menyetujui izinnya sendiri
    if (caged()) for (const net of [false, true]) { const real = `${GLib.get_user_runtime_dir()}/veno-kendali`, held = GLib.file_test(real, GLib.FileTest.EXISTS); if (!held) GLib.mkdir_with_parents(real, 0o700); const out = await shell(`ls -d ${real} ${GLib.get_user_runtime_dir()}/bus 2>&1; true`, proj, {inside: true, net}); if (!held) GLib.rmdir(real); ok(!out.text.split('\n').includes(real), `tidak terjangkau dari kurungan (net ${net}): ${out.text}`); }
    // Gambar hasil potret tampil di percakapan
    const shot = picture(GLib.file_get_contents(`${GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0])}/../../desktop/src-tauri/icons/128x128@2x.png`)[1]); let shows = false;
    w.agent.send = async (c, text, ui) => { shows = ui.shows; c.messages.push({role: 'user', text}); ui.note('Mengambil tangkapan layar', {ok: true, text: '', name: 'tampilkan_gambar', show: shot}); ui.note('Mengklik unsur 3', {ok: true, text: '', name: 'klik', image: shot}); ui.note('Melihat isi Rusak', {ok: true, text: '', name: 'perbesar', image: {type: 'image/jpeg', data: 'QUJD'}}); c.state = 'selesai'; return ''; };
    r = await use('kirim', {pesan: 'tunjukkan', detik: 5}); const kids = []; for (let q = w.chat.shown.list.get_first_child(); q; q = q.get_next_sibling()) kids.push(q);
    const big = kids.filter(q => q.has_css_class('potret')), folded = kids.filter(q => q instanceof Gtk.Expander); ok(shows && big.length === 1 && folded.length === 1 && !folded[0].expanded, `satu gambar terbuka, satu dilipat, yang rusak dilewati: ${big.length} ${folded.length}`);
    r = await use('potret'); if (programArgs[0]) GLib.file_set_contents(`${programArgs[0]}/gambar.png`, GLib.base64_decode(r.image.data));
    big[0].emit('clicked'); await sleep(600); ok(w.win.visible_dialog?.title === 'Mengambil tangkapan layar', 'diklik: tampil besar'); w.win.visible_dialog.close();
    settings.set_boolean('remote-control', false); ok(!k.service && !GLib.file_test(`${k.path}/soket`, GLib.FileTest.EXISTS), 'dimatikan: soketnya hilang'); ok((await use('keadaan')).bad, 'sambungan lama ikut tidak berlaku');
    GLib.rmdir(k.path); GLib.rmdir(dir); GLib.rmdir(proj);
}
app.run([]);
exit(code);
