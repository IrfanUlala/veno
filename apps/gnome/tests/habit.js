// Tes kebiasaan: jadwal, skill buatan sendiri, tugas tanpa ditonton, otak cadangan, batas token, bengkel, dan suara.
// gjs -m apps/gnome/tests/habit.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {FakeKeyring} from '../keys.js';
import {Store} from '../store.js';
import {Background, autostart} from '../background.js';
import {Activity} from '../agent/activity.js';
import {Agent} from '../agent/agent.js';
import {askClaude} from '../agent/claude.js';
import {Chats, newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {HttpError} from '../agent/http.js';
import {known} from '../agent/health.js';
import * as repair from '../agent/repair.js';
import {shell} from '../agent/run.js';
import {Schedule, nextRun, when} from '../agent/schedule.js';
import {Skills} from '../agent/skills.js';
import {toolsFor, use} from '../agent/tools.js';
import {argvFor} from '../agent/voice.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const throws = async (f, r, m) => { let e = null; try { await f(); } catch (x) { e = x; } ok(e && r.test(e.message), `${m}: ${e?.message}`); };
const dir = GLib.dir_make_tmp('veno-habit-XXXXXX');
const put = (path, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755); GLib.file_set_contents(path, text); };
const read = p => new TextDecoder().decode(GLib.file_get_contents(p)[1]), there = p => GLib.file_test(p, GLib.FileTest.EXISTS);
const at = (y, m, d, h, i) => GLib.DateTime.new_local(y, m, d, h, i, 0).to_unix(), show = u => u && GLib.DateTime.new_from_unix_local(u).format('%Y-%m-%d %H:%M');

async function main() {
    // Waktu. 2027-01-01 adalah hari Jumat.
    const fri = at(2027, 1, 1, 10, 0);
    eq([['07:30', 'harian'], ['11:00', 'harian'], ['07:30', 'hari kerja'], ['07:30', 'mingguan', '2027-01-06'], ['11:00', 'sekali'], ['09:00', 'sekali', '2027-02-01'], ['09:00', 'sekali', '2026-12-01'], ['09:00', 'sekali', '2027-02-31']].map(([jam, ulang, tanggal]) => show(nextRun({jam, ulang, tanggal}, fri))),
        ['2027-01-02 07:30', '2027-01-01 11:00', '2027-01-04 07:30', '2027-01-06 07:30', '2027-01-01 11:00', '2027-02-01 09:00', null, null], 'waktu berikutnya');
    const plan = new Schedule(`${dir}/jadwal.json`), daily = plan.add({isi: 'Cek cuaca', jam: '7.30', ulang: 'harian'}, fri); plan.add({isi: 'Sekali saja', jam: '11:00'}, fri);
    for (const [bad, why] of [[{isi: '', jam: '07:00'}, /kosong/], [{isi: 'x', jam: '25:00'}, /07:30/], [{isi: 'x', jam: '07:00', ulang: 'tiap detik'}, /Pengulangan/], [{isi: 'x', jam: '07:00', tanggal: '2020-01-01'}, /lewat/]]) await throws(() => plan.add(bad, fri), why, 'jadwal ditolak');
    eq(plan.due(fri + 60).length, 0, 'belum waktunya'); eq(plan.due(fri + 3601).map(i => i.isi), ['Sekali saja'], 'tiba waktunya'); eq(plan.due(fri + 3602).length, 0, 'tidak dua kali');
    eq(new Schedule(`${dir}/jadwal.json`).items.map(i => i.isi), ['Cek cuaca'], 'yang sekali sudah habis, sisanya tersimpan');
    eq([plan.due(at(2027, 1, 5, 23, 0)).length, show(plan.items[0].next)], [0, '2027-01-06 07:30'], 'yang terlewat lama tidak dikejar'); ok(when(plan.items[0]) === 'Setiap hari pukul 07:30 (berikutnya Rabu 06/01/2027)', 'keterangan');
    plan.remove(daily.id);

    // Perkakas agent tiruan
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity(), chats = new Chats(), own = `${dir}/skills`, skills = new Skills(settings, `${dir}/rumah`, own), asked = [], told = [];
    const list = {a: {id: 'a', name: 'Utama', key: 'none', base: 'http://127.0.0.1:9', api: 'openai', model: 'm'}, b: {id: 'b', name: 'Cadangan', key: 'none', base: 'http://127.0.0.1:9', api: 'openai', model: 'm'}};
    const app = {settings, desktop, activity, chats, skills, schedule: plan, store: new Store(), keyring: new FakeKeyring(), programs: {}, models: {}, provider: id => list[id] ?? null, urlOf: p => p.base, lack: () => null, brainMissing: () => null, _notify: (...a) => told.push(a)};
    const ctx = {mode: 'chat', settings, store: app.store, skills, desktop, activity, app, session: {}, cancel: null, said: 'yes', approve: async r => { asked.push(r); return ctx.said; }}, call = (name, args) => use(name, args, ctx);

    // Skill buatan sendiri
    const good = {nama: 'Laporan Mingguan!', kapan: 'Saat pengguna meminta laporan mingguan', isi: '1. Baca catatan.\n2. Ringkas menjadi lima baris.\n3. Tulis ke laporan.md'};
    ctx.work = {guard: {worked: false}}; ok(!(await call('simpan_skill', good)).ok, 'hanya dari cara yang sudah berhasil'); ctx.work.guard.worked = true;
    ok(!(await call('simpan_skill', {...good, isi: `${good.isi}\npassword: rahasia123`})).ok, 'tanpa kata sandi'); ctx.said = 'no'; ok(!(await call('simpan_skill', good)).ok && !there(own), 'pengguna menolak'); ctx.said = 'yes';
    let r = await call('simpan_skill', good); ok(r.ok && skills.active.some(s => s.id === 'laporan-mingguan' && s.mine) && skills.open('laporan-mingguan').text.includes('lima baris') && asked.at(-1).detail.includes('lima baris'), 'tersimpan dan aktif');
    r.undo(); ok(!there(`${own}/laporan-mingguan`) && !skills.active.length, 'diurungkan');
    await call('simpan_skill', {...good, nama: '../../jahat'}); ok(there(`${own}/jahat/SKILL.md`), 'namanya tidak bisa keluar folder');

    // Jadwal lewat obrolan
    r = await call('jadwal', {aksi: 'buat', isi: 'Ringkas berita', jam: '06:00', ulang: 'harian'}); ok(r.ok && r.text.includes('selama Veno terbuka') && (await call('jadwal', {aksi: 'lihat'})).text.startsWith('1. Setiap hari'), 'dijadwalkan');
    r = await call('jadwal', {aksi: 'hapus', nomor: '1'}); ok(r.ok && !plan.items.length, 'dihapus'); r.undo(); eq(plan.items.length, 1, 'dikembalikan'); ok(!(await call('jadwal', {aksi: 'hapus', nomor: '9'})).ok, 'nomor keliru');
    const before = asked.length; for (const [args, why] of [[{aksi: 'buat', isi: 'Tanpa jam', ulang: 'harian'}, 'jam'], [{aksi: 'hapus'}, 'nomor'], [{aksi: 'ubah'}, 'aksi'], [{}, 'aksi']]) { r = await call('jadwal', args); ok(!r.ok && r.text.includes(why), `isian kurang: ${r.text}`); } eq([asked.length, plan.items.length], [before, 1], 'yang kurang lengkap tidak ditanyakan dan tidak mengubah apa pun');
    ctx.said = 'no'; ok(!(await call('jadwal', {aksi: 'buat', isi: 'Ditolak', jam: '06:00', ulang: 'harian'})).ok && plan.items.length === 1, 'jadwal yang ditolak pengguna tidak dibuat'); ctx.said = 'yes';
    const loud = toolsFor({...ctx, quiet: true}).map(t => t.name); ok(!['klik', 'ketik', 'buka_web', 'jadwal', 'simpan_skill'].some(t => loud.includes(t)) && loud.includes('cari_web') && loud.includes('cari_riwayat') === false, 'tanpa ditonton: tidak menyentuh layar dan tidak membuat jadwal baru');

    // Berjalan di latar
    settings.set_string('brain', 'a');
    const agent = app.agent = new Agent(app), back = new Background(app), seen = [];
    agent.waits = [1, 1]; const real = agent.send.bind(agent);
    agent.send = async (c, text, ui, _x, o) => { seen.push([text, o.quiet, await ui.approve({title: 'Hapus?'})]); c.messages.push({role: 'user', text}, {role: 'assistant', text: 'Beres.'}); return '**Beres.**'; };
    await back.tick(plan.items[0].next + 5);
    eq([seen, told[0][0], chats.list('chat')[0].title], [[['Ringkas berita', true, 'no']], 'Jadwal selesai, ada yang menunggu persetujuan', 'Terjadwal: Ringkas berita'], 'jadwal dijalankan, persetujuan ditunda'); ok(told[0][1].includes('Hapus?'), 'yang tertunda disebutkan');
    agent.send = async () => { throw new Error('kuota habis'); }; await back.tick(plan.items[0].next + 5); eq(told.at(-1)[0], 'Jadwal terhenti', 'kegagalan diberitahukan');
    const day = d => new Date(Date.now() - d * 864e5).toISOString(); for (let i = 1; i < 4; i++) activity.kept.push({waktu: day(i), tahap: 'selesai', alat: 'klik', hasil: 'gagal', sebab: 'lain'});
    told.length = 0; back.tick(); eq(told.length, 0, 'tidak melapor bila tidak diminta'); settings.set_boolean('self-watch', true); back.tick(); back.tick(); eq(told.map(t => t[2]), ['masalah'], 'sekali sehari');
    eq([[['klik|lain\t3']], [['klik|lain\t2']]].map(([l]) => { settings.set_strv('ignored-problems', l); return known([{key: 'klik|lain', kali: 3}], settings).length; }), [0, 1], 'yang diabaikan muncul lagi bila bertambah');
    autostart(true, `${dir}/auto`, '/x/veno'); ok(read(`${dir}/auto/io.github.irfanulala.Veno.desktop`).includes('"/x/veno" --latar'), 'mulai otomatis'); autostart(false, `${dir}/auto`); ok(!there(`${dir}/auto/io.github.irfanulala.Veno.desktop`), 'dimatikan');

    // Otak cadangan dan batas token, dengan _api tiruan
    const ui = {text() {}, round() {}, note: t => told.push([t]), approve: async () => 'no'}, tried = [];
    agent._api = async (p, _c, {push, work}) => { tried.push(p.id); if (p.id === 'a') throw new HttpError(503, 'Sedang penuh'); push({role: 'assistant', text: 'dari cadangan', calls: []}); work.use = {masuk: 1}; return {text: 'dari cadangan', stop: null}; };
    const probe = agent._spare(list.a, new HttpError(503, 'x'), new Gio.Cancellable()); eq(probe, null, 'tanpa cadangan tidak pindah');
    await throws(() => real(newChat('chat'), 'halo', ui), /penuh/, 'gagal apa adanya'); settings.set_string('backup-brain', 'b'); tried.length = 0;
    eq([await real(newChat('chat'), 'halo', ui), tried], ['dari cadangan', ['a', 'b']], 'pindah saat terganggu');
    agent._api = async p => { tried.push(p.id); throw new Error('Kuncinya ditolak'); }; tried.length = 0; await throws(() => real(newChat('chat'), 'halo', ui), /ditolak/, 'bukan gangguan'); eq(tried, ['a'], 'jadi tidak pindah');
    eq([0, 5].map(k => { settings.set_int('task-tokens', k); return agent._spent({use: {masuk: 9000, cache: 5000, keluar: 1500}}); }), [false, true], 'batas token di luar cache');

    // Bengkel, dengan kode tiruan
    const src = `${dir}/kode`, app2 = `${src}/apps/gnome`;
    put(`${app2}/agent/agent.js`, 'export const n = 1;\n'); put(`${app2}/agent/gate.js`, 'pagar\n'); put(`${app2}/tests/gate.js`, 'print("lama");\n'); put(`${app2}/schemas/x.txt`, ''); put(`${src}/gnome-extension/preview/a.js`, '');
    await throws(() => repair.open(`${dir}/rumah`, `${dir}/bengkel`), /belum dipilih/, 'bukan folder kode');
    const fresh = () => repair.open(src, `${dir}/bengkel`), check = s => repair.review(s, null, []);
    let shop = await fresh(); eq((await check(shop)).bad, 'Tidak ada yang diubah.', 'tanpa perubahan');
    put(`${shop.work}/apps/gnome/agent/gate.js`, 'bobol\n'); ok((await check(shop)).bad.includes('dilindungi'), 'pagar tidak boleh diubah'); repair.discard(shop); ok(!there(shop.dir), 'dibuang');
    shop = await fresh(); put(`${shop.work}/apps/gnome/tests/gate.js`, 'print("diakali");\n'); ok((await check(shop)).bad.includes('dilindungi'), 'tes lama tidak boleh diubah'); repair.discard(shop);
    shop = await fresh(); GLib.unlink(`${shop.work}/apps/gnome/tests/gate.js`); ok((await check(shop)).bad.includes('dihapus'), 'berkas tidak boleh dihapus'); repair.discard(shop);
    shop = await fresh(); put(`${shop.work}/apps/gnome/tests/baru.js`, 'print(1);\n'); ok((await check(shop)).bad?.includes('Hanya berkas tes'), 'tes saja bukan perbaikan'); repair.discard(shop);
    shop = await fresh(); put(`${shop.work}/apps/gnome/agent/agent.js`, 'export const n = 2;\n'); put(`${shop.work}/apps/gnome/tests/baru.js`, "import {n} from '../agent/agent.js'; if (n !== 3) throw new Error('salah');\n");
    r = await check(shop); ok(r.bad === 'Tes tidak lolos: baru' && r.diff.includes('+export const n = 2;'), `tes gagal: ${r.bad}`);
    put(`${shop.work}/apps/gnome/agent/agent.js`, 'export const n = 3;\n'); r = await check(shop); ok(!r.bad && r.changed.length === 2, `lolos: ${r.bad}`);
    const back2 = await repair.install(shop, r.changed, {backups: `${dir}/cadangan`, script: false}); eq(read(`${app2}/agent/agent.js`), 'export const n = 3;\n', 'terpasang'); await back2(); eq([read(`${app2}/agent/agent.js`), there(`${app2}/tests/baru.js`)], ['export const n = 1;\n', false], 'dikembalikan');
    put(`${app2}/agent/agent.js`, 'diubah pengguna\n'); await throws(() => repair.install(shop, r.changed, {script: false}), /sudah berubah/, 'pekerjaan pengguna tidak ditimpa'); repair.discard(shop);

    // Claude Code yang macet dihentikan, bukan ditunggu selamanya
    put(`${dir}/macet`, '#!/bin/sh\nexec sleep 50\n'); GLib.chmod(`${dir}/macet`, 0o755); const t0 = Date.now();
    await throws(() => askClaude({program: `${dir}/macet`, model: 'm', system: 's', prompt: 'p', session: null, tools: [], runTool: null, onText() {}, idle: 1, cancel: null}), /tidak ada kabar/, 'macet'); ok(Date.now() - t0 < 6000, 'segera dihentikan');

    // Suara
    eq(argvFor('Halo  https://x.com/a dunia', 'jv', p => p === 'spd-say'), ['spd-say', '-w', '-l', 'id', '--', 'Halo dunia'], 'spd-say'); eq(argvFor('-x', 'en', p => p === 'espeak-ng'), ['espeak-ng', '-v', 'en', '--', '-x'], 'espeak-ng'); eq([argvFor('', 'id'), argvFor('a', 'id', () => false)], [null, null], 'tanpa isi atau tanpa program');
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan kebiasaan lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
function sweep(path) {
    const f = Gio.File.new_for_path(path);
    if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) { const e = f.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null); for (let i; (i = e.next_file(null));) sweep(`${path}/${i.get_name()}`); }
    f.delete(null);
}
sweep(dir);
exit(code);
