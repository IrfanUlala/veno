// Tes jendela dengan data karangan; keyring dan pengaturan asli tidak disentuh.
// dbus-run-session -- mutter --headless --wayland --no-x11 --virtual-monitor 1280x800 -- gjs -m apps/gnome/tests/ui.js [utama|sambungan|proyek|suara] [folder gambar]
// Bagiannya tidak saling bergantung, jadi bisa dijalankan bersamaan. Tanpa nama bagian: utama dan sambungan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';
import Graphene from 'gi://Graphene';
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {exit, programArgs} from 'system';
import {VenoWindow, loadStyle} from '../window.js';
import {loadSettings} from '../settings.js';
import {importer} from '../importer.js';
import {pair} from '../remote.js';
import {demoChat, demoKeys, demoPrograms, demoStore} from '../demo.js';
import {Activity} from '../agent/activity.js';
import {Chats} from '../agent/chats.js';
import {history, list, run as latar} from '../agent/jobs.js';
import {FakeDesktop} from '../agent/desktop.js';
import {assess, gather} from '../agent/needs.js';

const part = ['utama', 'sambungan', 'proyek', 'suara'].find(p => programArgs.includes(p)), out = programArgs.find(a => a !== part);
let n = 0, code = 1;
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const wait = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return GLib.SOURCE_REMOVE; }));
function* walk(w) { yield w; for (let c = w.get_first_child(); c; c = c.get_next_sibling()) yield* walk(c); }
const labels = w => [...walk(w)].filter(x => x instanceof Gtk.Label && x.get_mapped()).map(x => x.label);

const app = new Adw.Application({application_id: 'io.github.irfanulala.Veno.Test', flags: Gio.ApplicationFlags.NON_UNIQUE});
app.connect('activate', () => {
    loadStyle();
    run().then(() => { print(`${n} pemeriksaan jendela lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => app.quit());
});

async function run() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), store = demoStore(), keyring = demoKeys(), chats = new Chats(), desktop = new FakeDesktop(), activity = new Activity();
    const w = new VenoWindow(app, {settings, store, keyring, chats, desktop, activity, programs: demoPrograms(), demo: false});
    const shot = async (name, ms = 500, of = w.win) => {
        await wait(ms);
        if (!out) return;
        const p = new Gtk.WidgetPaintable({widget: of}), W = of.get_width(), H = of.get_height();
        for (let i = 0; i < 20; i++) { // di antara dua bingkai gambarnya bisa kosong
            const s = new Gtk.Snapshot();
            p.snapshot(s, W, H);
            const node = s.to_node();
            if (node) { of.get_native().get_renderer().render_texture(node, new Graphene.Rect().init(0, 0, W, H)).save_to_png(`${out}/${name}.png`); return; }
            await wait(15);
        }
        throw new Error(`gambar ${name} kosong`);
    };
    w.tank.always = true; // layar virtual tidak pernah memberi fokus
    w.win.present();
    await w.ready;
    if (part === 'proyek') { await projects({w, settings, store, keyring, chats, desktop, activity, shot}); return; }
    if (part === 'suara') { await talks({w, settings, chats, desktop, shot}); return; }
    if (part !== 'utama') { await pages({w, settings, keyring, activity, shot}); if (part) return; for (const k of ['brain', 'models', 'apis', 'backup-brain', 'ignored-problems', 'link-trust']) settings.reset(k); w.go('chat'); }
    await shot('1-kosong', 1500);
    ok(w.chat.brain.label === 'Pilih otak', 'awalnya belum ada otak');
    ok(w.tank._texture && w.tank._veno.t > .5, 'Veno hidup');
    // Perintah garis miring dan effort
    const buf = w.chat.text.buffer, tips = () => w.chat.tips.visible ? w.chat.found.map(s => s.put) : [], press = k => w.chat._pickTip(k, 0), D = 0xff54, TAB = 0xff09, ENTER = 0xff0d;
    buf.text = '/'; ok(tips().includes('/usage') && tips().includes('/effort') && tips().length > 15, 'semua perintah'); await shot('13-perintah', 300);
    press(D); ok(w.chat.tipList.get_selected_row().get_index() === 1, 'panah memilih'); buf.text = '/us'; press(TAB); ok(buf.text === '/usage ' && !tips().length, 'Tab melengkapi');
    buf.text = '/xyz'; w.chat.send(); ok(buf.text === '/xyz' && w.chat.stack.visible_child_name === 'empty', 'perintah tak dikenal tidak dikirim');
    settings.set_string('brain', 'claude'); buf.text = '/eff'; press(ENTER); ok(buf.text === '/effort ' && tips().includes('/effort high'), 'pilihan effort'); await shot('13-effort', 300);
    buf.text = '/effort hi'; press(ENTER); await w.chat.done; ok(w.effort('claude') === 'high' && w.chat.brain.label.endsWith(' · high') && w._effort.state.unpack() === 'high' && buf.text === '', `effort tersimpan: ${w.chat.brain.label}`);
    ok(labels(w.chat.list).some(l => l.startsWith('Effort Claude: high')) && !w.chat.chat.messages.length, 'hasilnya tampil, tidak masuk percakapan'); ok(w.brain.effort.selected === 3, 'halaman Otak ikut');
    const [, act, to] = Gio.Action.parse_detailed_name('win.effort::'); ok(act === 'win.effort' && w.chat.brain.menu_model.get_n_items() === 2, 'menu effort'); w.win.lookup_action('effort').activate(to); ok(w.effort('claude') === '' && w.brain.effort.selected === 0, 'lewat menu'); w.brain.effort.selected = 5; ok(w.effort('claude') === 'max', 'lewat halaman Otak'); settings.reset('efforts');
    buf.text = '/status'; w.chat.send(); await w.chat.done; ok(labels(w.chat.list).some(l => l.includes('Memakai komputer:')), 'status'); buf.text = '/context'; w.chat.send(); await w.chat.done; ok(labels(w.chat.list).some(l => l.startsWith('Petunjuk dan ingatan:')), 'konteks');
    const claude = w.programs.claude; delete w.programs.claude; buf.text = '/usage'; w.chat.send(); await w.chat.done; w.programs.claude = claude; ok(labels(w.chat.list).some(l => l.includes('Veno hari ini')), 'pemakaian'); await shot('13-hasil', 300);
    buf.text = '/izin'; w.chat.send(); await w.chat.done; ok(w.stack.visible_child_name === 'access', 'membuka halaman'); w.go('chat'); buf.text = '/clear'; w.chat.send(); await w.chat.done; ok(w.chat.stack.visible_child_name === 'empty', 'percakapan baru'); buf.text = ''; settings.reset('brain');

    const send = t => { w.chat.text.buffer.text = t; w.chat.send(); };
    send('   '); ok(w.chat.stack.visible_child_name === 'empty', 'pesan kosong tidak dikirim');
    send('halo'); await wait(200);
    ok(w.chat.text.buffer.text === 'halo', 'pesan yang belum terkirim tidak hilang');
    ok(labels(w.chat.list).includes('halo') && labels(w.chat.list).includes('Belum ada otak yang dipilih.'), 'pesan dan kabarnya tampil');
    [...walk(w.chat.list)].find(x => x instanceof Gtk.Button && x.label === 'Pilih otak').emit('clicked');
    ok(w.stack.visible_child_name === 'brain', 'tombol membuka halaman otak');

    const {rows} = w.brain;
    ok(Object.values(rows).every(r => !r.radio.active), 'tidak ada yang terpilih diam-diam');
    rows.gpt.radio.active = true;
    ok(settings.get_string('brain') === 'gpt' && rows.gpt.row.expanded, 'memilih GPT membuka isiannya');
    ok(rows.gpt.state.label === 'Kunci API belum diisi', rows.gpt.state.label);
    rows.gpt.key.text = 'kunci-palsu'; rows.gpt.key.emit('apply'); await wait(50);
    ok(w.has.gpt && rows.gpt.key.text === '' && rows.gpt.state.label === 'Model belum dipilih', 'kunci tersimpan dan kolomnya dikosongkan');
    w.setModel('gpt', 'model-uji');
    ok(rows.gpt.state.label === 'Aktif' && w.chat.brain.label === 'GPT · model-uji', 'GPT lengkap');
    const pick = w.brain.pickModel(w.provider('claude')); await pick.ready;
    pick.search.text = 'claude-opus-5-6'; await wait(400);
    await shot('2-model');
    pick.list.get_first_child().emit('activated');
    ok(w.models.claude === 'claude-opus-5-6', 'nama model ditulis sendiri');
    await wait(300); await shot('2-otak');
    const own = w.brain.editCustom();
    own.name.text = 'Punyaku'; own.url.text = 'contoh.com'; own.ok.emit('clicked'); await own.done;
    ok(own.why.visible, 'alamat keliru ditolak');
    own.url.text = 'http://contoh.com/v1'; own.token.text = 'token-palsu'; own.ok.emit('clicked'); await own.done;
    ok(own.why.label.includes('disadap') && !w.customs.length, 'token tidak lewat http ke internet');
    await shot('2-kustom');
    own.url.text = 'https://veno.invalid/v1/chat/completions'; own.ok.emit('clicked'); await own.done;
    const mine = w.providers.at(-1);
    ok(mine.name === 'Punyaku' && mine.base === 'https://veno.invalid/v1' && await keyring.get(mine.id) === 'token-palsu' && !settings.get_string('customs').includes('token'), 'penyedia sendiri tersimpan, tokennya di keyring');
    ok(w.brain.rows[mine.id] && w.brain.rows.gpt.radio.active, 'daftar penyedia dibangun ulang');
    w.win.visible_dialog?.force_close(); await wait(300);
    w.chat.brain.activate_action('set.brain', new GLib.Variant('s', 'claude'));
    ok(w.brain.rows.claude.radio.active && !w.brain.rows.gpt.radio.active && w.chat.brain.label.startsWith('Claude'), 'menu obrolan dan halaman otak selaras');

    w.go('memory'); await shot('3-ingatan');
    ok(labels(w.memory.widget).includes('Lupakan semuanya'), 'tombol lupakan semuanya terbaca');
    const f = w.memory.open(); f.text.text = 'password: abc'; f.save.emit('clicked');
    ok(f.why.visible && store.items.length === 4, 'kata sandi ditolak');
    f.text.text = 'Dipanggil Fan & <kawan>'; f.save.emit('clicked'); await wait(400);
    ok(store.items.length === 5 && labels(w.memory.widget).includes('Dipanggil Fan & <kawan>'), 'ingatan baru tampil apa adanya');
    w.memory.search.text = 'kopi'; await wait(400);
    ok(!labels(w.memory.widget).includes('Dipanggil Fan & <kawan>') && labels(w.memory.widget).includes('Suka kopi tanpa gula'), 'pencarian');

    w.go('body'); settings.set_string('body-color', 'merah'); settings.set_double('body-size', 1.3); await shot('4-tubuh', 800);
    settings.reset('body-color'); settings.reset('body-size');
    w.go('interact'); await shot('5-interaksi');
    settings.set_strv('avoid-apps', ['Totem & <kawan>']); await wait(100);
    ok(labels(w.win).includes('Totem & <kawan>'), 'aplikasi yang tidak diganggu');
    settings.set_strv('always-run', ['/tmp/a\tnpm test && echo <b>']);
    w.go('access'); await shot('5-izin');
    ok(labels(w.win).includes('npm test && echo <b>'), 'perintah yang diizinkan tampil apa adanya');
    w.skills.data = {skills: [{id: 'surat', name: 'surat', about: 'Menulis surat'}, {id: 'alat:cek', name: 'cek', about: 'Memeriksa', plugin: 'alat', from: 'alat@x'}], plugins: [{id: 'alat@x', name: 'alat', about: 'Kumpulan <alat>', count: 1}]};
    w.go('ability'); await shot('5-kemampuan');
    ok(labels(w.win).includes('surat') && !labels(w.win).includes('alat:cek'), 'skill plugin tidak membanjiri daftar');
    [...walk(w.ability.widget)].find(x => x instanceof Adw.SwitchRow && x.title === 'alat').active = true;
    ok(settings.get_strv('plugins').join() === 'alat@x' && w.skills.active.length === 1, 'plugin dinyalakan');

    // Mode tugas dengan agent tiruan
    w.go('work'); await shot('6-tugas-mati');
    ok(!w.work.composer.visible, 'terkunci sejak awal');
    w.work.unlock.emit('clicked');
    ok(settings.get_boolean('allow-work') && w.work.composer.visible, 'dinyalakan');
    const folder = GLib.dir_make_tmp('veno-ui-XXXXXX');
    w.work.text.buffer.text = 'rapikan'; w.work.send();
    ok(!w.work.done && w.work.text.buffer.text === 'rapikan', 'perlu folder dulu');
    w.work.setFolder(GLib.get_home_dir()); ok(!w.work.chat.folder, 'folder rumah ditolak');
    w.work.setFolder(folder); w.work.text.buffer.text = 'rapikan';
    const real = w.agent.send, said = [];
    w.agent.send = async (c, text, ui, cancel) => {
        c.messages.push({role: 'user', text});
        ui.round(); ui.text('Kita lihat ', ''); ui.text('Kita lihat `isinya` dulu.');
        ui.usage({masuk: 12000, keluar: 340}); ui.begin('baca_berkas', 'Membaca a.txt'); ui.note('Membaca a.txt', {ok: true, text: '', name: 'baca_berkas'});
        said.push(await ui.approve({title: 'Jalankan perintah ini?', detail: 'npm test \u202e# aman', note: 'Memeriksa hasilnya. Di /tmp.', always: 'Selalu izinkan'}));
        ui.note('Menjalankan npm test', {ok: false, text: 'Kode keluar 1\ngagal', name: 'jalankan'});
        said.push(await ui.approve({title: 'Buat b.txt?', detail: 'isi'}));
        cancel.set_error_if_cancelled();
        return '';
    };
    w.work.send(); await wait(900);
    ok(w.work.card && w.work.busy.visible && w.tank._watcher.on && desktop.log.some(l => l.watch === true), 'menunggu persetujuan, Veno menonton');
    ok(labels(w.work.list).some(l => l === 'npm test \\u202e# aman'), 'karakter penyamar diperlihatkan');
    await shot('7-tugas', 5200);
    const spots = w.places().places, inwin = Object.values(spots).every(([x, y, l, t]) => x >= 0 && y >= 0 && x + l <= w.win.get_width() + 1 && y + t <= w.win.get_height() + 1);
    ok(['tulis', 'kirim', 'status', 'pesan', 'kartu'].every(k => spots[k]) && inwin && desktop.log.some(l => l.places), `letak widget untuk tubuhnya: ${JSON.stringify(spots)}`);
    const line = labels(w.work.under); ok(line.includes('Menunggu jawaban Anda…') && line.some(l => /^\(\d+ dtk · ↑ 12 rb ↓ 340 token · Esc/.test(l)), `baris status: ${line}`); ok(['pikir', 'jawab', 'baca', 'izin'].every(s => desktop.log.some(l => l.stage === s)), 'tubuhnya diberi tahu tahapnya');
    ok(['bosan', 'penasaran', 'menguap', 'gatal', 'waspada'].includes(w.tank.mood), `Veno menonton: ${w.tank.mood}`);
    w.work.card.yes.emit('clicked'); await wait(200);
    w.work.go.emit('clicked'); await w.work.done;
    ok(said.join() === 'yes,no' && !w.work.cancel && !w.work.busy.visible && !w.tank._watcher.on && labels(w.work.list).includes('Dihentikan.'), `tombol berhenti: ${said}`);
    ok(chats.list('work').length === 1, 'tugas tersimpan di riwayat');
    w.work.clear(); w.work.open(chats.list('work')[0].id); await wait(200);
    ok(labels(w.work.list).includes('rapikan'), 'riwayat dibuka lagi');

    const told = [], toast = w.toast; w.toast = (...a) => { told.push(a[0]); toast.apply(w, a); };
    // Kartu rencana, arahan di tengah tugas, dan notifikasi yang jujur
    const news = [], tell = w._notify; w._notify = (...x) => news.push(x[0]);
    let let_go = null;
    w.agent.send = async (c, text, ui) => {
        c.messages.push({role: 'user', text}); w.agent.live.set(c.id, []);
        ui.round(); ui.plan([{isi: 'Baca <a>', status: 'jalan', bukti: ''}, {isi: 'Ubah a', status: 'belum', bukti: ''}]);
        await new Promise(r => { let_go = r; });
        ui.plan([{isi: 'Baca <a>', status: 'selesai', bukti: '3 baris'}, {isi: 'Ubah a', status: 'batal', bukti: 'tidak perlu'}]);
        ui.left(w.agent.live.get(c.id).map(q => q.text)); w.agent.live.delete(c.id);
        Object.assign(c, {state: 'sebagian', last: {rounds: 3, use: {masuk: 1200, keluar: 30}}});
        return 'Sebagian saja.';
    };
    w.work.clear(); w.work.text.buffer.text = 'rencanakan'; w.work.send(); await wait(200);
    ok(labels(w.work.list).includes('Rencana, 0 dari 2 selesai') && w.work.go.tooltip_text.startsWith('Berhenti'), 'kartu rencana');
    w.work.text.buffer.text = 'jangan ubah b'; ok(w.work.go.tooltip_text.startsWith('Sampaikan'), 'tombolnya menyampaikan arahan');
    w.work.go.emit('clicked'); await wait(100);
    ok(w.work.cancel && !w.work.cancel.is_cancelled() && labels(w.work.list).includes('jangan ubah b') && w.work.text.buffer.text === '', 'arahan terkirim tanpa menghentikan tugas');
    let_go(); await w.work.done; await shot('7-rencana');
    ok(labels(w.work.list).includes('Rencana, 1 dari 2 selesai') && labels(w.work.list).includes('Baca <a>') && labels(w.work.list).includes('3 putaran, 1,2 rb token masuk, 30 keluar'), 'kartunya diperbarui di tempat');
    ok(w.work.text.buffer.text === 'jangan ubah b' && news.join() === 'Tugasnya belum tuntas', `kabar: ${news}`);
    const cut = {id: 'putus', mode: 'work', folder, title: 'Tugas putus', at: 1, state: 'berjalan', messages: [{role: 'user', text: 'Tugas putus'}, {role: 'user', auto: true, text: 'rahasia dapur'}]};
    chats.save(cut, false); told.length = 0; w._cut(); w._cut();
    ok(told.join() === 'Terputus tadi: Tugas putus' && cut.state === 'terputus' && cut.at === 1, `ditawarkan sekali: ${told}`);
    w.work.text.buffer.text = ''; w.work.open('putus'); await wait(200);
    ok([...walk(w.work.list)].some(x => x instanceof Gtk.Button && x.label === 'Lanjutkan') && !labels(w.work.list).includes('rahasia dapur'), 'tombol lanjutkan');
    chats.remove('putus'); w._notify = tell;

    // Kartu perubahan, kembalikan semua, dan lampiran
    const jejak = {dari: 'a', ke: 'b'}, back2 = [], rewind = w.agent.rewind; told.length = 0; let sent = null;
    w.agent.rewind = async (_c, s) => { back2.push(s); return {balik: ['src/a <b>.js'], sisa: ['c.js']}; };
    w.agent.send = async (c, text, ui, _x, more) => { sent = {text, more}; c.messages.push({role: 'user', text, tampil: more.show}); c.jejak = [jejak]; ui.changes({...jejak, lebih: 2, berkas: [{nama: 'src/a <b>.js', jenis: 'ubah', tambah: 1, kurang: 1, beda: '@@ -1 +1 @@\n-lama <i>\n+baru & \u202e'}, {nama: 'z.txt', jenis: 'baru', tambah: 1, kurang: 0, beda: '@@ -0,0 +1 @@\n+z'}]}); return 'Beres.'; };
    const pdir = GLib.dir_make_tmp('veno-lampir-XXXXXX'); GLib.file_set_contents(`${pdir}/catat.md`, 'isi rahasia panjang'); const px = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, 40, 40); px.fill(0xff0000ff); px.savev(`${pdir}/merah.png`, 'png', [], []);
    w.work.clear(); await w.work.attach([`${pdir}/catat.md`, `${pdir}/merah.png`, `${pdir}/tidak-ada`]); ok(w.work.items.length === 2 && w.work.shelf.visible && w.work.go.sensitive && told[0].includes('tidak-ada'), 'dua lampiran, yang gagal diberitahukan'); await shot('15-lampiran');
    w.work.text.buffer.text = 'lihat ini'; w.work.send(); await w.work.done; ok(!w.work.items.length && !w.work.shelf.visible && sent.more.images.length === 1 && sent.text.includes('isi rahasia panjang'), 'lampiran ikut terkirim'); ok(labels(w.work.list).some(l => l === 'lihat ini\n\nLampiran: catat.md, merah.png') && !labels(w.work.list).some(l => l.includes('isi rahasia panjang')), 'yang tampil hanya namanya');
    ok(labels(w.work.list).includes('4 berkas berubah, +2 −1'), `kartu perubahan: ${labels(w.work.list).join(' | ')}`); const ex = [...walk(w.work.list)].find(x => x instanceof Gtk.Expander); ex.expanded = true; await shot('15-perubahan', 700); ok(labels(w.work.list).some(l => l.includes('−lama') || l.includes('-lama &lt;i&gt;')), 'isinya tampil apa adanya');
    [...walk(w.work.list)].find(x => x instanceof Gtk.Button && x.label === 'Kembalikan semua').emit('clicked'); await wait(100); ok(back2.length === 1 && back2[0] === jejak && told.at(-1).includes('c.js'), 'dikembalikan, yang tertinggal disebut'); w.agent.rewind = rewind; for (const f of ['catat.md', 'merah.png']) GLib.unlink(`${pdir}/${f}`); GLib.rmdir(pdir);
    w.work.text.buffer.text = '/model model-besar'; w.work.send(); await wait(50); ok(w.heavy(w.active.id) === 'model-besar' && w.models[w.active.id] !== 'model-besar' && w.work.brain.label.includes('model-besar') && !w.chat.brain.label.includes('model-besar'), 'model tugas terpisah'); settings.reset('work-models');

    // Tombol Urungkan: berhasil sekali, dan alasan kegagalannya diberitahukan
    const undone = []; told.length = 0;
    w.agent.send = async (c, text, ui) => { c.messages.push({role: 'user', text}); ui.note('Menulis a.txt', {ok: true, text: '', name: 'tulis_berkas', undo: () => undone.push(1)}); ui.note('Menulis b.txt', {ok: true, text: '', name: 'tulis_berkas', undo: () => { throw new Error('Berkasnya sudah berubah lagi'); }}); return ''; };
    w.work.clear(); w.work.text.buffer.text = 'tulis'; w.work.send(); await w.work.done;
    const back = [...walk(w.work.list)].filter(x => x instanceof Gtk.Button && x.label === 'Urungkan');
    for (const b of back) b.emit('clicked');
    ok(back.length === 2 && undone.length === 1 && !back[0].sensitive && told.join() === 'Sudah diurungkan.,Berkasnya sudah berubah lagi', `urungkan: ${told}`);

    // Beberapa tugas sekaligus: daftar statusnya, izin di tugas yang tidak dibuka, batasnya, dan salinan folder
    const button = (root, label) => [...walk(root)].find(x => x instanceof Gtk.Button && x.label === label), gates = {}, busy = w.agent.busy, separate = w.agent.separate, merge = w.agent.merge, leave = w.agent.leave; told.length = 0;
    w.agent.send = async (c, text, ui, cancel) => {
        c.messages.push({role: 'user', text}); ui.round();
        if (text.includes('izin')) { ui.text('Perlu izin dulu.'); await ui.approve({title: `Kirim cabang ${text}?`, tetap: true}); }
        await new Promise(r => { gates[text] = r; cancel.connect(() => r()); }); cancel.set_error_if_cancelled();
        ui.note(`Beres ${text}`, {ok: true, text: ''}); Object.assign(c, {state: 'selesai', last: {rounds: 1, use: {}}}); return 'Beres.';
    };
    w.agent.busy = c => w.work.threads.running.some(t => t.chat !== c && t.chat.folder === c.folder); w.agent.separate = async c => { c.salinan = {asal: c.folder, folder: pages2, langkah: []}; c.folder = pages2; };
    const pages2 = GLib.dir_make_tmp('veno-salinan-XXXXXX'), begin = text => { w.work.clear(); w.work.text.buffer.text = text; w.work.send(); return w.work.now; };
    const one = begin('Perbaiki halaman masuk'); await wait(100); ok(!w.work.threads.strip.visible, 'satu tugas tidak butuh daftar'); const two = begin('Kirim perbaikan, perlu izin'); await wait(150); const three = begin('Tulis dokumentasi'); await wait(150);
    ok(w.work.threads.running.length === 3 && w.work.shown === three && labels(w.work.threads.strip).join().includes('Menunggu izin') && labels(w.work.threads.strip).filter(l => l.startsWith('Berjalan')).length === 2, `tiga berjalan: ${labels(w.work.threads.strip)}`); ok(!labels(w.work.list).some(l => l.includes('Perlu izin dulu')) && three.chat.salinan && !one.chat.salinan && w.work.where.label.endsWith('(salinan)'), 'kabarnya tidak tercampur, dan yang sefolder memakai salinan');
    ok(told.some(t => t.startsWith('Yang tadi diteruskan')), 'diberitahukan'); await shot('16-tugas-sekaligus', 700); w.work.clear(); w.work.text.buffer.text = 'keempat'; w.work.send(); ok(told.at(-1).startsWith('Paling banyak 3') && w.work.text.buffer.text === 'keempat', 'tidak lebih dari tiga'); w.work.text.buffer.text = '';
    w.work.show(two); await wait(100); ok(two.card && labels(w.work.list).some(l => l.includes('tidak bisa dibatalkan')) && w.work.threads.all.length === 3, 'yang tak bisa dibatalkan ditandai sejak kartu izinnya'); await shot('16-izin-tetap', 500); two.card.yes.emit('clicked'); await wait(100); w.work.show(three); gates['Perbaiki halaman masuk'](); await one.done; ok(told.at(-1).startsWith('Selesai: Perbaiki') && labels(one.list).length === 0 && w.work.cancel && w.tank._watcher.on, 'tugas di belakang selesai tanpa mengganggu yang dibuka');
    w.work.go.emit('clicked'); await three.done; ok(two.cancel && !three.cancel && button(w.work.list, 'Gabungkan'), 'berhenti hanya untuk yang dibuka'); await shot('16-salinan', 500);
    w.agent.merge = async c => ({masuk: ['a.js'], tabrak: ['b.js'], sisa: []}); button(w.work.list, 'Gabungkan').emit('clicked'); await wait(100); ok(labels(w.work.list).some(l => l.startsWith('Bertabrakan')) && button(w.work.list, 'Minta Veno menyelesaikan') && button(w.work.list, 'Gabungkan').sensitive, 'tabrakan diserahkan ke pengguna'); w.agent.merge = async c => { c.folder = c.salinan.asal; delete c.salinan; return {masuk: ['b.js'], tabrak: [], sisa: []}; }; button(w.work.list, 'Gabungkan').emit('clicked'); await wait(100); ok(!button(w.work.list, 'Gabungkan') && !w.work.where.label.includes('salinan'), 'setelah digabungkan kembali ke folder aslinya');
    gates['Kirim perbaikan, perlu izin'](); await two.done; ok(!w.tank._watcher.on && labels(w.work.threads.strip).filter(l => l.startsWith('Selesai')).length === 2, 'semuanya berhenti'); w.work.forget(one.chat.id); ok(!w.work.threads.find(one.chat.id), 'yang dihapus hilang dari daftar'); w.work.open(two.chat.id); ok(w.work.shown === two, 'riwayat membuka yang masih ada'); w.work.threads.all = [two]; w.work._strip(); GLib.rmdir(pages2);
    Object.assign(w.agent, {busy, separate, merge, leave});
    // Undo bertahap, bentrokan, redo, tawaran model, dan pelajaran
    const steps = [{dari: '1', ke: '2', at: 1, teks: 'pesan satu'}, {dari: '2', ke: '3', at: 2, teks: 'pesan dua'}], back3 = [], redo = w.agent.redo; told.length = 0;
    w.agent.rewind = async (_c, s, how) => { back3.push([s, how]); return how.paksa ? {balik: how.paksa, sisa: [], bentrok: []} : {balik: how.hanya ?? [], sisa: [], bentrok: how.hanya ? [] : [{nama: 'a.js', beda: '@@ -1 +1 @@\n-punya Anda\n+versi lama'}]}; }; w.agent.redo = async () => ({balik: ['a.js'], sisa: [], bentrok: []});
    w.agent.send = async (c, text, ui) => { c.messages.push({role: 'user', text}); c.jejak = [steps[0]]; ui.changes({...steps[0], lebih: 0, berkas: [{nama: 'a.js', jenis: 'ubah', tambah: 1, kurang: 1, beda: '@@ -1 +1 @@\n-x\n+y'}], tetap: ['Mengirim commit ke origin']}); c.jejak = [...steps]; ui.learned({id: 'p1', teks: 'Uji dengan make uji'}); Object.assign(c, {state: 'sebagian', last: {rounds: 2, use: {}, macet: true}}); return 'Belum.'; };
    settings.set_string('brain', 'claude'); w.setModel('claude', 'haiku'); w.work.clear(); w.work.text.buffer.text = 'ubah a'; w.work.send(); await w.work.done; ok(labels(w.work.list).some(l => l.startsWith('Tidak ikut kembali: Mengirim commit')), 'yang tidak ikut kembali disebut'); const exp = [...walk(w.work.list)].find(x => x instanceof Gtk.Expander); exp.expanded = true; await wait(300); button(w.work.list, 'Kembalikan berkas ini').emit('clicked'); await wait(50); ok(back3.at(-1)[1].hanya.join() === 'a.js', 'satu berkas');
    button(w.work.list, 'Kembalikan semua').emit('clicked'); await shot('17-sejauh-mana', 500); w.work.ask.emit('response', 'all'); w.work.ask.force_close(); await wait(100); ok(back3.at(-1)[0] === steps[0] && back3.at(-1)[1].sampai === true && w.work.ask.heading.includes('berubah lagi'), 'semua sejak pesan ini, dan yang bentrok ditanyakan'); await shot('17-bentrok', 500); const box2 = [...walk(w.work.ask.extra_child)].find(x => x instanceof Gtk.CheckButton); ok(!w.work.ask.get_response_enabled('yes'), 'tidak ada yang dicentang sejak awal'); box2.active = true; w.work.ask.emit('response', 'yes'); w.work.ask.force_close(); await wait(100); ok(back3.at(-1)[1].paksa.join() === 'a.js', 'hanya yang dipilih yang ditimpa');
    const cmd2 = async t => { w.work.text.buffer.text = t; w.work.send(); await w.work.done; }; w.work.text.buffer.text = '/undo '; ok(w.work.found.length === 2 && w.work.found[0].about.includes('pesan dua'), 'pilihan pesannya'); await cmd2('/undo 2'); ok(back3.at(-1)[0] === steps[0] && back3.at(-1)[1].sampai, '/undo 2'); w.work.ask.force_close(); await cmd2('/undo 9'); ok(told.at(-1).includes('1 sampai 2'), '/undo di luar jangkauan'); await cmd2('/redo'); ok(told.at(-1).startsWith('Pengembaliannya dibatalkan'), '/redo');
    let picked = null; const more2 = button(w.work.list, 'Lanjutkan dengan Claude Code sonnet') ?? [...walk(w.work.list)].find(x => x instanceof Gtk.Button && x.label?.startsWith('Lanjutkan dengan')); ok(more2?.label.endsWith('sonnet') && labels(w.work.list).some(l => l === 'Dipelajari untuk proyek ini: Uji dengan make uji'), 'model lain hanya ditawarkan'); await shot('17-macet', 400); w.agent.send = async (c, text, _u, _c, m) => { picked = m.pick; c.messages.push({role: 'user', text}); return 'Ya.'; }; w.work.text.buffer.text = 'draf saya'; more2.emit('clicked'); await w.work.done; ok(picked.model === 'sonnet' && w.models.claude === 'haiku' && w.work.text.buffer.text === 'draf saya', 'hanya satu pesan, dan yang sedang diketik tetap ada'); w.work.text.buffer.text = '';
    w.lessons.add('Jalankan make uji di folder inti sebelum mengubah berkas', '/p/toko', 'koreksi'); w.go('memory'); ok(w.memory.taughtRows.length === 1, 'pelajaran terlihat'); w.memory.widget.scroll_to_top?.(); await shot('18-pelajaran', 500); [...walk(w.memory.taughtRows[0])].find(x => x instanceof Gtk.Button).emit('clicked'); ok(!w.lessons.items.length && !w.memory.taughtRows.length, 'dan bisa dibuang'); w.go('work'); Object.assign(w.agent, {rewind, redo}); settings.reset('models'); w.work.clear();
    w.toast = toast;
    w.agent.send = real; GLib.rmdir(folder);

    w.go('chat'); w.chat.clear(); demoChat(w); await shot('6-obrolan', 1500);
    for (let i = 0; i < 12; i++) w.chat.say(i % 2 ? 'veno' : 'anda', `Pesan panjang nomor ${i}. `.repeat(8));
    await wait(500);
    const a = w.chat.scroll.vadjustment;
    ok(a.upper > a.page_size && a.value + a.page_size >= a.upper - 2, 'tergulir ke pesan terbaru');
    const under = () => { const [, b] = w.chat.list.get_last_child().compute_bounds(w.chat.scroll); return b.get_y() + b.get_height() - w.chat.scroll.get_height(); };
    for (let i = 0; i < 30 && under() > 0; i++) await wait(100); // laptop yang sibuk telat menggambar; yang dicari: tidak pernah tergambar sampai digulir
    ok(under() <= 0, 'pesan terbaru benar-benar tergambar, bukan hanya nilainya');
    a.value = 0; await wait(200); w.chat.say('veno', 'Kabar baru. '.repeat(20)); await wait(300); ok(a.value === 0 && under() > 0, 'yang sedang membaca ke atas tidak ditarik');
    w.chat.toBottom(); w.chat.say('anda', 'Pesan saya. '.repeat(20)); await wait(300); ok(under() <= 0, 'pesan sendiri langsung terlihat');
    w.win.set_default_size(380, 700); await shot('8-sempit', 900);
    ok(w.split.collapsed, 'menyempit menjadi satu kolom');
    w.split.show_content = false; await shot('8-menu', 900);
    w.win.set_default_size(980, 700); w.split.show_content = true; w.chat.clear(); demoChat(w); await shot('9-obrolan', 1500);
    let ticks = 0; const step = w.tank._step.bind(w.tank); w.tank._step = (...x) => { ticks++; step(...x); };
    const t0 = GLib.get_monotonic_time(); for (let i = 0; i < 100; i++) step(.04);
    print(`satu langkah tubuh: ${((GLib.get_monotonic_time() - t0) / 1e5).toFixed(1)} ms`);
    w.win.visible = false; await wait(100); ticks = 0; await wait(400);
    ok(ticks === 0, 'Veno berhenti saat jendela tersembunyi');
}
// Halaman Sambungan dan Aktivitas, serta pengaturan yang menyertainya.
async function pages({w, settings, keyring, activity, shot}) {
    settings.set_string('brain', 'claude'); w.setModel('claude', 'claude-opus-5-6');
    // Kebutuhan dan bantuan
    w.go('needs'); await w.needs.ready; ok(w.needs.rows.length > 8 && w.needs.rows.some(r => r.title === 'Firefox'), 'daftar kebutuhan'); await shot('14-kebutuhan');
    w.needs.show(assess({...await gather(w), firefox: false, bwrap: false, os: {ID: 'fedora'}, desktop: 'KDE', shell: ''})); const kurang = w.needs.rows.find(r => r.title === 'Desktop GNOME'); kurang.expanded = true; ok(w.needs.sum.title.includes('belum terpenuhi'), 'kekurangannya diringkas'); await shot('14-kurang');
    const h = w.help(); ok(w.help() === h, 'bantuan hanya satu'); await shot('14-bantuan'); h.close(); await wait(300); ok(!w._aid, 'bantuan ditutup');
    // Sambungan
    w.go('link'); await shot('10-sambungan-kosong');
    let e = w.link.editServer(); e.name.text = 'Jam'; e.at.text = 'program-yang-tidak-ada --x'; e.ok.emit('clicked'); await e.done; ok(e.why.label.includes('tidak ada di komputer'), 'program keliru ditolak');
    e.at.text = 'http://contoh.com/mcp'; e.ok.emit('clicked'); await e.done; ok(e.why.label.includes('https://') && settings.get_string('mcp') === '[]', 'http ditolak');
    e.at.text = "cat 'a b'"; e.token.text = 'token-palsu'; e.ok.emit('clicked'); await e.done; ok(e.why.label.includes('variabel'), 'token perlu nama variabel');
    e.secret.text = 'JAM_TOKEN'; e.ok.emit('clicked'); await e.done; await wait(300);
    const srv = JSON.parse(settings.get_string('mcp'))[0]; ok(srv.command.join('|') === 'cat|a b' && await keyring.get(srv.id) === 'token-palsu' && !settings.get_string('mcp').includes('token-palsu') && w.links.servers.size === 1, 'server tersimpan, tokennya di keyring');
    e = w.link.editServer(srv); ok(e.at.text === "cat 'a b'", 'perintahnya tampil utuh'); e.close();
    e = w.link.editApi(); e.name.text = 'Kedai <&>'; e.at.text = 'https://api.contoh.com/v1/'; e.token.text = 'kunci'; e.ok.emit('clicked'); await e.done; await wait(300);
    // Impor dari Claude Code: dipilih satu, langsung terbuka.
    const claude = GLib.dir_make_tmp('veno-claude-XXXXXX'); GLib.mkdir_with_parents(`${claude}/-x`, 0o755);
    GLib.file_set_contents(`${claude}/-x/s1.jsonl`, ['user', 'assistant'].map((role, i) => JSON.stringify({type: role, uuid: `${i}`, cwd: '/tidak/ada', message: {role, content: [{type: 'text', text: ['Tanya <b>lama</b> & baru', 'Jawaban lama'][i]}]}})).join('\n'));
    const im = importer(w, claude); await im.ready; await shot('impor'); ok(im.ok.sensitive && labels(im.hold).includes('Tanya <b>lama</b> & baru'), 'daftar percakapan Claude Code');
    im.search.text = 'zzz'; im.search.emit('search-changed'); ok(!im.ok.sensitive && im.status.label.includes('Tidak ada'), 'saringan kosong'); im.search.text = ''; im.search.emit('search-changed');
    [...walk(im.hold)].find(x => x instanceof Adw.ActionRow).emit('activated'); await im.done; ok(w.stack.visible_child_name === 'chat' && w.chat.chat.id === 'cc-s1' && labels(w.chat.widget).some(l => l.includes('Jawaban lama')), 'terbuka setelah diimpor');
    w.go('link'); GLib.spawn_command_line_sync(`rm -r -- ${claude}`);
    const api = JSON.parse(settings.get_string('apis'))[0]; e = w.link.editApi(api); e.at.text = 'https://lain.com'; e.ok.emit('clicked'); await e.done; ok(e.why.label.includes('isi lagi kuncinya'), 'kunci lama tidak ikut ke alamat baru'); e.close();
    settings.set_strv('link-trust', [`${srv.id}/waktu#abcdefabcdef`, `${api.id} GET https://api.contoh.com/v1`]); await wait(400); await shot('10-sambungan');
    ok(labels(w.link.widget).includes('Kedai <&>') && labels(w.link.widget).includes('waktu') && labels(w.link.widget).includes('Membaca data'), `sambungan tampil: ${labels(w.link.widget)}`);
    await w.link._drop('mcp', w.link._servers, srv); ok(!w.links.servers.size && !await keyring.has(srv.id) && settings.get_strv('link-trust').length === 1, 'dihapus beserta token dan izinnya');

    // Aktivitas
    const day = d => new Date(Date.now() - d * 864e5).toISOString();
    for (let i = 1; i < 4; i++) activity.kept.push({waktu: day(i), tahap: 'selesai', alat: 'klik', sasaran: 'tombol di <b>Peta</b>', hasil: 'gagal', sebab: 'waktu habis'});
    w.go('care'); await w.care.ready; await shot('11-aktivitas', 700);
    ok(labels(w.care.widget).includes('klik: waktu habis') && labels(w.care.widget).some(l => l.includes('<b>Peta</b>')) && labels(w.care.widget).includes('Otak'), 'keadaan, masalah, dan log tampil');
    const fault = [...walk(w.care.trouble)].find(x => x instanceof Adw.ExpanderRow); fault.expanded = true; await wait(400); await shot('11b-masalah', 700);
    ok(labels(fault).includes('Artinya') && labels(fault).filter(l => l === 'tombol di <b>Peta</b>').length === 3, `rincian masalahnya terbuka: ${labels(fault)}`);
    const inside = () => labels(w.care.mends.dialog); w.mend.emit('clicked'); await wait(400); await shot('11c-perbaikan', 700);
    ok(w.mend.tooltip_text === '1 masalah bisa diperbaiki' && inside().includes('klik: waktu habis') && !inside().includes('Sedang diperbaiki'), `popup perbaikan: ${inside()}`);
    w.care.shop = {title: 'klik: <b>', done: false}; w.care._mends(); await wait(100); ok(inside().includes('klik: <b>') && inside().includes('Lihat'), 'yang sedang dikerjakan tampil');
    w.care.shop.done = true; w.care._mends(); await wait(100); await shot('11d-siap', 700); ok(inside().includes('Periksa') && labels(w.mend).includes('Siap'), 'menunggu keputusan');
    w.care.shop = null; w.wants.add({alat: 'potret <halaman>', guna: 'Memotret halaman web seutuhnya.', kurang: 'Harus menggulir satu per satu.'}); await wait(200); await shot('11e-alat-kurang', 700);
    ok(inside().includes('potret <halaman>') && inside().includes('Tambahkan') && w.mend.tooltip_text === '2 masalah bisa diperbaiki', `alat yang kurang tampil: ${inside()}`);
    const fixing = w.care.fix; let asked = null; w.care.fix = async p => { asked = p; }; [...walk(w.care.mends.lacks)].find(x => x instanceof Gtk.Button && x.label === 'Tambahkan').emit('clicked'); w.care.fix = fixing;
    ok(asked?.ingin && asked.keluhan.includes('potret <halaman>'), 'menjadi permintaan perbaikan'); await wait(300); w.care.showMends(); await wait(200);
    [...walk(w.care.mends.lacks)].find(x => x instanceof Gtk.Button && x.label === 'Abaikan').emit('clicked'); await wait(100); ok(!inside().includes('potret <halaman>') && !w.care.lacks.visible, 'diabaikan');
    w.care.mends.close(); await wait(300); ok(!w.care.mends, 'popup ditutup');
    w.care.search.text = 'tidak-ada-ini'; await wait(400); ok(labels(w.care.widget).includes('Tidak ada yang cocok'), 'log disaring'); w.care.search.text = '';
    [...walk(w.care.trouble)].find(x => x instanceof Gtk.Button && x.label === 'Abaikan').emit('clicked'); await wait(100); ok(!labels(w.care.trouble).includes('klik: waktu habis'), 'diabaikan');
    const pl = w.care.editPlan(); pl.isi.text = 'Cek cuaca'; pl.jam.text = 'nanti'; pl.ok.emit('clicked'); ok(pl.why.visible, 'jam keliru'); pl.jam.text = '06:15'; pl.ulang.selected = 1; pl.ok.emit('clicked'); await wait(300);
    ok(w.schedule.items.length === 1 && labels(w.care.plans).includes('Cek cuaca'), 'jadwal tampil');
    await w.care.fix({alat: 'klik', kali: 3, sebab: 'lain', akhir: day(1), key: 'klik|lain'}); ok(!w.care.shop, 'tanpa folder kode tidak ada yang dimulai');
    // Otak yang tidak tersambung: servernya diperiksa dulu, dan perbaikan kode baru dimulai bila pengguna tetap memintanya.
    const said = [], work0 = settings.get_boolean('allow-work'), cutOff = {alat: 'menyelesaikan tugas', kali: 3, sebab: 'tidak tersambung', akhir: day(1), key: 'x', daftar: [{tahap: 'tugas', model: 'uji m'}]}, door = new Gio.SocketListener(), port = door.add_any_inet_port(null);
    settings.set_boolean('allow-work', true); w.toast = (...a) => said.push(a); w.provider = () => ({id: 'uji', name: 'Uji', base: `http://localhost:${port}/v1`});
    await w.care.fix(cutOff); door.close(); await w.care.fix(cutOff);
    ok(said.length === 2 && said[0][0].includes('sudah menjawab') && said[1][0].includes('tidak menjawab') && !w.care.shop, `server diperiksa dulu: ${said.map(a => a[0]).join(' | ')}`);
    said[1][2](); await w.care.fixing; ok(said.length === 3 && said[2][1] === 'Pilih folder', 'tetap bisa dilanjutkan'); delete w.toast; delete w.provider; settings.set_boolean('allow-work', work0);

    // Telegram
    w.go('link'); ok(w.link.telegram.row.title === 'Sambungkan bot Telegram' && !w.link.telegram.on.visible, 'belum tersambung'); const tg = pair(w); tg.token.text = 'ngawur'; tg.ok.emit('clicked'); await tg.done; ok(tg.why.visible && tg.why.label.includes('BotFather'), 'token keliru ditolak'); await shot('16-telegram'); tg.close(); await wait(300);
    settings.set_string('telegram', JSON.stringify({id: 5, name: 'Uji <b>', bot: 'veno_bot', on: false})); await wait(100); ok(w.link.telegram.row.title === '@veno_bot dengan Uji <b>' && w.link.telegram.may.visible && !w.link.telegram.may.active, 'terpasang; persetujuan dari ponsel mati sejak awal'); await shot('16-tersambung'); settings.reset('telegram');

    // Folder dokumen, otak cadangan, dan model hemat
    w.go('memory'); w.memory.addFolder(GLib.get_home_dir()); ok(!settings.get_strv('doc-folders').length, 'folder rumah tidak diindeks');
    const shelf = GLib.dir_make_tmp('veno-dok-XXXXXX'); w.memory.addFolder(shelf); await wait(300); ok(labels(w.memory.widget).includes(shelf), 'folder dokumen tampil'); settings.set_strv('doc-folders', []); GLib.rmdir(shelf);
    w.brain.spare.selected = w.brain.spareIds.indexOf('gemini'); ok(settings.get_string('backup-brain') === 'gemini', 'cadangan dipilih'); w.refresh(); ok(settings.get_string('backup-brain') === 'gemini' && w.brain.spare.selected === w.brain.spareIds.indexOf('gemini'), 'dan tidak terhapus saat halaman disegarkan');
    const lm = w.brain.pickModel(w.active, 'light'); await lm.ready; await wait(300); lm.list.get_row_at_index(1).emit('activated'); ok(w.light('claude') === 'opus' && w.models.claude === 'claude-opus-5-6', 'model hemat terpisah dari model utama'); w.setLight('claude', ''); ok(w.light('claude') === '', 'dikembalikan');
    w.go('brain'); await shot('12-otak', 700);
    // Suara dari fish.audio: dipasang lewat dialog, kuncinya ke keyring, tanpa menghubungi siapa pun di tes ini
    w.go('interact'); const v = w.voices, vid = '933563129e564b19a115bedd57b7406a'; w.mute = true; await shot('17-suara', 400);
    ok(!v.test.visible && !v.paid.visible, 'belum ada suara'); v.row.emit('activated'); v.sheet.ok.emit('clicked'); await v.sheet.done; ok(v.sheet.why.visible && !settings.get_string('voice-id'), 'alamat kosong ditolak');
    v.sheet.voice.text = `https://fish.audio/m/${vid}`; v.sheet.ok.emit('clicked'); await v.sheet.done; ok(v.sheet.why.label.includes('Kunci'), 'kuncinya wajib'); await shot('17-suara-pasang', 400); v.sheet.close();
    await keyring.save('fish-audio', 'rahasia'); settings.set_string('voice-id', vid); ok(v.test.visible && v.paid.visible && !v.paid.active, 'terpasang, dengan model gratis'); await shot('17-suara-terpasang', 400); settings.reset('voice-id'); await keyring.forget('fish-audio');
    // Panggilan suara: tandanya, perintahnya, dan tidak menumpuk
    const calls = w.calls; ok(!calls.mark.visible && !settings.get_boolean('listen'), 'mikrofon mati sejak awal'); calls.ears.on.siap(); ok(calls.mark.visible, 'tanda mikrofon terbuka'); calls.ears.on.bangun(); ok(calls.state === 'dengar' && calls.mark.has_css_class('error'), 'tanda sedang mendengar'); await shot('17-dengar', 300);
    const was = w.chat.send; let got = null; w.chat.send = a => { got = a; }; calls.ears.on.teks('buka peramban'); w.chat.send = was; ok(got?.said === 'buka peramban' && got.spoken && calls.state === 'siap', 'ucapan dikirim sebagai ucapan'); calls.stop(); ok(!calls.mark.visible, 'tandanya hilang');
}
// Tombol lampiran, tombol suara, tombol di bawah pesan, dan perbincangan. Mikrofon, suara, dan otaknya tiruan.
async function talks({w, settings, chats, desktop, shot}) {
    const base = GLib.dir_make_tmp('veno-suara-ui-XXXXXX'), one = `${base}/dapur`, page = w.chat; GLib.mkdir(one, 0o755);
    settings.set_string('brain', 'claude'); w.go('chat'); await wait(200);
    // A. Lampiran
    page.clip.popup(); await shot('21-lampiran', 400, page.clip.popover); ok(Object.keys(page.clip.kinds).join() === 'gambar,dokumen' && labels(page.clip.popover).includes('Dokumen'), 'pilihan lampiran');
    let kind = null; const pick = page.pickFiles; page.pickFiles = k => { kind = k; }; page.clip.kinds.dokumen.emit('clicked'); await wait(200); page.pickFiles = pick; ok(kind === 'dokumen' && !page.clip.popover.visible, 'jenisnya dipilih, popupnya tertutup');
    // B. Dua sakelar
    page.voice.popup(); await shot('21-suara', 400, page.voice.popover); const {speaks, hears} = page.voice; ok(!speaks.active && !hears.active && !page.voice.has_css_class('nyala'), 'keduanya mati sejak awal');
    speaks.active = true; ok(settings.get_boolean('speak') && w.work.voice.speaks.active && page.voice.tooltip_text === 'Suara: Veno berbicara', 'sakelar berbicara');
    const ears = {alive: true, opened: [], start() {}, stop() { this.alive = false; }, open(s) { this.opened.push(s); }, close() { this.opened.push(0); }, on: w.calls.ears.on}, calls = w.calls, said = []; calls.ears = ears;
    settings.set_boolean('listen', true); ears.alive = true; ok(calls.talks && page.voice.hint.label.startsWith('Berbincang') && page.voice.tooltip_text === 'Suara: berbincang', 'keduanya menyala: berbincang'); await shot('21-berbincang', 300, page.voice.popover); page.voice.popdown();
    let loud = false; calls.noisy = async () => loud; calls.voice = async t => { said.push(t); }; settings.set_string('language', 'id');
    const until = async (f, m) => { for (let i = 0; i < 60 && !f(); i++) await wait(50); ok(f(), `${m}: ${said.join(' / ')} | ${ears.opened}`); };
    // Otak tiruan yang memakai riwayat seperti aslinya
    const asked = [], old = w.agent.send; let plan = null, n = 0;
    w.agent.send = async (c, text, ui, cancel, o) => {
        const m = {role: 'user', text, giliran: `g${++n}`, ...o.spoken ? {lisan: true} : {}, ...o.show ? {tampil: o.show} : {}}; asked.push({text, images: o.images.length, spoken: o.spoken, c}); c.run = m.giliran; c.messages.push(m); o.sent(m); ui.saved();
        const r = await plan?.(ui, c, cancel, m);
        if (r === 'gagal') { c.messages.pop(); throw new Error('Penyedianya mati.'); }
        const answer = r ?? `Jawaban ${n}`; ui.round(); ui.text(answer); c.messages.push({role: 'assistant', text: answer, calls: []}); c.state = 'selesai'; c.last = {rounds: 1}; return answer;
    };
    const boxes = (who, p = page) => [...walk(p.shown.list)].filter(x => x.who === who), texts = () => page.chat.messages.map(m => m.text).join('|'), send = async t => { page.text.buffer.text = t; page.send(); await page.done; };
    settings.set_boolean('listen', false); settings.set_boolean('speak', false);
    // C. Tombol di bawah pesan
    await send('satu'); await send('dua'); await shot('21-pesan', 400); ok(Object.keys(boxes('anda')[0].act).join() === 'baca,salin,ubah' && Object.keys(boxes('veno')[0].act).join() === 'baca,salin,ulang', 'tombol tiap pesan'); ok(!said.length, 'tidak dibacakan bila sakelarnya mati');
    boxes('veno')[1].act.salin.emit('clicked'); ok(await w.clip(false) === 'Jawaban 2', 'disalin');
    boxes('veno')[1].act.ulang.emit('clicked'); await page.redone; ok(texts() === 'satu|Jawaban 1|dua|Jawaban 3' && boxes('veno').length === 2 && boxes('anda').length === 2, `jawaban terakhir dibuat ulang: ${texts()}`);
    plan = () => 'gagal'; boxes('veno')[1].act.ulang.emit('clicked'); ok(await page.redone === false && texts() === 'satu|Jawaban 1|dua|Jawaban 3' && labels(page.list).includes('Jawaban 3') && labels(page.list).some(l => l.includes('Jawaban sebelumnya dikembalikan')) && !page.text.buffer.text, `gagal: yang lama kembali: ${texts()}`); plan = null;
    page.text.buffer.text = 'draf'; boxes('anda')[0].act.ubah.emit('clicked'); ok(page.text.buffer.text === 'satu' && page.fixing.visible, 'pesannya di kotak tulis'); await shot('21-ubah', 300); page._edit(null); ok(page.text.buffer.text === 'draf' && !page.fixing.visible, 'batal: yang sedang ditulis kembali');
    boxes('anda')[0].act.ubah.emit('clicked'); page.text.buffer.text = 'satu baru'; page.send(); await wait(300); ok(page.ask.body.startsWith('1 pesan sesudahnya') && !page.ask.body.includes('Berkas'), page.ask.body); await shot('21-ganti', 300); page.ask.force_close(); await wait(300); ok(texts().startsWith('satu|') && page.text.buffer.text === 'satu baru' && page.editing, 'batal di pertanyaannya: ubahannya tidak hilang');
    page.send(); await wait(300); page.ask.emit('response', 'yes'); page.ask.force_close(); await page.redone; ok(texts() === 'satu baru|Jawaban 5' && page.text.buffer.text === 'draf' && boxes('anda').length === 1, `diganti dari pesan itu: ${texts()} ${page.text.buffer.text}`); page.text.buffer.text = '';
    // Lampirannya ikut, dan yang gambarnya tidak tersimpan tidak dikirim diam-diam tanpa gambar
    page.items = [{name: 'a.txt', text: 'isi a'}, {name: 'b.png', image: {type: 'image/png', data: 'x'}}]; await send('lihat'); boxes('veno').at(-1).act.ulang.emit('clicked'); await page.redone; ok(asked.at(-1).images === 1 && asked.at(-1).text.includes('isi a'), 'lampirannya ikut lagi');
    const last = boxes('anda').at(-1); last.act.ubah.emit('clicked'); ok(page.text.buffer.text === 'lihat' && page.items.length === 2, 'lampirannya ikut diubah'); page._edit(null);
    last.load = last.items = undefined; const count = asked.length; boxes('veno').at(-1).act.ulang.emit('clicked'); ok(await page.redone === null && asked.length === count, 'gambar yang hilang disebutkan'); last.act.ubah.emit('clicked'); ok(page.items.length === 1 && page.items[0].text === 'isi a', 'dokumennya diambil dari pesannya'); page._edit(null);
    // Berkas yang diubah sejak pesan itu
    let undone = null; const rewind = w.agent.rewind; w.agent.rewind = async (c, s, how) => { undone = [s.dari, how.sampai]; c.jejak = []; return {balik: ['x'], sisa: [], bentrok: []}; };
    page.chat.jejak = [{dari: 'A', ke: 'B', giliran: page.chat.messages.findLast(m => m.role === 'user').giliran}]; last.load = {text: 'lihat', show: null, images: []}; boxes('veno').at(-1).act.ulang.emit('clicked'); await wait(300); ok(page.ask.has_response('back'), 'ditawari mengembalikan berkas'); page.ask.emit('response', 'back'); page.ask.force_close(); await page.redone; ok(undone?.join() === 'A,true', 'berkasnya dikembalikan dulu'); w.agent.rewind = rewind;
    // D. Perbincangan
    settings.set_boolean('speak', true); settings.set_boolean('listen', true); ears.alive = true; page.clear(); said.length = ears.opened.length = 0;
    ears.on.bangun(); ok(page.voice.has_css_class('error'), 'tombolnya ikut menandai'); ears.on.teks('halo'); await until(() => ears.opened.at(-1) === 12, 'jawaban dibacakan lalu mendengarkan lagi'); ok(asked.at(-1).spoken && said.at(-1).startsWith('Jawaban'), 'ucapan dijawab dengan suara'); ears.on.batal();
    said.length = ears.opened.length = 0; await send('diketik'); await wait(300); ok(said.length === 1 && !ears.opened.includes(12), 'pesan yang diketik tidak membuka mikrofon');
    loud = true; ears.on.bangun(); ears.on.teks('halo lagi'); await wait(500); ok(!ears.opened.includes(12), 'ada video: tidak mendengarkan tanpa disapa'); loud = false;
    // Izin
    const gate = async (req, ...words) => { said.length = ears.opened.length = 0; let got = null; plan = async ui => { got = await ui.approve(req); return 'beres'; }; ears.on.bangun(); ears.on.teks('kerjakan'); await until(() => said.length > 0, 'izinnya ditanyakan'); await wait(250); for (const x of words) { ears.on.teks(x); await wait(300); } return () => got; };
    const safe = {title: 'Ubah app.js?', detail: 'x', lisan: ['ubah', 'app.js']};
    let got = await gate(safe, 'Ya.'); await until(() => got() === 'yes', 'disetujui lewat suara'); ok(said[0] === 'Ubah berkas app.js? Ya atau tidak?' && ears.opened.includes(15) && labels(page.list).includes('Diizinkan lewat suara'), `pertanyaannya: ${said[0]}`); await shot('21-izin', 300); await page.done;
    got = await gate(safe, 'Jangan'); await until(() => got() === 'no', 'ditolak lewat suara'); await page.done;
    got = await gate(safe, 'kemarin saya ke pasar beli ya'); ok(got() === null && said.includes('Maaf, ya atau tidak?'), 'kalimat lain bukan persetujuan'); page.card.no.emit('clicked'); await page.done; ok(!calls.asks.length, 'dijawab lewat tombol');
    got = await gate({title: 'Kirim cabang main?', detail: 'x'}, 'Ya'); ok(got() === null && said.every(s => !s.includes('Ya atau tidak')) && !ears.opened.includes(15), `mengirim tidak bisa lewat suara: ${said}`); ears.on.teks('Tidak'); await until(() => got() === 'no', 'menolaknya boleh'); await page.done;
    got = await gate({...safe, tetap: true}, 'Ya'); ok(got() === null, 'yang tidak bisa dibatalkan tidak bisa lewat suara'); page.card.no.emit('clicked'); await page.done;
    loud = true; got = await gate(safe, 'Ya'); ok(got() === null && said.some(s => s.startsWith('Ubah') && s.includes('suara lain')), `ada suara lain: ${said}`); loud = false; page.card.no.emit('clicked'); await page.done;
    got = await gate(safe); loud = true; ears.on.teks('Ya'); await wait(300); ok(got() === null, 'video yang mulai sesudah pertanyaannya juga ditolak'); loud = false; page.card.yes.emit('clicked'); await page.done;
    // Di tengah pekerjaan: arahan, status, dan berhenti
    said.length = 0; let steer = null; const real = w.agent.steer; w.agent.steer = (_c, t, o) => { steer = [t, o.spoken]; return null; }; plan = (_u, c, cancel) => { c.plan = [{isi: 'Menulis tes', status: 'jalan'}, {isi: 'x', status: 'selesai'}]; return new Promise((_r, no) => cancel.connect(() => no(new Error('henti')))); };
    ears.on.bangun(); ears.on.teks('kerjakan lama'); await wait(200); ears.on.bangun(); ears.on.teks('pakai warna biru'); await wait(200); ok(steer?.join() === 'pakai warna biru,true', 'arahan diterima selama bekerja, dan ditandai lisan'); w.agent.steer = real;
    ears.on.bangun(); ears.on.teks('Sudah sampai mana?'); await until(() => said.includes('1 dari 2 langkah selesai. Sekarang: Menulis tes'), 'kemajuannya disebutkan'); ears.on.batal(); ears.on.bangun(); ears.on.teks('Berhenti!'); await until(() => !page.cancel && said.includes('Berhenti.'), 'dihentikan lewat suara'); await page.done; plan = null;
    // Berpindah proyek
    settings.set_boolean('allow-work', true); w.projects = () => [{name: 'dapur', root: one}]; page.clear(); ears.on.bangun(); ears.on.teks('Pindah ke proyek dapor, lalu rapikan isinya.'); await wait(500); ok(w.talk === w.work && w.work.chat.folder === one && asked.at(-1).text === 'rapikan isinya.' && asked.at(-1).c === w.work.chat, `pindah dan mengerjakan: ${asked.at(-1).text}`);
    await until(() => ears.opened.at(-1) === 12, 'tugas di proyek juga dibacakan'); ears.on.teks('Buka proyek antariksa'); await until(() => said.at(-1).startsWith('Proyek itu tidak ada. Yang ada: dapur'), 'proyek yang tidak ada'); ears.on.batal(); ears.on.bangun(); ears.on.teks('Kembali ke obrolan umum'); await until(() => w.talk === w.chat, 'kembali');
    // Hanya mendengarkan: jawabannya tulisan saja
    settings.set_boolean('speak', false); said.length = 0; ears.on.bangun(); ears.on.teks('halo'); await wait(300); ok(!said.length && asked.at(-1).spoken, 'tanpa sakelar berbicara, jawabannya tidak dibacakan');
    w.agent.send = old; w.toasts.dismiss_all(); w.win.set_default_size(360, 700); await shot('21-sempit', 700); settings.set_boolean('listen', false); calls.stop(); ok(calls.state === 'mati' && !calls.mark.visible, 'dimatikan'); GLib.rmdir(one); GLib.rmdir(base);
}
// Setiap sesi jelas milik proyek mana, dan yang sedang ditulis tidak hilang saat pindah.
// Pratinjau langsung: halaman dari server lokal yang hidup di percakapan.
async function livePages(w, root, settings, desktop, shot, seen) {
    if (!await import('gi://WebKit?version=6.0').catch(() => null)) { print('dilewati: tanpa WebKit'); return; }
    const port = 20000 + Math.floor(Math.random() * 12000), file = `${root}/hidup.html`, ui = {url: `http://localhost:${port}/hidup.html`}, until = async (f, m) => { for (let i = 0; i < 100 && !f(); i++) await wait(100); ok(f(), m); };
    GLib.file_set_contents(file, '<title>hidup</title><body style="margin:0;background:#123;color:#fff;font:60px sans-serif"><p id=a>0</p><script>let n=0;setInterval(()=>{a.textContent="Bulan "+ ++n;document.title="hidup "+n},100)</script>');
    const ctx = {settings, session: {}, desktop, approve: async () => 'yes', begin() {}}, x = {no: text => ({ok: false, text}), yes: text => ({ok: true, text}), root}, r = await latar.jalankan_latar({perintah: `python3 -u -m http.server ${port} --bind 127.0.0.1`, alasan: ''}, ctx, x), id = Number(/Nomor (\d+)/.exec(r.text)[1]), alive = () => list().some(j => j.id === id);
    const {preview} = await import('../pratinjau.js'), card = await preview(w, {...ui, alive}); w.work._add(card);
    await until(() => /hidup [1-9]/.test(card.page.view?.title ?? ''), 'halamannya hidup, bukan gambar'); ok(seen().some(l => l.startsWith('Pratinjau localhost')) && card.page.view.zoom_level < 1, 'diperkecil supaya muat'); w.work.toBottom(); await shot('23-pratinjau', 600);
    const press = tip => [...walk(card)].find(b => b instanceof Gtk.Button && b.tooltip_text === tip).emit('clicked'), first = card.page.view; press('Perbesar'); await wait(500); ok(card.page.dialog && first.zoom_level === 1, 'dibesarkan'); await shot('24-pratinjau-besar', 600); card.page.dialog.close(); await until(() => !card.page.dialog && card.page.view === first && first.zoom_level < 1, 'kembali ke percakapan');
    const other = await preview(w, {...ui, alive}); w.work._add(other); await wait(300); ok(!card.page.view && other.page.view && labels(card).includes('Pratinjau lain sedang tampil.'), 'hanya satu yang hidup');
    await latar.hentikan_latar({nomor: id}, ctx, x); await until(() => !other.page.view && labels(other).some(l => l.startsWith('Servernya sudah berhenti')), 'servernya mati: pratinjaunya tidak berpura-pura hidup'); for (const c of [card, other]) w.work.now.list.remove(c); GLib.unlink(file);
}

async function projects({w, settings, store, keyring, chats, desktop, activity, shot}) {
    const base = GLib.dir_make_tmp('veno-ui-XXXXXX'), one = `${base}/tukang-ngayoutube`, two = `${base}/veno`; for (const d of [one, two]) GLib.mkdir_with_parents(d, 0o755);
    const side = () => labels(w.side.widget), sub = () => w.heading.subtitle;
    const until = async (f, m) => { for (let i = 0; i < 30 && !f(); i++) await wait(100); ok(f(), m()); }; // daftarnya digambar saat senggang
    ok(w.talk.mode === 'chat' && sub() === 'Tanpa proyek', 'awalnya tanpa proyek'); settings.set_boolean('allow-work', true);
    w.chat.text.buffer.text = 'rapikan kodenya'; w.toProject(one); await wait(200);
    ok(w.talk === w.work && sub().startsWith('tukang-ngayoutube'), `judul menyebut proyeknya: ${sub()}`); ok(w.work.text.buffer.text === 'rapikan kodenya' && !w.chat.text.buffer.text, 'tulisannya ikut pindah'); await until(() => side().includes('tukang-ngayoutube'), () => `proyeknya tampil di samping: ${side()}`);
    w.toProject(''); ok(w.talk === w.chat && sub() === 'Tanpa proyek' && w.chat.text.buffer.text === 'rapikan kodenya', 'kembali tanpa proyek'); w.chat.text.buffer.text = '';
    // Obrolan umum yang sudah berisi pindah beserta isinya.
    const c = w.chat.shown.chat; c.messages.push({role: 'user', text: 'warnai veno'}, {role: 'assistant', text: 'Di mana kodenya?'}); chats.save(c); w.toProject(two); await wait(300);
    const now = chats.load(c.id); ok(now.mode === 'work' && now.folder === two && now.messages.length >= 2, 'percakapannya menjadi sesi proyek'); ok(w.talk === w.work && w.work.shown.chat.id === c.id && sub().startsWith('veno'), 'dan langsung dibuka'); ok(w.chat.shown.chat.id !== c.id, 'tidak tertinggal di obrolan umum');
    await until(() => side().includes('veno') && side().includes('warnai veno'), () => `sesinya tampil di bawah proyeknya: ${side()}`); await shot('19-proyek', 500);
    w.toProject(two, true); ok(w.work.shown.chat.id !== c.id && sub().startsWith('veno'), 'sesi baru di proyek yang sama'); w.openChat(c.id); ok(w.work.shown.chat.id === c.id, 'sesi lama dibuka lagi');
    ok(settings.get_string('work-folder') === two && w.projects().some(p => p.root === two), 'proyek terakhir diingat');
    // Mengklik proyek membuka sesinya beserta halaman detailnya.
    const click = name => { const r = [...walk(w.side.list)].find(x => x instanceof Gtk.ListBoxRow && labels(x)[0] === name); w.side.list.emit('row-activated', r); }, detail = () => labels(w.detail.widget);
    store.add('Pakai warna dari theme.js', 'keputusan', {scope: two}); w.lessons.add('Jalankan make uji sebelum mengubah berkas', two, 'koreksi');
    click('veno'); await wait(400); ok(w.stack.visible_child_name === 'detail' && w.heading.title === 'veno' && side().includes('warnai veno'), `detail dan sesinya terbuka: ${[w.stack.visible_child_name, w.heading.title, side()].join(' | ')}`); ok(['Belum ada rangkuman', 'Pakai warna dari theme.js', 'Jalankan make uji sebelum mengubah berkas', 'warnai veno'].every(t => detail().includes(t)), `isinya: ${detail()}`);
    w.detail.notes.text.buffer.text = 'Jangan ubah musiknya'; store.add('Hal lain', 'lain'); ok(w.detail.notes.text.buffer.text === 'Jangan ubah musiknya', 'yang sedang ditulis tidak hilang'); w.detail.notes.save.emit('clicked'); ok(w.briefs.get(two).catatan === 'Jangan ubah musiknya' && !w.detail.notes.save.sensitive, 'catatan tersimpan');
    GLib.file_set_contents(`${two}/AGENTS.md`, 'Petunjuk'); const quick = w.agent.quick, brain = settings.get_string('brain'); settings.set_string('brain', 'claude'); w.agent.quick = async () => ({text: `## Tentang\nProyek uji <b>&</b>. ${'Isi rangkuman. '.repeat(12)}`, use: {}}); await w.detail.make(); await wait(300);
    ok(detail().some(t => t.startsWith('Dibuat ')) && detail().includes('AGENTS.md') && w.briefs.text(two).includes('Proyek uji'), `rangkumannya tampil: ${detail()}`); const row = [...walk(w.detail.widget)].find(x => x instanceof Adw.ExpanderRow); row.expanded = true; await shot('21-detail-proyek', 700); w.agent.quick = quick; settings.set_string('brain', brain); GLib.unlink(`${two}/AGENTS.md`);
    // Hook milik pengguna
    w.detail.addHook(); await wait(200); const hook = w.detail.adding; hook.save(); ok(!w.hooks.items.length, 'perintah kosong tidak disimpan'); hook.command.text = 'npm run lint -- a & b'; ok(!hook.only.visible, 'pola hanya untuk perubahan berkas'); hook.when.selected = 1; ok(hook.only.visible, 'polanya muncul'); hook.only.text = '*.js'; await shot('22-hook-baru', 400); hook.save(); await wait(400);
    ok(w.hooks.of(two).length === 1 && w.hooks.items[0].kapan === 'ubah' && detail().includes('npm run lint -- a & b') && detail().some(l => l.endsWith('· *.js')), `hooknya tampil: ${detail()}`); const turn = [...walk(w.detail.widget)].find(x => x instanceof Adw.SwitchRow && x.title.startsWith('npm')); turn.active = false; ok(!w.hooks.items[0].aktif, 'bisa dimatikan'); await shot('23-hook', 300);
    click('veno'); await wait(200); ok(!side().includes('warnai veno'), 'klik lagi melipatnya'); w.go('brain'); w.tabs.visible_child_name = 'proyek'; await wait(100); ok(w._talk === w.work, 'dari pengaturan kembali ke percakapan'); w.showProject(two); w.openChat(c.id); ok(w._talk === w.work && w.fresh.visible, 'kembali ke sesinya');
    // Angka konteks di tiap sesi, dan isinya.
    await wait(300); ok(w.work.meter.visible && /^[\d,]+( rb)? · \d+%$/.test(w.work.meter.label), `angka konteks: ${w.work.meter.label}`); ok(!w.chat.meter.visible, 'tidak di obrolan umum');
    const was = w.work.brain.label; w.work.brain.label = 'Claude Code · claude-opus-model-panjang… · high'; const [least] = w.work.composer.measure(Gtk.Orientation.HORIZONTAL, -1); ok(least <= 360, `kotak tulis muat di jendela sempit: ${least}`); w.work.brain.label = was;
    w.work.meter.emit('clicked'); await wait(500); const inside = () => labels(w.work.sheet.view); ok(['Selalu dibawa', 'Rangkuman dan catatan proyek', 'Ingatan', 'Daftar alat', 'Percakapan'].every(x => inside().includes(x)), `isi konteks: ${inside()}`);
    const first = [...walk(w.work.sheet.view)].find(x => x instanceof Adw.ExpanderRow); first.expanded = true; await shot('22-konteks', 700); ok(inside().some(x => x.includes('Jangan ubah musiknya')), 'teksnya bisa dibaca'); w.work.sheet.close(); await wait(400);
    w.side.open.add(two); w.side.draw(); const pct = [...walk(w.side.list)].find(x => x instanceof Gtk.Button && x.tooltip_text === 'Lihat konteks sesi ini'); ok(pct && /^\d+%$/.test(pct.label), 'persen di daftar sesi'); w.work.sheet = null; pct.emit('clicked'); await wait(300); ok(w.work.sheet, 'terbuka dari daftar'); w.work.sheet.close(); await wait(400);
    // Terminal langsung di obrolan, dan bilah perintah latar yang tetap ada sesudahnya.
    settings.set_string('brain', 'claude'); await wait(200);
    const old = w.agent.send, src = {text: 'npm run tts\n  synthesized s1', stopped: 0, stop() { this.stopped++; }}; let end = null, over = null;
    w.agent.send = async (q, text, ui) => { q.messages.push({role: 'user', text}); ui.round(); const hide = ui.live('Menjalankan npm run tts', src); await new Promise(r => { end = r; }); hide(); ui.note('Menjalankan npm run tts', {ok: true, name: 'jalankan', text: 'Kode keluar 0'}); over = true; return 'Beres.'; };
    w.toProject(two, true); w.work.text.buffer.text = 'buat narasi'; w.work.send(); await wait(300); const seen = () => labels(w.work.widget);
    ok(seen().includes('Menjalankan npm run tts') && seen().some(l => l.includes('synthesized s1')), `keluaran langsung: ${seen()}`); src.text += '\n  synthesized s2'; await wait(700); ok(seen().some(l => l.includes('synthesized s2')), 'diperbarui selama berjalan');
    const kept = await latar.jalankan_latar({perintah: 'echo latar si""ap; sleep 60', alasan: ''}, {settings, session: {}, desktop, approve: async () => 'yes', begin() {}}, {no: text => ({ok: false, text}), root: two}); ok(kept.ok, kept.text);
    await wait(700); ok(seen().some(l => l.startsWith('Latar: echo')) && seen().some(l => l.includes('latar siap')), 'perintah latar terlihat'); await shot('20-terminal', 300);
    [...walk(w.work.list)].find(x => x instanceof Gtk.Button && x.label === 'Hentikan').emit('clicked'); ok(src.stopped === 1 && !w.work.cancel.is_cancelled(), 'menghentikan perintahnya saja');
    end(); await w.work.done; ok(over && !seen().some(l => l.includes('synthesized')) && seen().some(l => l.startsWith('Latar: echo')), 'diganti hasil akhirnya, bilah latar tetap');
    [...walk(w.work.background.widget)].find(x => x instanceof Gtk.Button && x.label === 'Hentikan').emit('clicked'); await until(() => !list().length && !w.work.background.rows.size && history()[0].selesai, () => 'bilahnya hilang setelah berhenti');
    ok(seen().includes('Riwayat latar') && seen().some(l => l.startsWith('Anda menghentikan perintah latar: echo')), `penghentiannya tercatat di percakapan: ${seen()}`);
    const book = w.work.background.showPast(), told = () => labels(book.dialog); await wait(500); const line = [...walk(book.dialog)].find(x => x instanceof Adw.ExpanderRow); line.expanded = true; await shot('20-riwayat-latar', 600);
    ok(told().some(l => l.startsWith('Dihentikan oleh Anda')) && told().some(l => l.includes('latar siap')), `riwayat latar: ${told()}`); [...walk(book.dialog)].find(x => x instanceof Adw.ButtonRow).emit('activated'); await wait(500); ok(!history().length && !w.work.background.widget.visible, 'riwayatnya bisa dikosongkan');
    await livePages(w, two, settings, desktop, shot, seen);
    w.agent.send = old; GLib.unlink(`${two}/tidak-ada`);
    // Dibuka lagi: langsung di proyek terakhir.
    const again = new VenoWindow(app, {settings, store, keyring, chats, desktop, activity, programs: demoPrograms(), demo: false}); await again.ready; ok(again.talk === again.work && again.heading.subtitle.startsWith('veno'), 'mulai di proyek terakhir'); again.win.destroy();
    for (const d of [one, two, base]) GLib.rmdir(d);
}
app.run([]);
exit(code);
