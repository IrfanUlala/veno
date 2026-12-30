// Tes ingatan: lingkup dan penggantian, ringkasan percakapan panjang, pencarian obrolan dan dokumen, serta pemeriksaan diri.
// gjs -m apps/gnome/tests/recall.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {Agent, systemPrompt} from '../agent/agent.js';
import {Chats, newChat} from '../agent/chats.js';
import {FakeDesktop} from '../agent/desktop.js';
import {answers, checkup, reason, repeats, report} from '../agent/health.js';
import {Recall} from '../agent/recall.js';
import {Skills} from '../agent/skills.js';
import {prepare, toolsFor, use} from '../agent/tools.js';
import {Wants, order} from '../agent/wants.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const dir = GLib.dir_make_tmp('veno-recall-XXXXXX'), data = `${dir}/data`, docs = `${dir}/dokumen`;
const put = (path, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755); GLib.file_set_contents(path, text); };

// PDF satu halaman yang sah, supaya jalur pdftotext benar-benar dicoba.
function pdf(text) {
    const body = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`, parts = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${body.length}>>\nstream\n${body}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
    let out = '%PDF-1.4\n'; const at = [];
    parts.forEach((p, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${p}\nendobj\n`; });
    const x = out.length;
    return `${out}xref\n0 6\n0000000000 65535 f \n${at.map(a => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
}

async function main() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), store = new Store(`${data}/memory.json`), desktop = new FakeDesktop(), activity = new Activity(), recall = new Recall(settings, data);
    const app = {settings, store, desktop, recall, skills: new Skills(settings, `${dir}/rumah`), activity};
    const ctx = {mode: 'work', folder: '/p/satu', settings, store, desktop, activity, app, skills: app.skills, session: {}, cancel: null, approve: async () => 'yes'}, call = (name, args) => use(name, args, ctx);
    settings.set_boolean('allow-work', true);

    // Alat yang kurang: dilaporkan otaknya, digabung bila sama, dan bisa diabaikan
    ok(!toolsFor(ctx).some(t => t.name === 'lapor_kurang') && !systemPrompt(ctx, '').includes('lapor_kurang'), 'tanpa catatan alatnya tidak ditawarkan');
    let told = 0; app.wants = new Wants(`${data}/kurang.json`); app.wants.changed = () => told++;
    ok(systemPrompt(ctx, '').includes('lapor_kurang') && !(await call('lapor_kurang', {alat: '--', guna: 'x'})).ok, 'model diberi tahu; yang kosong ditolak');
    await call('lapor_kurang', {alat: 'Potret halaman', guna: 'Memotret halaman web.'}); await call('lapor_kurang', {alat: 'potret-halaman', guna: 'Memotret halaman web utuh.', kurang: 'Harus menggulir.'});
    const [lack] = new Wants(`${data}/kurang.json`).open; eq([app.wants.items.length, lack.kali, lack.guna, told], [1, 2, 'Memotret halaman web utuh.', 2], 'yang sama digabung dan tersimpan');
    ok(order(lack).keluhan.includes('potret-halaman') && order(lack).ingin === lack.id && !JSON.stringify(activity.list()).includes('Memotret'), 'menjadi permintaan perbaikan; isinya tidak masuk log');
    app.wants.ignore(lack.id); await call('lapor_kurang', {alat: 'potret halaman', guna: 'x'}); eq([app.wants.open.length, app.wants.items.length], [0, 1], 'yang diabaikan tidak muncul lagi');
    // Jendela yang tidak disebut
    eq([prepare('alat_lain', {nama: 'lihat_jendela'}, ctx).args.jendela, prepare('tekan', {tombol: 'a'}, ctx).args.jendela ?? null], ['terakhir', null], 'melihat boleh tanpa menyebut jendela');
    ctx.session.view = {id: '#7', isi: []}; eq(prepare('tekan', {tombol: 'a'}, ctx).args.jendela, '#7', 'menekan: jendela yang terakhir dilihat'); delete ctx.session.view;

    // Lingkup dan penggantian
    await call('ingat', {isi: 'Tinggal di Solo', jenis: 'anda'});
    const r = await call('ingat', {isi: 'Tinggal di Jogja', jenis: 'anda', menggantikan: 'tinggal di solo'});
    eq(store.items.map(i => [i.text, i.old, i.by]), [['Tinggal di Jogja', 'Tinggal di Solo', 'veno']], 'fakta baru menggantikan yang lama');
    r.undo(); eq(store.items.map(i => i.text), ['Tinggal di Solo'], 'penggantian bisa diurungkan');
    await call('ingat', {isi: 'Memakai pnpm, karena monorepo', jenis: 'keputusan', lingkup: 'folder ini'});
    eq(new Store(`${data}/memory.json`).items.map(i => [i.kind, i.scope ?? '']), [['keputusan', '/p/satu'], ['anda', '']], 'tersimpan utuh');
    const say = more => systemPrompt({...ctx, alive: true, ...more}, '');
    ok(say().includes('pnpm') && !say({folder: '/p/dua'}).includes('pnpm') && say({mode: 'chat'}).includes('[keputusan, proyek satu] Memakai pnpm'), 'ingatan proyek tidak bocor ke proyek lain');

    // Riwayat obrolan
    const chats = new Chats(`${data}/chats`), old = newChat('chat'), now = newChat('chat');
    old.messages = [{role: 'user', text: 'Kita jadinya pakai warna apa untuk logo kedai?'}, {role: 'tool', name: 'x', text: 'rahasia-alat'}, {role: 'assistant', text: 'Diputuskan hijau lumut, karena cocok dengan kayu.'}];
    now.messages = [{role: 'user', text: 'logo kedai warnanya apa ya'}];
    chats.save(old); chats.save(now); ctx.chatId = now.id;
    let s = await call('cari_riwayat', {kata: 'warna logo kedai'});
    ok(s.ok && s.text.includes('hijau lumut') && !s.text.includes('rahasia-alat') && !s.text.includes('warnanya apa ya'), 'obrolan lama ditemukan, bukan obrolan ini sendiri');
    chats.remove(old.id); ok(!(await call('cari_riwayat', {kata: 'hijau lumut'})).ok, 'obrolan yang dihapus hilang dari indeks');
    const raw = new TextDecoder('latin1').decode(GLib.file_get_contents(`${data}/indeks.sqlite`)[1]);
    ok(!raw.includes('hijau lumut'), 'dan tidak tertinggal di berkas indeksnya');

    // Dokumen
    ok(!toolsFor(ctx).some(t => t.name === 'cari_dokumen'), 'tanpa folder alatnya tidak ada');
    put(`${docs}/sewa.md`, `# Kontrak\n\n${'Pembuka yang panjang sekali. '.repeat(60)}\n\nUang jaminan sewa ruko adalah lima juta rupiah.\n\n${'Penutup. '.repeat(200)}`);
    put(`${docs}/sub/faktur.pdf`, pdf('Faktur listrik bulan Maret')); put(`${docs}/password.txt`, 'jaminan rahasia'); put(`${docs}/.git/x.md`, 'jaminan git'); put(`${docs}/rusak.pdf`, 'bukan pdf');
    settings.set_strv('doc-folders', [docs]);
    s = await call('cari_dokumen', {kata: 'uang jaminan ruko'});
    ok(s.text.includes('lima juta') && s.text.includes('sewa.md') && !s.text.includes('rahasia') && !s.text.includes('jaminan git'), 'dokumen ditemukan, yang rahasia tidak');
    const part = Number(/sewa\.md, bagian (\d+)/.exec(s.text)[1]);
    ok((await call('buka_dokumen', {letak: `${docs}/sewa.md`, bagian: part})).text.includes('Penutup') && !(await call('buka_dokumen', {letak: '/etc/passwd', bagian: 0})).ok, 'membaca lanjutannya, hanya yang ada di indeks');
    s = await call('cari_dokumen', {kata: 'faktur listrik'});
    ok(s.text.includes('halaman 1') && s.text.includes('Maret') && s.text.includes('rusak.pdf'), `PDF: ${s.text}`);
    put(`${docs}/sewa.md`, 'Jaminannya berubah jadi tujuh juta.');
    ok((await call('cari_dokumen', {kata: 'jaminan'})).text.includes('tujuh juta'), 'perubahan berkas terbaca');
    settings.set_strv('doc-folders', []); eq((await recall.ask('segarkan', 'dokumen')).berkas, 0, 'folder dilepas'); ok(!(await recall.ask('cari', 'dokumen', {kata: 'jaminan'})).hasil.length, 'isinya ikut terhapus');
    eq(await Promise.all([1, 2, 3].map(() => recall.ask('cari', 'obrolan', {kata: '" OR * ('}).then(x => x.hasil.length))), [0, 0, 0], 'tanda baca tidak merusak pencarian, dan bisa bersamaan');

    // Percakapan panjang diringkas sekali
    const agent = new Agent({...app, models: {}, provider: () => null}), seen = [], work = {use: {}};
    agent.quick = async (_p, _s, prompt) => { seen.push(prompt); return {text: `RINGKAS${seen.length}`, use: {masuk: 5}}; };
    const long = newChat('chat'), more = k => { for (let i = 0; i < k; i++) long.messages.push({role: 'user', text: `tanya ${long.messages.length} ${'x'.repeat(5000)}`}, {role: 'assistant', text: 'jawab'}); };
    more(10); let kept = await agent._before(null, long, new Gio.Cancellable(), work); eq([kept.length, seen.length], [20, 0], 'yang pendek dibawa utuh');
    more(20); kept = await agent._before(null, long, new Gio.Cancellable(), work);
    ok(seen.length === 1 && seen[0].includes('tanya 0 ') && long.ringkas.upto + kept.length === long.messages.length, 'bagian awal diringkas, tidak ada yang terlewat');
    more(3); kept = await agent._before(null, long, new Gio.Cancellable(), work); eq([seen.length, long.ringkas.upto + kept.length === long.messages.length], [1, true], 'tidak diringkas ulang setiap pesan');
    more(20); await agent._before(null, long, new Gio.Cancellable(), work); ok(seen.length === 2 && seen[1].includes('RINGKAS1'), 'ringkasan lama ikut diringkas'); ok(say({condensed: 'RINGKAS2'}).includes('RINGKAS2'), 'masuk ke petunjuk');
    agent.quick = async () => { throw new Error('mati'); }; more(30); ok((await agent._before(null, long, new Gio.Cancellable(), work)).length > 0, 'gagal meringkas tidak menggagalkan obrolan');

    // Kegagalan berulang dan pemeriksaan diri
    const at = d => new Date(Date.now() - d * 864e5).toISOString(), bad = (alat, d, m = {}) => ({waktu: at(d), tahap: 'selesai', alat, hasil: 'gagal', sebab: 'waktu habis', ...m}), good = (alat, d) => ({waktu: at(d), tahap: 'selesai', alat, hasil: 'berhasil'});
    eq(repeats([{waktu: new Date().toISOString(), tahap: 'tugas', hasil: 'terhenti', sebab: 'berputar'}]).map(p => p.kali), [1], 'berputar cukup sekali');
    eq(repeats([bad('klik', 1), bad('klik', 2), bad('klik', 3), bad('ketik', 1), bad('gulir', 9), bad('gulir', 9), bad('gulir', 9), bad('tekan', 3), bad('tekan', 3), bad('tekan', 3), good('tekan', 1), good('tekan', 1), good('tekan', 1), bad('jalankan', 1, {kode: 1}), bad('jalankan', 1, {kode: 1}), bad('jalankan', 1, {kode: 1})]).map(p => [p.alat, p.kali, p.sebab, p.daftar.length]), [['klik', 3, 'waktu habis', 3]], 'hanya yang berulang, baru, dan belum pulih');
    // Tugas pulih bila otak yang sama sudah menjawab lagi. Berputar bukan soal sambungan, jadi tetap dilaporkan.
    const task = (d, hasil, model = 'a x', sebab) => ({waktu: at(d), tahap: 'tugas', hasil, model, ...sebab ? {sebab} : {}}), cut = (model = 'a x') => [3, 3, 3].map(d => task(d, 'terhenti', model, 'tidak tersambung')), kinds = l => repeats(l).map(p => [p.sebab, p.kali]);
    eq(kinds([...cut(), task(1, 'selesai'), task(1, 'bertanya')]), [['tidak tersambung', 3]], 'dua kali berhasil belum cukup');
    eq(kinds([...cut(), task(1, 'selesai'), task(1, 'bertanya'), task(1, 'selesai')]), [], 'tersambung lagi berarti pulih');
    eq(kinds([task(4, 'selesai'), task(4, 'selesai'), task(4, 'selesai'), ...cut()]), [['tidak tersambung', 3]], 'berhasil sebelum gagal tidak dihitung');
    eq(kinds([...cut(), ...cut('b y'), ...[1, 1, 1].map(d => task(d, 'selesai', 'b y'))]), [['tidak tersambung', 6]], 'otak lain yang berhasil bukan bukti');
    eq(kinds([task(3, 'terhenti', 'a x', 'berputar'), ...[1, 1, 1].map(d => task(d, 'selesai'))]), [['berputar', 1]], 'berputar tidak dianggap pulih');
    const door = new Gio.SocketListener(), port = door.add_any_inet_port(null);
    ok(await answers(`http://localhost:${port}/v1`), 'server yang menyala'); door.close();
    ok(!await answers(`http://localhost:${port}/v1`), 'server yang mati'); ok(!await answers('bukan alamat'), 'alamat rusak');
    eq([reason('Tidak bisa menghubungi api.x'), reason('Berkasnya tidak ada.'), reason('hmm')], ['tidak tersambung', 'tidak ditemukan', 'lain'], 'jenis kesalahan');
    activity.kept.length = 0; ctx.mode = 'work'; await call('baca_berkas', {letak: 'rahasia-nama'}); ok(activity.kept.at(-1).sebab, 'jenis kesalahan tercatat');
    app.checkup = () => checkup({desktop: {alive: false}, active: null, brainMissing: () => 'x'});
    ok((await call('periksa_diri', {})).text.includes('MASALAH: Tubuh di desktop') && report([], []).includes('Tidak ada kegagalan'), 'laporan pemeriksaan diri');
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
main().then(() => { print(`${n} pemeriksaan ingatan lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
