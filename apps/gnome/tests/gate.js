// Tes gerbang izin, log aktivitas, salinan berkas, dan gaya bicara. Tanpa jaringan dan tanpa menyentuh data asli.
// gjs -m apps/gnome/tests/gate.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Skills} from '../agent/skills.js';
import {FakeDesktop} from '../agent/desktop.js';
import {Activity} from '../agent/activity.js';
import {Agent, systemPrompt} from '../agent/agent.js';
import {allows, freed, released, uploads} from '../agent/consent.js';
import {keying, told} from '../agent/gate.js';
import {write} from '../agent/backup.js';
import {risky} from '../agent/run.js';
import {folderProblem, use} from '../agent/tools.js';
import {LINES, VOICES, line, lines} from '../../../gnome-extension/preview/lines.js';
import {Watcher} from '../../../gnome-extension/preview/watcher.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const throws = (f, part, m) => { let e = null; try { f(); } catch (x) { e = x; } ok(e?.message.includes(part), `${m}: ${e?.message}`); };
const put = (path, text) => { GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755); GLib.file_set_contents(path, text); };
const read = path => new TextDecoder().decode(GLib.file_get_contents(path)[1]);
const mode = path => (Gio.File.new_for_path(path).query_info('unix::mode', 0, null).get_attribute_uint32('unix::mode') & 0o777).toString(8);
const names = path => { const e = Gio.File.new_for_path(path).enumerate_children('standard::name', 0, null), all = []; for (let i; (i = e.next_file(null));) all.push(i.get_name()); return all.sort(); };
const dir = GLib.dir_make_tmp('veno-gate-XXXXXX'), work = `${dir}/kerja`;
const el = (jenis, nama, kotak, ...tanda) => ({jenis, nama, nilai: '', tanda, kotak});

async function main() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity();
    settings.set_string('control', 'bebas');
    const asked = [], ctx = {mode: 'chat', folder: work, settings, store: new Store(), skills: new Skills(settings, `${dir}/rumah`), desktop, activity, backups: `${dir}/cadangan`, run: 'tugas1', model: 'uji m1', session: {}, settle: 0, cancel: null,
        said: 'no', approve: async r => { asked.push(r); return ctx.said; }};
    const did = () => desktop.log.filter(l => l.type).map(l => l.type), reset = (app, isi) => { Object.assign(desktop, {app, isi}); desktop.log.length = asked.length = 0; ctx.session = {}; ctx.said = 'no'; };
    const call = (name, args) => use(name, args, ctx);
    // Hasil: berapa kali bertanya, dan aksi yang sampai ke desktop saat pengguna menolak.
    const tryKey = async (app, isi, name, args) => { reset(app, isi); await call(name, {jendela: 'x', ...args}); return [asked.length, did().join()]; };

    // Perintah terminal yang ditulis pengguna sendiri diberi tanda, supaya ekstensinya tidak menanyakannya lagi
    const user = 'halo\nbuka terminal di folder veno dan ketikan claude --continue';
    ok(told('claude --continue', user) && told('ls -la', 'jalankan `ls -la` di sana') && told('npm test', 'jalankan npm test di terminal'), 'permintaan persis dikenali');
    for (const [t, u] of [['claude', user], ['folder veno', user], ['claude --continue\nls', user], ['ls', 'jangan jalankan ls'], ['make bersih', 'jalankan "make bersih --dry-run"'], ['', 'ketik '], ['a.c', 'ketik abc']]) ok(!told(t, u), `bukan permintaan persis: ${t}`);
    const typed = async (teks, from) => { reset('Terminal', []); ctx.asked = from; await call('ketik', {jendela: 'x', teks, enter: true}); delete ctx.asked; return desktop.log.find(l => l.type === 'type').wanted ?? false; };
    eq([await typed('claude --continue', user), await typed('npm test', user), await typed('rm -rf x', 'ketik rm -rf x'), await typed('sudo ls', 'ketik sudo ls'), await typed('cat .env', 'ketik cat .env')], [true, false, false, false, false], 'yang berisiko atau dikarang otak tetap ditanyakan');

    // Izin yang ditulis pengguna di obrolannya
    const real = 'coba buatkan vidio baru judul bebas materi bebas dan silahkan upload ke youtube what-if. saya izinkan semua izin penggunaan komputer.';
    for (const t of [real, 'oke izinkan semua', 'Saya izinkan semuanya.', 'kerjakan saja, tidak perlu tanya dulu', 'jangan minta izin lagi']) ok(released([t]), `izin penuh: ${t}`);
    for (const t of ['izinkan semua cookie', 'jangan izinkan semua', 'kenapa kamu hapus tanpa izin', 'kenapa tidak ada konfirmasi.', 'saya izinkan semua orang masuk', 'halo', 'tanya dulu sebelum menghapus']) ok(!released([t]), `bukan izin penuh: ${t}`);
    eq([released([real, 'mulai sekarang tanya dulu']), released([real, 'halo']), released(['tanya dulu ya', 'oke izinkan semua']), freed({quiet: true, asks: [real]})], [false, true, true, false], 'pesan terbaru menang, tugas tanpa penonton tidak ikut');
    for (const t of [real, 'upload video ini', 'jangan lupa publish ya', 'siapkan videonya lalu unggah', 'jangan tanya, langsung terbitkan']) eq(uploads([t]), 'terbit', `minta diterbitkan: ${t}`);
    for (const t of ['upload tapi jangan publish', 'jangan publish dulu, upload saja', 'unggah sebagai draf', 'upload privat', 'upload, tapi saya cek dulu', 'kenapa upload gagal', 'bagaimana cara upload?', 'siapkan paket upload', 'video kemarin sudah diupload', 'halo']) eq(uploads([t]), null, `belum minta diterbitkan: ${t}`);
    eq([uploads(['upload dan jadwalkan besok jam 7']), uploads(['upload', 'jangan publish dulu']), uploads(['jangan publish dulu', 'oke publish sekarang'])], ['jadwal', null, 'terbit'], 'jadwal dan urutan pesan');
    const lets = (cmd, more = {}, box = {closed: true, net: false}) => allows(cmd, {asks: [real], undoable: true, ...more}, box);
    ok(lets('rm out/a.png') && lets('node a.js') && lets('npm install', {}, {closed: true, net: true}) && lets('node a.js', {undoable: false}), 'perintah proyek langsung jalan');
    for (const c of ['rm -rf .', 'rm -rf *', 'rm -rf .git', 'git push', 'git reset --hard', 'git commit -m x', 'cat .env']) ok(!lets(c), `tetap ditanyakan: ${c}`);
    ok(!lets('rm a', {undoable: false}) && !lets('ls', {}, {closed: false, net: true}) && !lets('curl x.id', {}, {closed: true, net: true}) && !lets('ls', {asks: ['halo']}), 'tanpa potret, tanpa kurungan, mengirim, atau tanpa izin');
    ok(!risky("Popen(['npx','remotion'])", true) && risky("Popen(['npx','remotion'])"), 'npx di dalam skrip terkurung tidak dianggap mengunduh');

    // Enter: hanya kolom pencarian, kolom alamat, dan penyunting teks yang tidak bertanya
    const chat = [el('kolom', 'Tulis pesan', [0, 500, 300, 40], 'fokus'), el('tombol', 'Emoji', [310, 500, 40, 40])];
    const bar = [el('kolom', 'Telusuri dengan Google atau masukkan alamat', [0, 0, 500, 30], 'fokus')];
    eq(await tryKey('Telegram', chat, 'tekan', {tombol: 'enter'}), [1, ''], 'Enter di obrolan bertanya');
    eq(await tryKey('Telegram', chat, 'tekan', {tombol: 'ctrl+Enter'}), [1, ''], 'Ctrl+Enter bertanya');
    eq(await tryKey('Telegram', chat, 'ketik', {teks: 'halo', enter: true}), [1, ''], 'mengetik lalu Enter bertanya sebelum mengetik');
    ok(asked[0].detail === 'halo', 'teks yang akan terkirim diperlihatkan');
    eq(await tryKey('Telegram', chat, 'ketik', {teks: 'halo\nlagi'}), [1, ''], 'baris baru di tengah teks sama dengan Enter');
    eq(await tryKey('Telegram', chat, 'ketik', {teks: 'halo\rlagi'}), [1, ''], 'baris baru gaya lama');
    eq(await tryKey('Telegram', chat, 'ketik', {teks: 'halo'}), [0, 'type'], 'mengetik tanpa Enter langsung');
    eq(await tryKey('Firefox', bar, 'ketik', {teks: 'tempo.co', enter: true}), [0, 'type'], 'kolom alamat langsung');
    eq(await tryKey('Firefox', bar, 'tekan', {tombol: 'enter'}), [0, 'key'], 'Enter di kolom alamat langsung');
    // Kolom alamat sesudah membaca isi dari luar
    {
        const dirty = async (app, isi, steps, from = 'halo') => { reset(app, isi); ctx.asks = [from]; ctx.session.luar = true; for (const [name, args] of steps) await call(name, {jendela: 'x', ...args}); delete ctx.asks; return [asked.length, did().join()]; }, kolom = nilai => [{...bar[0], nilai}];
        eq(await dirty('Firefox', bar, [['ketik', {teks: 'jahat.id/pin-4821', enter: true}]]), [1, ''], 'alamat karangan ditanyakan'); ok(asked[0].detail === 'jahat.id/pin-4821', 'alamatnya diperlihatkan');
        eq(await dirty('Firefox', bar, [['ketik', {teks: 'harga tiket', enter: true}]]), [0, 'type'], 'kata pencarian langsung');
        eq(await dirty('Firefox', bar, [['ketik', {teks: 'tempo.co/a', enter: true}]], 'buka tempo.co'), [0, 'type'], 'yang disebut pengguna langsung');
        eq(await dirty('Firefox', bar, [['ketik', {teks: 'jahat.id/pin-4821'}]]), [1, ''], 'tanpa Enter pun ditanyakan');
        eq(await dirty('Firefox', bar, [['ketik', {teks: 'jahat.'}], ['ketik', {teks: 'id/pin', enter: true}]]), [1, 'type'], 'potongan disatukan');
        eq(await dirty('Firefox', kolom('jahat.id/pin'), [['tekan', {tombol: 'enter'}]]), [1, ''], 'isi kolomnya diperiksa saat Enter');
        eq(await dirty('Firefox', [el('kolom', 'Situs web Anda', [0, 0, 9, 9], 'fokus')], [['ketik', {teks: 'jahat.id'}]]), [0, 'type'], 'isian formulir biasa tidak ditanyakan');
        eq(await dirty('Penyunting Teks', [el('kolom', '', [0, 0, 9, 9], 'fokus')], [['ketik', {teks: 'jahat.id/a\n'}]]), [0, 'type'], 'di luar peramban tidak ditanyakan');
    }
    eq(await tryKey('Firefox', [el('kolom', 'Cari atau tulis pesan', [0, 0, 9, 9], 'fokus')], 'tekan', {tombol: 'enter'}), [1, ''], 'kolom campuran bertanya');
    eq(await tryKey('Firefox', [el('tombol', 'Muat ulang', [0, 0, 9, 9])], 'tekan', {tombol: 'enter'}), [1, ''], 'yang aktif tidak diketahui: bertanya');
    eq(await tryKey('Firefox', [], 'tekan', {tombol: 'enter'}), [1, ''], 'isi tidak terbaca: bertanya');
    eq(await tryKey('Firefox', [bar[0], el('tombol', 'Bayar', [0, 50, 9, 9], 'fokus')], 'tekan', {tombol: 'enter'}), [1, ''], 'tombol Bayar yang aktif bertanya');
    eq(await tryKey('Firefox', [el('tombol', 'Bayar', [0, 50, 9, 9], 'fokus')], 'tekan', {tombol: 'spasi'}), [1, ''], 'spasi pada tombol Bayar bertanya');
    eq(await tryKey('Firefox', [el('tombol', 'Muat ulang', [0, 50, 9, 9], 'fokus')], 'tekan', {tombol: 'enter'}), [0, 'key'], 'tombol biasa langsung');
    eq(await tryKey('Penyunting Teks', [el('kolom', '', [0, 0, 9, 9], 'fokus')], 'ketik', {teks: 'a\nb'}), [0, 'type'], 'penyunting teks langsung');
    eq(await tryKey('Terminal', [], 'tekan', {tombol: 'enter'}), [0, 'key'], 'terminal ditanyakan oleh ekstensinya');
    eq(await tryKey('Files', [el('butir', 'skripsi.odt', [0, 0, 9, 9], 'fokus')], 'tekan', {tombol: 'delete'}), [1, ''], 'Delete pada berkas bertanya');
    const kolom = [el('kolom', '', [0, 0, 9, 9], 'fokus')], berkas = t => keying('enter', kolom, {app: 'Files', title: t}, 'test');
    ok(!berkas('Downloads') && berkas('File Upload') && berkas('Open File') && keying('enter', [], {app: 'Files', title: 'Downloads'}) && keying('enter', [el('tombol', 'Delete', [0, 0, 9, 9], 'fokus')], {app: 'Files', title: 'Downloads'}), 'menamai folder langsung, dialog unggah dan tombol hapus tidak');
    eq(await tryKey('Firefox', bar, 'tekan', {tombol: 'delete'}), [0, 'key'], 'Delete di kolom teks langsung');
    for (const k of ['ctrl+l', 'pagedown', 'tab']) eq(await tryKey('Telegram', chat, 'tekan', {tombol: k}), [0, 'key'], `${k} langsung`);
    ok(!desktop.log.some(l => l.look === 'x' && desktop.log.indexOf(l) < desktop.log.findIndex(q => q.type)), 'pintasan biasa tidak melihat layar dulu');
    reset('Telegram', chat); ctx.said = 'yes';
    ok((await call('ketik', {jendela: 'x', teks: 'halo', enter: true})).ok && desktop.log.find(l => l.type).query === '#7', 'yang disetujui dijalankan di jendela yang dilihat');

    // Klik: nomor dan titik
    const page = [el('tombol', 'Batal', [0, 0, 50, 20]), el('tombol', '', [60, 0, 50, 20]), el('butir', 'Percakapan', [0, 100, 400, 300]), el('kolom', 'Pesan', [0, 420, 400, 40]), el('tombol', 'Kirimkan', [410, 420, 40, 40]), el('tombol', 'Lanjut ke pembayaran', [0, 470, 90, 20])];
    const click = async args => { reset('Web', page); await call('lihat_jendela', {jendela: 'x'}); await call('klik', args); return [asked.length, did().join()]; };
    eq(await click({nomor: 1}), [0, 'click'], 'tombol biasa');
    eq(await click({nomor: 2}), [1, ''], 'tombol tanpa nama bertanya');
    eq(await click({nomor: 5}), [1, ''], 'Kirimkan bertanya');
    eq(await click({nomor: 6}), [1, ''], 'pembayaran bertanya');
    eq(await click({x: 10, y: 5}), [0, 'click'], 'titik pada tombol yang dikenal');
    eq(await click({x: 210, y: 215}), [1, ''], 'titik pada Kirimkan bertanya');
    eq(await click({x: 100, y: 100}), [1, ''], 'titik di dalam butir bisa menutupi tombol lain');
    eq(await click({x: 190, y: 215}), [1, ''], 'titik di dalam kolom pesan bisa berupa ikon kirim');
    eq(await click({x: 300, y: 290}), [1, ''], 'titik kosong bertanya');
    eq(await click({x: 300, y: 290, kanan: true}), [0, 'click'], 'klik kanan hanya membuka menu');
    reset('Web', page); ctx.said = 'always';
    await call('lihat_jendela', {jendela: 'x'}); await call('klik', {x: 300, y: 290}); ctx.said = 'no'; await call('klik', {x: 310, y: 290});
    eq([asked.length, did().length], [1, 2], 'titik diizinkan untuk jendela itu');
    await call('klik', {x: 210, y: 215});
    eq([asked.length, did().length], [2, 2], 'izin titik tidak berlaku untuk Kirimkan');
    desktop.log.length = 0;
    await call('ketik', {jendela: 'x', teks: 'a', x: 210, y: 215});
    eq([asked.length, did().length], [3, 0], 'mengetik di titik tombol Kirimkan juga bertanya');

    // Menunggu hanya selama yang perlu
    reset('Web', page); ctx.settle = 20; let looks = 0; const plain = desktop.look; await call('lihat_jendela', {jendela: 'x'});
    desktop.look = async (...q) => { const v = await plain.apply(desktop, q); return ++looks < 4 ? v : {...v, isi: [el('tombol', 'Selesai', [0, 0, 9, 9])]}; };
    const t0 = GLib.get_monotonic_time(), seen = await call('lihat_jendela', {jendela: 'x', tunggu: 10}); ok(seen.text.includes('Selesai') && GLib.get_monotonic_time() - t0 < 2e6, 'kembali begitu isinya berubah'); desktop.look = plain; ctx.settle = 0;

    // Log: urutan, keputusan izin, dan tanpa isi pribadi
    activity.kept.length = 0; reset('Telegram', chat);
    await call('ketik', {jendela: 'x', teks: 'rahasia-ketikan', enter: true}); ctx.said = 'yes';
    await call('ketik', {jendela: 'x', teks: 'rahasia-ketikan', enter: true});
    eq(activity.kept.map(e => [e.tahap, e.izin, e.hasil ?? '']), [['selesai', 'ditolak', 'ditolak'], ['mulai', 'disetujui', ''], ['selesai', 'disetujui', 'berhasil']], 'urutan log');
    ok(activity.kept[1].id === activity.kept[2].id && activity.kept[2].tugas === 'tugas1' && activity.kept[2].model === 'uji m1' && activity.kept[2].ms >= 0, 'baris yang berpasangan');
    ctx.web = {search: async () => []};
    await call('cari_web', {kata: 'rahasia-cari'}); await call('ingat', {isi: 'rahasia-ingat', jenis: 'anda'}); await call('buka_web', {alamat: 'https://a.id/rahasia-jalur?k=rahasia-kueri'}); await call('tidak_ada', {x: 'rahasia-alat'});
    settings.set_boolean('allow-work', true); ctx.mode = 'work'; GLib.mkdir_with_parents(work, 0o755);
    await call('jalankan', {perintah: 'TOKEN=rahasia-env echo rahasia-perintah', alasan: 'rahasia-alasan'}); await call('jalankan', {perintah: 'git status; exit 4', alasan: ''});
    await call('tulis_berkas', {letak: 'a.txt', isi: 'rahasia-isi'}); await call('baca_berkas', {letak: 'a.txt'}); await call('buka_aplikasi', {nama: 'password: rahasia-nama'});
    ok(!JSON.stringify(activity.kept).includes('rahasia-'), `isi pribadi tidak tercatat: ${JSON.stringify(activity.kept).match(/.{60}rahasia-.{20}/)?.[0]}`);
    const ends = activity.kept.filter(e => e.tahap === 'selesai'), last = name => ends.filter(e => e.alat === name).at(-1);
    eq([last('buka_web').sasaran, last('jalankan').sasaran, last('jalankan').kode, last('tulis_berkas').sasaran, last('tidak dikenal').hasil], ['a.id', 'git status', 4, 'a.txt', 'gagal'], 'sasaran');
    ok(activity.kept.some(e => e.tahap === 'mulai' && e.alat === 'jalankan') && !activity.kept.some(e => e.tahap === 'mulai' && e.alat === 'baca_berkas'), 'hanya yang mengubah sesuatu yang ditandai mulai');

    // Log di berkas: pribadi, tahan baris rusak, dan terpangkas
    const path = `${dir}/log/aktivitas.jsonl`, old = new Date(Date.now() - 40 * 864e5).toISOString();
    put(path, `${JSON.stringify({waktu: old, alat: 'lama'})}\n${JSON.stringify({waktu: new Date().toISOString(), alat: 'baru'})}\n{"terpotong`);
    const log = new Activity(path, 4000);
    eq(log.list().map(e => e.alat), ['baru'], 'yang lewat 30 hari dan yang rusak dibuang');
    log.add({alat: 'satu'}); eq([log.list().at(-1).alat, mode(path)], ['satu', '600'], 'ditambahkan, hanya untuk pemiliknya');
    for (let i = 0; i < 100; i++) log.add({alat: `a${i}`});
    ok(read(path).length <= 4000 && log.list().at(-1).alat === 'a99', 'ukurannya dibatasi, yang terbaru tetap ada');

    // Salinan dan urungkan
    const file = `${work}/b.txt`, keep = `${dir}/cadangan`;
    put(file, 'lama'); ctx.said = 'yes';
    let r = await call('tulis_berkas', {letak: 'b.txt', isi: 'baru'});
    const [spot] = names(keep);
    eq([read(file), read(`${keep}/${spot}/isi`), read(`${keep}/${spot}/letak`), mode(`${keep}/${spot}/isi`), mode(keep)], ['baru', 'lama', file, '600', '700'], 'isi lama tersalin');
    r.undo(); eq(read(file), 'lama', 'diurungkan');
    r = await call('ubah_berkas', {letak: 'b.txt', lama: 'lama', baru: 'x'}); put(file, 'diubah orang');
    throws(r.undo, 'sudah berubah lagi', 'perubahan orang lain tidak ditimpa'); eq(read(file), 'diubah orang', 'isinya tetap');
    r = await call('tulis_berkas', {letak: 'c.txt', isi: 'x'}); r.undo(); ok(!GLib.file_test(`${work}/c.txt`, GLib.FileTest.EXISTS), 'berkas baru dihapus lagi');
    const before = names(keep).length; put(`${work}/.env`, 'A=1');
    r = await call('tulis_berkas', {letak: '.env', isi: 'A=2'}); eq(names(keep).length, before, 'berkas rahasia tidak disalin ke folder lain'); r.undo(); eq(read(`${work}/.env`), 'A=1', 'tetapi tetap bisa diurungkan');
    const bin = Uint8Array.from([0, 255, 10, 128]); GLib.file_set_contents(`${work}/g.bin`, bin); write(`${work}/g.bin`, 'x', keep)(); eq([...GLib.file_get_contents(`${work}/g.bin`)[1]], [...bin], 'berkas biner kembali utuh');
    put(`${dir}/bukan-folder`, ''); throws(() => write(file, 'z', `${dir}/bukan-folder`), 'tidak bisa disalin', 'tanpa salinan tidak ada perubahan'); eq(read(file), 'diubah orang', 'berkasnya utuh');
    put(`${keep}/20200101-000000-deadbeef/isi`, 'x'); put(`${keep}/catatan-pengguna/isi`, 'x'); write(file, 'z', keep);
    ok(!names(keep).includes('20200101-000000-deadbeef') && names(keep).includes('catatan-pengguna'), 'hanya salinan lama milik Veno yang dibuang');
    ok(folderProblem(`${GLib.get_user_data_dir()}/veno`) && folderProblem(`${GLib.get_user_data_dir()}/veno/chats`) || !GLib.file_test(`${GLib.get_user_data_dir()}/veno/chats`, GLib.FileTest.IS_DIR), 'folder catatan Veno ditolak');

    // Peran di petunjuk, dan kabar tentang yang diurungkan
    const say = more => systemPrompt({...ctx, mode: 'chat', alive: true, ...more}, '');
    ok(['Pengguna yang memutuskan', 'Tanya dulu sebelum mengirim', 'Penolakan pengguna adalah keputusan', 'gaya pengguna'].every(t => say().includes(t)), 'peran');
    ok(!say().includes('mengurungkan') && say({undone: ['Menulis a.txt']}).includes('- Menulis a.txt'), 'yang diurungkan diberitahukan');
    ok(typeof Agent === 'function', 'agent termuat');

    // Gaya bicara tubuh
    for (const lang of Object.keys(LINES)) {
        eq(Object.keys(VOICES.ramah[lang]).sort(), Object.keys(LINES[lang]).sort(), `gaya ramah lengkap: ${lang}`);
        for (const v of ['ramah', 'singkat']) ok(!Object.values(VOICES[v][lang]).flat().some(t => /\b(kita|we|our|us)\b/i.test(t)), `${v} ${lang} tanpa "kita"`);
    }
    ok(line('id', 'usil', 'singkat') === '' && lines('id', 'gagal', 'singkat').length === 1 && line('xx', 'tidur', 'ramah').startsWith('Aku') && lines('id', 'tidur').join() === LINES.id.tidur.join(), 'pilihan gaya');
    const w = new Watcher(() => .5); w.voice = 'singkat'; w.start();
    ok(w.step(3) === null && w.step(40) === null && w.stop(true) === 'Selesai.', 'gaya singkat tidak berceletuk, hanya memberi kabar');
}

// Hanya folder sementara milik tes ini.
function sweep(path) {
    const f = Gio.File.new_for_path(path);
    if (f.query_file_type(Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null) === Gio.FileType.DIRECTORY) for (const c of names(path)) sweep(`${path}/${c}`);
    f.delete(null);
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan gerbang lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
sweep(dir);
exit(code);
