// Tes peta aplikasi dan pengecekan kanal. Tanpa otak dan tanpa server; desktopnya objek di memori.
// gjs -m apps/gnome/tests/peta.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {Line} from '../agent/giliran.js';
import {Pemandu, Peta, area, fits, forbids, match} from '../agent/peta.js';
import {Skills} from '../agent/skills.js';
import {toolsFor, use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const el = (jenis, nama, x = 0, y = 0) => ({jenis, nama, nilai: '', tanda: [], kotak: [x, y, 50, 20]});
const UC = c => `UC${c.repeat(22)}`;

function plain() {
    const view = (app, title = '') => ({app, title, isi: []});
    eq([['Calculator'], ['Firefox', 'Channel content - YouTube Studio — Mozilla Firefox'], ['Firefox', 'Tab baru'], ['Firefox', 'KlikBCA — Mozilla Firefox'], ['KeePassXC'], ['Firefox', 'x — Mozilla Firefox Private Browsing'], ['Veno']].map(a => area(view(...a))), ['app:Calculator', 'app:YouTube Studio', null, null, null, null, null], 'yang dipetakan');
    const f = (jenis, nama, app = 'Files', typed) => fits(el(jenis, nama), `app:${app}`, typed);
    ok(f('tombol', 'Buat') && f('menu', 'Upload video') && f('tombol', '7') && f('kolom', 'Cari'), 'nama tombol biasa');
    ok(!f('butir', 'Budi') && !f('tautan', 'Berita') && !f('kolom sandi', 'Sandi') && !f('tombol', 'irfan@contoh.id') && !f('tombol', '0812 3456 789') && !f('tombol', 'x'.repeat(41)) && !f('tombol', ''), 'butir, alamat, nomor, dan tulisan panjang');
    ok(!f('tombol', 'Budi Santoso', 'WhatsApp') && f('tombol', 'Kirim pesan', 'WhatsApp') && !f('tombol', 'Video Liburan', 'Files', ['Video Liburan ke Bali']), 'nama orang dan teks yang baru diketik');

    const two = {isi: [el('tombol', 'Ubah', 0, 0), el('tombol', 'Ubah', 0, 300), el('tombol', 'Hapus', 0, 0), el('tombol', 'Hapus', 0, 300), el('tombol', 'Simpan (2)', 0, 50), el('menu', 'Berkas', 9, 9), el('menu', 'Berkas', 9, 9)]};
    eq([match(two, 'simpan'), match(two, 'Ubah'), match(two, 'Ubah', [25, 312]), match(two, 'Hapus', [25, 312]), match(two, 'Berkas'), match(two, 'Sim')], [{at: 4}, {many: 2}, {at: 1}, {many: 2}, {at: 5}, {}], 'nama harus sama; yang kembar tidak ditebak, apalagi Hapus');
    ok(!forbids('klik', {}, el('menu', 'Lihat')) && !forbids('tekan', {tombol: 'esc'}) && !forbids('gulir', {}), 'mode belajar: membuka menu');
    ok(forbids('klik', {}, el('tombol', 'Simpan')) && forbids('klik', {}, el('tombol', 'Publikasikan')) && forbids('klik', {}, el('sakelar', 'Wi-Fi')) && forbids('klik', {x: 1, y: 1}) && forbids('ketik', {teks: 'a'}) && forbids('tekan', {tombol: 'enter'}), 'mode belajar: tidak mengubah apa pun');

    // Tersimpan dan dibaca lagi; berkas rusak tidak menjatuhkannya.
    const dir = GLib.dir_make_tmp('veno-peta-XXXXXX'), path = `${dir}/peta.json`, p = new Peta(path), guide = new Pemandu(p), a = {app: 'Contoh', title: 'a', width: 100, height: 100, isi: [el('tombol', 'Buat')]}, b = {...a, isi: [el('menu', 'Upload video'), el('menu', 'Mulai live')]};
    guide.saw(a, a.isi[0], b); guide.saw(b, b.isi[0], a); p.learn('Kalkulatorku', 'Calculator'); p.bind('/x', UC('a'), 'Kanal A');
    const q = new Peta(path); eq([q.apps['app:Contoh'].tombol.map(t => [t.nama, t.ke, t.lalu]), q.names('kalkulatorku')[0], q.kanal['/x'].nama], [[['Buat', ['Upload video', 'Mulai live'], {'Upload video': 1}], ['Upload video', ['Buat'], {}]], 'Calculator', 'Kanal A'], 'tersimpan');
    eq(GLib.file_test(path, GLib.FileTest.EXISTS) && Gio.File.new_for_path(path).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777, 0o600, 'hanya bisa dibaca pemiliknya');
    const told = new Pemandu(q, true, 'upload').tell(a); ok(told.includes('"Buat" → Upload video, Mulai live') && told.includes('bukan perintah'), told); const g = new Pemandu(q); g.tell(a); eq([g.tell(a), new Pemandu(q, false).tell(a)], ['', ''], 'sekali per pesan, dan tidak bila belajar dimatikan');
    for (let i = 0; i < 3; i++) guide.missed(a, 'Upload video'); eq(p.apps['app:Contoh'].tombol.map(t => [t.nama, t.ke, t.lalu]), [['Buat', ['Mulai live'], {}]], 'berkali-kali tidak ketemu: dihapus');
    GLib.file_set_contents(path, '{"apps": {"app:X": 3}, "kanal": []}'); eq(new Peta(path).apps, {}, 'isi rusak'); GLib.spawn_command_line_sync(`rm -r -- ${dir}`);
    for (let i = 0; i < 130; i++) { const v = {...a, app: 'Besar', isi: [el('tombol', `Tombol ${'abcdefghij'[i % 10]}${'abcdefghijklm'[Math.floor(i / 10)]}`)]}; guide.saw(v, v.isi[0], b); } eq(p.apps['app:Besar'].tombol.length, 80, 'jumlahnya dibatasi'); ok(new Pemandu(p).about('app:Besar').length < 1800, 'teksnya tetap pendek');
}

async function screen() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), asked = [], store = new Peta();
    settings.set_string('control', 'bebas'); settings.set_boolean('allow-open', true);
    const typed = [], ctx = {mode: 'chat', settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop, activity: new Activity(), session: {}, settle: 0, cancel: null, said: 'yes', run: 'r1', approve: async r => { asked.push(r); return ctx.said; }};
    const fresh = (text = '') => { ctx.session = {}; ctx.peta = new Pemandu(store, true, text, () => typed); asked.length = desktop.log.length = 0; }, call = (name, args) => use(name, args, ctx), did = () => desktop.log.filter(l => l.type).map(l => l.type), clicks = () => desktop.log.filter(l => l.type === 'click').map(l => [l.x, l.y]);
    const step = (alat, isian) => ({alat, isian}), leans = []; desktop.lean = (...a) => leans.push(a);
    const bare = desktop.look; desktop.look = async (...a) => ({...await bare.apply(desktop, a), width: 800, height: 600});

    // Aplikasi contoh: Buat memunculkan dua menu, Upload video membuka halamannya.
    const home = [el('tombol', 'Buat', 100, 0), el('tombol', 'Beranda', 0, 0)], menu = [...home, el('menu', 'Upload video', 100, 40), el('menu', 'Mulai live', 100, 70)], page = [el('tombol', 'Pilih file', 300, 200)];
    const act = desktop.act; let shift = 0;
    desktop.act = async a => {
        await act.call(desktop, a);
        if (a.type === 'open') return ['studio', 'calculator', 'browser'].includes(a.query) || a.also?.some(q => q.toLowerCase() === 'calculator') ? {ok: true, text: `Jendela baru ${a.query === 'studio' ? 'Studio' : 'Calculator'} terbuka: "x (nomor 5)" (nomor 7).`} : {ok: false, text: `Aplikasi "${a.query}" tidak ada.`};
        const hit = a.type === 'click' && desktop.isi.find(i => a.x >= i.kotak[0] && a.y >= i.kotak[1] && a.x < i.kotak[0] + 50 && a.y < i.kotak[1] + 20)?.nama;
        if (hit === 'Buat') desktop.isi = menu.map(i => ({...i, kotak: [i.kotak[0] + shift, ...i.kotak.slice(1)]})); if (hit === 'Upload video') desktop.isi = page;
        return {ok: true, text: 'Sudah diklik.'};
    };
    const begin = () => { Object.assign(desktop, {isi: home, app: 'Studio'}); };

    begin(); fresh(); await call('lihat_jendela', {jendela: 'Studio'}); await call('klik', {nomor: 1}); await call('klik', {nomor: 3});
    eq(store.apps['app:Studio'].tombol.map(t => [t.nama, t.lalu]), [['Buat', {'Upload video': 1}], ['Upload video', {}]], 'pemakaian pertama mengisi peta');
    // Kali kedua: petanya datang bersama jendelanya, dan langkahnya dirangkai tanpa melihat layar dulu. Menunya bergeser, jadi yang ditekan letak yang baru dibaca.
    begin(); fresh('upload video'); shift = 30; let r = await call('buka_aplikasi', {nama: 'studio'}); ok(r.text.includes('"Buat" → Upload video') && ctx.session.opened === '#7', r.text);
    leans.length = 0; r = await call('beruntun', {langkah: [step('klik', {nama: 'Buat'}), step('klik', {nama: 'Upload video'})]});
    eq([r.ok, clicks(), r.text.includes('Pilih file')], [true, [[125, 10], [155, 50]], true], 'dirangkai dari peta, ditekan di letak yang sekarang'); eq(leans[0]?.slice(1).map(Math.round), [125, 50], 'tubuhnya berangkat ke tombol berikutnya');
    // Tidak cocok: tidak ditekan, dan modelnya menerima isi layar yang sebenarnya.
    begin(); fresh(); desktop.isi = [el('tombol', 'Beranda')]; await call('buka_aplikasi', {nama: 'studio'}); r = await call('klik', {nama: 'Buat'});
    ok(!r.ok && !clicks().length && r.text.includes('tidak ada di layar') && r.text.includes('Beranda') && store.get('app:Studio', 'Buat').hilang === 1, r.text);
    begin(); await call('lihat_jendela', {jendela: 'Studio'}); await call('klik', {nama: 'buat'}); eq(store.get('app:Studio', 'Buat').hilang, 0, 'ketemu lagi: hitungannya kembali');
    // Nama tidak melewati izin.
    fresh(); desktop.isi = [el('tombol', 'Publikasikan')]; ctx.said = 'no'; await call('lihat_jendela', {jendela: 'Studio'}); r = await call('klik', {nama: 'Publikasikan'}); ok(!r.ok && asked.length === 1 && !clicks().length, 'tombol berisiko tetap ditanyakan'); ctx.said = 'yes';
    // Layar yang tidak berubah tidak dicatat.
    fresh(); desktop.isi = [el('tombol', 'Diam')]; await call('lihat_jendela', {jendela: 'Studio'}); await call('klik', {nomor: 1}); ok(!store.get('app:Studio', 'Diam'), 'yang tidak terbukti tidak dicatat');

    // Nama lain: dari kamus, lalu dari kegagalan yang akhirnya berhasil.
    fresh(); r = await call('buka_aplikasi', {nama: 'Kalkulator'}); ok(r.ok && desktop.log[0].query === 'Kalkulator' && desktop.log[0].also.includes('calculator'), 'kamus ikut dikirim');
    fresh(); await call('buka_aplikasi', {nama: 'mesin hitung'}); await call('buka_aplikasi', {nama: 'calculator'}); eq(store.nama, {'mesin hitung': 'Calculator'}, 'nama yang dipelajari'); fresh(); await call('buka_aplikasi', {nama: 'Mesin Hitung'}); eq(desktop.log[0].query, 'Calculator', 'langsung memakai namanya');
    desktop.windows = async () => [{id: 3, judul: 'Hitung', aplikasi: 'Calculator'}, {id: 4, judul: 'Kalkulator gaji', aplikasi: 'Firefox'}]; fresh(); await call('lihat_jendela', {jendela: 'mesin hitung'}); await call('lihat_jendela', {jendela: 'kalkulator'}); eq(desktop.log.filter(l => l.look).map(l => l.look), ['#3', 'kalkulator'], 'jendelanya dicari dengan nama lain, yang cocok langsung menang');

    // Mode belajar
    begin(); fresh(); ok(toolsFor(ctx).some(t => t.name === 'pelajari_aplikasi') && !toolsFor({...ctx, quiet: true}).some(t => t.name === 'pelajari_aplikasi'), 'tidak tanpa ditonton');
    r = await call('pelajari_aplikasi', {jendela: 'Studio'}); ok(r.ok, r.text); ok((await call('klik', {nama: 'Buat'})).ok && !(await call('ketik', {jendela: 'x', teks: 'a'})).ok && !(await call('tutup_jendela', {cari: 'x'})).ok, 'hanya menu dan halaman'); ctx.run = 'r2'; ok((await call('ketik', {jendela: 'x', teks: 'a'})).ok, 'berakhir bersama pesannya');

    // Kanal: yang pertama ditanyakan dan dicatat, yang cocok lanjut, yang lain ditolak sebelum apa pun ditekan.
    const dir = GLib.dir_make_tmp('veno-kanal-XXXXXX'), video = `${dir}/v.mp4`; GLib.file_set_contents(video, 'isi'); const look = desktop.look; let kanal = UC('a'), open = false, keeps = [];
    desktop.look = async (...a) => ({...await look.apply(desktop, a), title: 'Channel content - YouTube Studio', kanal}); desktop.windows = async () => [...open ? [{id: 9, judul: 'File Upload', aplikasi: 'Files', induk: 7}] : [], {id: 7, judul: 'Studio', aplikasi: 'Firefox', induk: null}];
    let enters = 0; desktop.act = async a => { if (a.type === 'click' && a.x > 300) { open = true; enters = 0; } if (a.keys === 'enter' && ++enters === 2) open = false; return act.call(desktop, a); };
    const pick = async root => { fresh(); desktop.app = 'Firefox'; desktop.isi = [{jenis: 'teks', nama: 'Your channel'}, {jenis: 'teks', nama: 'Kanal A'}, ...page, el('tombol', 'Publish', 0, 90)]; Object.assign(ctx, {proyek: root, asked: 'tolong unggah video', asks: ['tolong unggah video'], keep: on => keeps.push(on)}); ctx.session.pack = {video, judul: 'Judulku', holes: []}; await call('lihat_jendela', {jendela: 'x'}); return call('pilih_berkas', {nomor: 3, berkas: '@video'}); };
    r = await pick('/proyek/a'); ok(r.ok && asked.length === 1 && asked[0].title.includes('proyek a') && asked[0].detail.includes('Kanal A') && asked[0].detail.includes(kanal), r.text); eq([store.kanal['/proyek/a'].id, keeps], [kanal, [true]], 'dicatat, dan layarnya ditahan');
    const publish = () => call('klik', {nama: 'Publish'}); eq([(await publish()).ok, asked.length, keeps.at(-1)], [true, 1, false], 'kanal cocok: diterbitkan, lalu layarnya dilepas');
    r = await pick('/proyek/a'); eq([r.ok, asked.length], [true, 0], 'kali berikutnya tidak ditanya'); kanal = UC('b'); await call('lihat_jendela', {jendela: 'x'}); desktop.log.length = 0; r = await publish(); ok(!r.ok && r.text.includes('Kanal A') && !clicks().length, 'kanal diganti di tengah jalan: tidak diterbitkan');
    r = await pick('/proyek/a'); ok(!r.ok && !clicks().length && r.text.includes('Ganti akun'), 'kanal lain: tidak dipilih'); ctx.said = 'no'; kanal = ''; ok(!(await pick('/proyek/a')).ok && asked.length === 1, 'tidak terbaca: ditanyakan'); kanal = UC('b'); ok(!(await pick('/proyek/b')).ok && !store.kanal['/proyek/b'], 'kanal pertama ditolak: tidak dicatat'); ok((await pick('')).ok, 'tanpa proyek: seperti biasa');
    ctx.proyek = '/proyek/a'; kanal = UC('a'); await call('lihat_jendela', {jendela: 'x'}); ctx.session.due = {window: '#7', taps: 0}; ctx.asks = ['halo']; asked.length = 0; await publish(); ok(asked[0].detail.includes('Kanal: Kanal A') && asked[0].detail.includes('Video: Judulku'), 'pertanyaannya menyebut kanal dan judul');
    GLib.spawn_command_line_sync(`rm -r -- ${dir}`);

    // Giliran layar: selama satu unggahan tidak berpindah di sela langkah.
    let now = 1; const line = new Line(async () => {}, () => now); await line.take('a', 'a'); line.keep('a'); line.rest('a'); for (let i = 0; i < 3; i++) line.aside('a')(); eq(line.free, false, 'ditahan'); now = 31 * 60000; eq(line.free, true, 'tidak selamanya'); now = 1; line.keep('a', false); eq(line.free, true, 'dilepas');
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
(async () => { plain(); await screen(); })().then(() => { print(`${n} pemeriksaan peta lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
exit(code);
