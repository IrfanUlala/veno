// Tes proyek dan sesinya: pengelompokan, daftar ringan, asal impor lama, dan memindahkan obrolan ke proyek.
// gjs -m apps/gnome/tests/proyek.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {NONE, group, homeOf, nameOf, robot, rootOf} from '../projects.js';
import {Activity} from '../agent/activity.js';
import {Chats, newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {bring, relabel} from '../agent/import.js';
import {Skills} from '../agent/skills.js';
import {toolsFor, use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const dir = GLib.dir_make_tmp('veno-proyek-XXXXXX'), mk = p => { GLib.mkdir_with_parents(`${dir}/${p}`, 0o755); return `${dir}/${p}`; };
const put = (p, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(p), 0o755); GLib.file_set_contents(p, text); };

async function main() {
    // Folder dan namanya
    mk('satu/.git'); const sub = mk('satu/inti'), one = `${dir}/satu`, two = mk('dua'), twin = mk('lain/dua'), home = GLib.get_home_dir();
    eq([rootOf(sub), rootOf(two), nameOf(sub), nameOf(two), nameOf('')], [one, two, 'satu/inti', 'dua', NONE], 'akar dan nama');
    eq([homeOf({folder: home}), homeOf({folder: '/salin', salinan: {asal: one}}), homeOf({folder: '/bengkel', proyek: one}), homeOf({folder: '', asal: {folder: two}}), homeOf({})], ['', one, one, two, ''], 'folder tempat bekerja');

    // Pengelompokan
    const c = (id, folder, at, more = {}) => ({id, folder, at, title: id, mode: folder ? 'work' : 'chat', ...more}), auto = c('x', two, 99, {title: 'Below is a conversation log from a Claude Code session', asal: {dari: 'claude-code'}});
    ok(robot(auto) && !robot({...auto, asal: undefined}), 'hanya catatan otomatis hasil impor yang disembunyikan');
    const g = group([c('a', one, 1), c('b', sub, 5), c('c', two, 3), c('d', '', 9), c('e', `${dir}/hilang`, 2), auto], [mk('kosong'), one]), by = r => g.find(p => p.root === r);
    eq(g.slice(0, 4).map(p => p.name), [NONE, 'satu', 'dua', 'hilang'], 'yang terakhir dipakai lebih dulu'); eq(by(one).chats.map(x => x.id), ['b', 'a'], 'subfolder ikut proyeknya');
    ok(by(`${dir}/hilang`).gone && !by(one).gone && !by('').gone, 'folder yang hilang ditandai'); eq(by(`${dir}/kosong`).chats, [], 'proyek tanpa sesi tetap tampil'); eq(by(two).chats.length, 1, 'catatan otomatis tidak dihitung');
    eq(group([c('a', two, 1), c('b', twin, 2)]).map(p => p.name), ['lain/dua', `${GLib.path_get_basename(dir)}/dua`], 'nama yang sama dibedakan');

    // Daftar ringan: hanya berkas yang berubah yang dibaca lagi
    let told = 0, read = 0; const chats = new Chats(mk('riwayat')), load = chats.load.bind(chats); chats.changed = () => told++; chats.load = id => { read++; return load(id); };
    const a = {...newChat('work', one), messages: [{role: 'user', text: 'halo'}]}, b = {...newChat('chat'), messages: [{role: 'user', text: 'apa kabar'}]}; chats.save(a); chats.save(b);
    eq([chats.heads().length, read, told], [2, 2, 2], 'dibaca sekali'); chats.heads(); eq(read, 2, 'yang tidak berubah tidak dibaca lagi');
    b.messages.push({role: 'assistant', text: 'baik'}); chats.save(b); const h = chats.heads(); eq(read, 3, 'yang berubah dibaca lagi'); ok(h.every(x => x.messages === undefined) && h.find(x => x.id === a.id).title === 'halo', 'tanpa isi percakapan');
    chats.remove(b.id); eq([chats.heads().map(x => x.id), told], [[a.id], 4], 'yang dihapus hilang'); put(`${dir}/riwayat/rusak.json`, '{'); eq(chats.heads().length, 1, 'berkas rusak dilewati');

    // Impor lama yang belum mencatat asalnya
    const line = o => JSON.stringify(o), cc = `${dir}/claude/p`, at = '2026-01-02T03:04:05.000Z', gone = '/tidak/ada/sudah-pindah';
    put(`${cc}/11111111-1111-4111-8111-111111111111.jsonl`, [line({uuid: 'a', type: 'user', cwd: gone, timestamp: at, sessionId: '1', message: {role: 'user', content: 'Perbaiki tombolnya'}}), line({uuid: 'b', type: 'assistant', cwd: gone, timestamp: at, sessionId: '1', message: {role: 'assistant', content: [{type: 'text', text: 'Sudah.'}]}})].join('\n'));
    const got = await bring(chats, ['11111111-1111-4111-8111-111111111111'], `${dir}/claude`); eq(got.baru, 1, 'diimpor'); let i = chats.load(got.ids[0]); eq([i.mode, homeOf(i)], ['chat', gone], 'folder yang hilang tetap dicatat');
    delete i.asal.folder; chats.save(i, false); const was = i.at; eq(await relabel(chats, `${dir}/claude`), 1, 'dilengkapi'); i = chats.load(i.id); eq([homeOf(i), i.at, i.messages.length], [gone, was, 2], 'asalnya kembali, isinya tetap'); eq(await relabel(chats, `${dir}/claude`), 0, 'hanya sekali');

    // Obrolan umum meminta pindah ke proyek
    const settings = loadSettings(Gio.memory_settings_backend_new()), cards = [], moved = []; settings.set_boolean('allow-work', true);
    const app = {projects: () => [{name: 'satu', root: one}, {name: 'dua', root: two}, {name: 'dua-lama', root: twin}], source: 'satu'}, ctx = {mode: 'chat', folder: '', settings, app, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop: new FakeDesktop(), activity: new Activity(), session: {}, cancel: null, move: r => moved.push(r), said: 'yes', approve: async r => { cards.push(r); return ctx.said; }};
    const names = x => toolsFor(x).map(t => t.function?.name ?? t.name), go = nama => { cards.length = 0; moved.length = 0; return use('buka_proyek', {nama}, ctx); };
    ok(names(ctx).includes('buka_proyek'), 'alatnya ada di obrolan umum');
    for (const [k, v] of [['mode', 'work'], ['move', null], ['quiet', true]]) ok(!names({...ctx, [k]: v}).includes('buka_proyek'), `tidak ada bila ${k}`);
    ok((await go('Satu')).ok && cards.length === 1 && cards[0].detail === one, 'letaknya diperlihatkan'); eq(moved, [one], 'dipindahkan'); ok((await go('dua')).ok, 'nama persis menang atas yang mirip'); eq(moved, [two], 'ke proyek yang tepat');
    ok(!(await go('u')).ok && !cards.length, 'nama yang meragukan ditolak'); ok(!(await go('entah')).ok && !cards.length, 'nama yang tidak dikenal ditolak'); ok(!(await go(home)).ok && !(await go(`${home}/.ssh`)).ok && !cards.length, 'folder yang terlalu luas atau rahasia ditolak');
    // Obrolan umum memakai terminal dan alat berkas di folder yang disetujui
    const call = (name, args) => { cards.length = 0; return use(name, args, ctx); }, sh = perintah => call('jalankan', {perintah, alasan: 'uji'});
    const desk = mk('unduhan'); put(`${desk}/klip.txt`, 'isi klip'); put(`${desk}/cookies-situs.txt`, 'RAHASIA-1'); put(`${desk}/sub/client_secret_1.json`, 'RAHASIA-2'); put(`${dir}/luar.txt`, 'luar');
    ok(['pakai_folder', 'jalankan', 'tulis_berkas', 'pindah_berkas'].every(t => names(ctx).includes(t)), 'terminal ada di obrolan umum');
    for (const more of [{move: null}, {quiet: true}]) ok(!names({...ctx, ...more}).some(t => ['pakai_folder', 'jalankan', 'tulis_berkas'].includes(t)), 'tidak di Telegram dan tugas terjadwal');
    let r = await sh('ls'); ok(!r.ok && r.text.includes('pakai_folder') && !cards.length, 'foldernya dipilih dulu');
    for (const bad of [home, `${home}/.ssh`, `${home}/.config/x`, '/', 'entah']) ok(!(await call('pakai_folder', {letak: bad})).ok && !cards.length, `folder ditolak: ${bad}`);
    ctx.said = 'no'; ok(!(await call('pakai_folder', {letak: desk})).ok && !ctx.session.desk, 'ditolak pengguna'); ctx.said = 'yes';
    ok((await call('pakai_folder', {letak: desk})).ok && cards[0].detail === desk, 'letaknya diperlihatkan'); ctx.said = 'no'; await call('tulis_berkas', {letak: 'a.txt', isi: 'a'}); eq(cards, [], 'satu izin folder cukup'); ok(!(await call('tulis_berkas', {letak: 'k.pem', isi: 'a'})).ok, 'berkas rahasia tetap ditanyakan');
    await call('pakai_folder', {letak: desk}); eq(cards, [], 'folder yang sama tidak ditanyakan lagi');
    ok((await call('tulis_berkas', {letak: 'test/meta.txt', isi: 'JUDUL: Uji'})).ok && !cards.length && GLib.file_test(`${desk}/test/meta.txt`, GLib.FileTest.EXISTS), 'menulis tanpa ditanya lagi');
    ok(!(await call('baca_berkas', {letak: `${dir}/luar.txt`})).ok, 'di luar folder tetap tertutup');
    ok(!(await call('cari_teks', {pola: 'RAHASIA'})).text.includes('RAHASIA-'), 'pencarian melewati berkas rahasia');
    if (GLib.find_program_in_path('bwrap')) {
        r = await sh('cp -n klip.txt test/ && cat test/klip.txt cookies-situs.txt sub/*.json; echo x > ../luar.txt'); ok(r.text.includes('isi klip') && !r.text.includes('RAHASIA') && !cards.length, `perintah terkurung, rahasia tertutup: ${r.text}`);
        eq(new TextDecoder().decode(GLib.file_get_contents(`${dir}/luar.txt`)[1]), 'luar', 'luar folder tidak berubah');
        ctx.said = 'no'; ok(!(await sh('rm klip.txt')).ok && cards.length === 1, 'menghapus tetap ditanyakan');
    }
    ok(!ctx.session.edits && !ctx.session.runs, 'izinnya tidak terbawa ke proyek'); ctx.said = 'yes'; await call('pakai_folder', {letak: two}); ok(cards.length === 1 && ctx.session.desk.root === two, 'folder lain ditanyakan lagi');

    ctx.said = 'no'; ok(!(await go('satu')).ok && !moved.length, 'ditolak pengguna: tidak pindah'); settings.set_boolean('allow-work', false); ok(!names(ctx).includes('buka_proyek') && !(await go('satu')).ok, 'mati bila pengerjaan folder dimatikan');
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
main().then(() => { print(`${n} pemeriksaan proyek lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
