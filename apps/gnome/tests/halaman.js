// Tes lihat_halaman dengan peramban sungguhan: galat konsol, klik, izin, dan potretnya. Setiap peramban yang terpasang dicoba.
// gjs -m apps/gnome/tests/halaman.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {BROWSERS, Notes, visit} from '../agent/halaman.js';
import {stopAll} from '../agent/jobs.js';
import {Skills} from '../agent/skills.js';
import {use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const root = GLib.dir_make_tmp('veno-halaman-XXXXXX'), put = (name, text) => GLib.file_set_contents(`${root}/${name}`, text);

const PAGE = `<!doctype html><meta charset=utf-8><style>body{margin:0;font:16px sans-serif}#isi{height:3200px}#tirai{position:fixed;left:0;top:300px;width:300px;height:60px;background:#eee}#kena{position:absolute;top:310px;left:10px}#modal{display:none;position:fixed;inset:0;background:#f00}</style>
<button onclick="document.querySelector('#modal').style.display='block'">Buka Dialog</button><button id=rusak onclick="tidakAda()">Rusak</button><button onclick="1">Diam</button>
<button onclick="fetch('/hilang.json?kunci=abc')">Ambil</button><button disabled>Mati</button><button onclick="document.title=confirm('Yakin?')">Tanya</button><button onclick="document.body.append('terhapus')">Hapus Akun</button>
<a href="/dua.html" target=_blank>Halaman dua</a><a href="https://contoh.example/x">Situs lain</a><button onclick="location='http://127.0.0.2:'+location.port+'/dua.html'">Kabur</button><div id=kotak><span>Kotak polos</span></div><button id=kena>Tertutup</button><div id=tirai></div><div id=modal>Isi dialog</div><div id=isi></div>
<script>document.querySelector('#kotak').addEventListener('click', e => { e.currentTarget.textContent = 'sudah ditekan'; }); console.error('gagal memuat', 42); console.warn('hanya peringatan'); setTimeout(() => { throw new Error('meledak'); }, 50);</script>`;

async function main() {
    const notes = new Notes();
    notes.add('Konsol', 'a\n\u001b[1mb'); notes.add('Konsol', 'a\n\u001b[1mb'); notes.add('Galat', 'x', 'http://localhost:3000/a.js?token=1'); notes.add('Permintaan gagal', 'GET kode 404', 'http://localhost:3000/favicon.ico'); notes.add('Konsol', 'password: rahasia123');
    eq(notes.list().slice(0, 2), ['- Konsol: a b [2 kali]', '- Galat: x (/a.js)'], 'dirapikan, digabung, tanpa isi alamatnya'); ok(!notes.list().join().includes('rahasia123') && notes.size === 3, 'yang mirip kunci ditutup, favicon dilewati');
    for (let i = 0; i < 20; i++) notes.add('Konsol', `ke-${i}`); eq([notes.list().length, notes.list().at(-1)], [13, '- dan 11 lagi'], 'dibatasi');

    const found = Object.keys(BROWSERS).filter((b, i, all) => GLib.find_program_in_path(b) && all.findIndex(x => BROWSERS[x] === BROWSERS[b] && GLib.find_program_in_path(x)) === i);
    if (!found.length || !GLib.find_program_in_path('curl') || !GLib.find_program_in_path('python3')) { print('dilewati: tanpa peramban, curl, atau python3'); return; }
    put('index.html', PAGE); put('dua.html', '<!doctype html><title>Dua</title><h1>Halaman kedua</h1>');
    const settings = loadSettings(Gio.memory_settings_backend_new()), asked = [];
    settings.set_boolean('allow-work', true); settings.set_boolean('sandbox', false);
    const ctx = {mode: 'work', folder: root, settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop: new FakeDesktop(), activity: new Activity(), session: {}, settle: 0, cancel: null, said: 'yes', approve: async r => { asked.push(r); return ctx.said; }};
    const call = async (name, args) => { asked.length = 0; return use(name, args, ctx); }, port = 20000 + Math.floor(Math.random() * 12000), base = `http://localhost:${port}`;
    const nomor = Number(/Nomor (\d+)/.exec((await call('jalankan_latar', {perintah: `python3 -m http.server ${port} --bind 127.0.0.1`, alasan: 'uji'})).text)[1]), see = more => call('lihat_halaman', {nomor, halaman: '/index.html', ...more});

    other = Gio.Subprocess.new(['python3', '-m', 'http.server', String(port), '--bind', '127.0.0.2', '--directory', root], Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE);

    // Lewat alatnya, dengan peramban pertama
    let r = await see({});
    ok(r.ok && r.image?.data && r.image.width === 1280 && /1280x3\d{3}\), potongan 1 dari 3/.test(r.text), `potret seutuhnya: ${r.text}`); ok(r.text.includes('gagal memuat 42') && r.text.includes('meledak') && !r.text.includes('hanya peringatan'), `galatnya dibaca: ${r.text}`);
    r = await see({klik: ['hapus akun'], layar: 'ponsel'}); ok(r.ok && asked.length === 1 && asked[0].title.includes('Hapus Akun') && r.image.width === 390, `yang menghapus ditanyakan: ${r.text}`);
    ctx.said = 'no'; r = await see({klik: ['Hapus Akun', 'Diam']}); ok(!r.ok && r.text.includes('menolak') && r.text.includes('Belum dicoba: "Diam"'), `ditolak: berhenti di situ: ${r.text}`);
    ctx.blind = () => true; r = await see({klik: ['Kotak polos']}); ok(r.ok && r.buta && !r.image && !asked.length && r.text.includes('sudah ditekan') && r.text.includes('belum diperiksa'), `otak tanpa mata tetap mendapat konsol dan tulisannya: ${r.text}`); delete ctx.blind;
    ok(!(await see({klik: Array(7).fill('Diam')})).ok && !(await see({layar: 'tablet'})).ok, 'batas klik dan layar');

    // Setiap mesin peramban. Yang berhenti di tengah dicoba sendiri-sendiri, dua sekaligus.
    for (const name of found) {
        const go = async (clicks, more = {}) => { const dir = `${GLib.get_user_cache_dir()}/veno/uji-${GLib.uuid_string_random()}`; try { const v = await visit(dir, `${base}/index.html`, {name, clicks, ...more}); return {...v, bytes: v.shot && GLib.file_get_contents(v.shot)[1].length}; } finally { Gio.Subprocess.new(['rm', '-rf', '--', dir], 0).wait(null); } };
        const [many, none] = await Promise.all([go(['Buka Dialog']), go(['Diam', 'Rusak', 'Ambil', 'Tanya', 'Halaman dua'])]);
        ok(many.steps[0].ok && !many.steps[0].same && many.top === 0 && many.bytes > 0, `${name}: dialognya terbuka`);
        const [still, broken, fetched, asks, two] = none.steps;
        ok(still.same && !still.news.length && broken.news.some(l => l.includes('tidakAda')), `${name}: klik tanpa akibat dan klik yang rusak: ${JSON.stringify(none.steps)}`);
        ok(fetched.news.some(l => l.includes('404') && l.includes('/hilang.json') && !l.includes('abc')), `${name}: permintaan gagal: ${fetched.news}`); eq(asks.talks, ['Yakin?'], `${name}: dialog dijawab`); eq([two.moved, none.away], ['/dua.html', null], `${name}: tab baru dibuka di tempat`);
        const [off, out, over, away, miss] = [...await Promise.all([go(['#kena'], {photo: false}), go(['Mati'], {photo: false})]), ...await Promise.all([go(['Situs lain'], {photo: false}), go(['Kabur'], {photo: false})]), await go(['Entah'], {photo: false})];
        eq([off.steps[0].why, out.steps[0].why, over.steps[0].why, miss.steps[0].why], ['tutup', 'mati', 'luar', 'tidak ada'], `${name}: yang tidak bisa diklik disebut sebabnya`); ok(miss.steps[0].ada.includes('Buka Dialog'), `${name}: pilihannya disebut`); ok(away.away?.startsWith('http://127.0.0.2') && !away.text, `${name}: keluar dari servernya ketahuan: ${JSON.stringify(away.steps)}`);
        print(`${name}: lulus`);
    }
}

let code = 0, other = null;
const loop = GLib.MainLoop.new(null, false);
main().then(() => print(`halaman: ${n} pemeriksaan lulus`), e => { printerr(`GAGAL: ${e.message}\n${e.stack}`); code = 1; }).finally(() => { stopAll(); other?.force_exit(); Gio.Subprocess.new(['rm', '-rf', '--', root], 0).wait(null); loop.quit(); });
loop.run();
exit(code);
