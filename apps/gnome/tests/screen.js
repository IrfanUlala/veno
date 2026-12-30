// Tes memakai komputer: menunggu layar, potret otomatis, perbesar, langkah beruntun, dan konteks pengguna.
// gjs -m apps/gnome/tests/screen.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {shrink} from '../agent/screen.js';
import {Skills} from '../agent/skills.js';
import {use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const el = (jenis, nama, kotak, ...tanda) => ({jenis, nama, nilai: '', tanda, kotak});

async function main() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity(), asked = [];
    settings.set_string('control', 'bebas');
    const ctx = {mode: 'chat', settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop, activity, session: {}, settle: 0, cancel: null, said: 'yes', approve: async r => { asked.push(r); return ctx.said; }};
    const call = (name, args) => use(name, args, ctx), did = () => desktop.log.filter(l => l.type).map(l => l.type), looks = () => desktop.log.filter(l => l.look).length;
    const form = [el('kolom', 'Nama', [0, 0, 100, 20]), el('kolom', 'Kota', [0, 30, 100, 20]), el('tombol', 'Lanjut', [0, 60, 50, 20]), el('tombol', 'Kirim', [60, 60, 50, 20])];
    const reset = isi => { Object.assign(desktop, {isi, app: 'Web'}); desktop.log.length = asked.length = 0; ctx.session = {}; ctx.said = 'yes'; };

    // Tangkapan layar untuk pengguna: tampil di percakapan, tidak dikirim ke otak
    reset(form); ok(!(await call('tampilkan_gambar', {})).ok, 'tanpa jendela obrolan alatnya tidak ada'); ctx.shows = true; ctx.blind = () => true;
    const photo = await call('tampilkan_gambar', {}); ok(photo.ok && photo.show?.data && !photo.image && photo.text.includes('Contoh') && !(await call('tampilkan_gambar', {letak: '/etc/passwd'})).ok, `gambar untuk pengguna: ${photo.text}`); delete ctx.shows; delete ctx.blind;
    // Layar tidak berubah: potret ikut dikirim. Berubah: tidak.
    reset(form); await call('lihat_jendela', {jendela: 'x'});
    let r = await call('klik', {nomor: 3});
    ok(r.image && r.text.includes('tidak berubah') && looks() === 3, `diam: ditunggu sekali lagi lalu dipotret (${looks()})`);
    const act = desktop.act; desktop.act = async a => { desktop.isi = [el('judul', 'Halaman dua'), ...form]; return act.call(desktop, a); };
    reset(form); await call('lihat_jendela', {jendela: 'x'});
    r = await call('klik', {nomor: 3});
    ok(!r.image && !r.text.includes('tidak berubah') && looks() === 2, 'berubah: langsung lanjut tanpa potret');
    ctx.blind = () => true; desktop.act = act; reset(form); await call('lihat_jendela', {jendela: 'x'});
    ok(!(await call('klik', {nomor: 3})).image && !(await call('perbesar', {nomor: 1})).ok, 'otak tanpa mata tidak dikirimi potret'); ctx.blind = undefined;
    const look = desktop.look; let busy = 3; desktop.look = async (...a) => ({...await look.apply(desktop, a), muat: busy-- > 0});
    reset(form); await call('klik', {nomor: 3}); await call('lihat_jendela', {jendela: 'x'}); busy = 3; desktop.log.length = 0;
    await call('gulir', {arah: 'bawah'}); eq(looks(), 4, 'menunggu halaman selesai dimuat'); desktop.look = look;

    // Perbesar: bagian di sekitar unsur, letak klik tidak berubah
    reset(form); await call('lihat_jendela', {jendela: 'x'}); const scale = ctx.session.view.scale;
    r = await call('perbesar', {nomor: 3, lebar: 100, tinggi: 50});
    eq([desktop.log.at(-1).part, !!r.image, ctx.session.view.scale === scale], [[-75, 20, 200, 100], true, true], 'bagian yang diperbesar');
    const file = `${GLib.get_tmp_dir()}/veno-${GLib.uuid_string_random()}.png`, pic = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, true, 8, 2000, 1000);
    pic.fill(0xff0000ff); pic.savev(file, 'png', [], []);
    const s = shrink(file, [1900, -20, 400, 100]);
    ok(s.width === 300 && s.height === 300 && !GLib.file_test(file, GLib.FileTest.EXISTS), `potongan tetap di dalam gambar: ${s.width}x${s.height}`);

    // Beruntun: unsur dicari lagi menurut namanya, tiap langkah lewat gerbang izin dan log
    desktop.act = async a => { if (a.type === 'type' && desktop.isi.length === 4) desktop.isi = [el('tombol', 'Hapus semua', [0, 0, 9, 9]), ...form]; return act.call(desktop, a); };
    reset(form); await call('lihat_jendela', {jendela: 'x'}); activity.kept.length = 0; desktop.log.length = 0;
    const step = (alat, isian) => ({alat, isian});
    r = await call('beruntun', {langkah: [step('ketik', {jendela: 'x', nomor: 1, teks: 'Fan'}), step('ketik', {jendela: 'x', nomor: 2, teks: 'Solo'}), step('klik', {nomor: 3})]});
    eq([r.ok, did(), desktop.log.filter(l => l.type === 'click').map(l => l.y)], [true, ['click', 'type', 'click', 'type', 'click'], [10, 40, 70]], 'nomor lama tetap menunjuk unsur yang benar walau daftarnya bergeser');
    eq(activity.kept.filter(e => e.tahap === 'selesai').map(e => e.alat), ['ketik', 'ketik', 'klik', 'beruntun'], 'tiap langkah tercatat');
    reset(form); await call('lihat_jendela', {jendela: 'x'}); ctx.said = 'no'; desktop.log.length = 0;
    r = await call('beruntun', {langkah: [step('klik', {nomor: 4}), step('klik', {nomor: 3})]});
    ok(!r.ok && r.text.includes('Berhenti di langkah 1') && !did().length && asked.length === 1, 'penolakan menghentikan sisanya');
    desktop.act = async a => { desktop.isi = [form[0]]; return act.call(desktop, a); }; reset(form); await call('lihat_jendela', {jendela: 'x'}); desktop.log.length = 0;
    r = await call('beruntun', {langkah: [step('klik', {nomor: 3}), step('klik', {nomor: 2})]});
    ok(!r.ok && r.text.includes('"Kota" sudah tidak ada') && did().length === 1, 'unsur yang hilang tidak ditebak');
    ok(!(await call('beruntun', {langkah: [step('jalankan', {}), step('klik', {})]})).ok, 'hanya alat tangan');
    desktop.act = act;

    // Konteks pengguna
    desktop.windows = async () => [{id: 1, judul: 'Veno', aplikasi: 'Veno', workspace: 1, fokus: true}, {id: 9, judul: 'Berita', aplikasi: 'Firefox', workspace: 1}];
    ok((await call('daftar_jendela', {})).text.includes('#9 Firefox: "Berita", workspace 1, terakhir dipakai pengguna'), 'jendela terakhir');
    reset(form); await call('lihat_jendela', {jendela: 'terakhir'}); eq(desktop.log[0].look, '#9', '"terakhir" bukan jendela Veno');
    ctx.clip = async primary => primary ? 'teks sorotan' : 'password: abc'; asked.length = 0;
    eq([(await call('baca_pilihan', {dari: 'disorot'})).text, asked.length], ['teks sorotan', 1], 'bertanya dan memperlihatkan isinya');
    settings.set_boolean('allow-clipboard', true); await call('baca_pilihan', {dari: 'disorot'}); eq(asked.length, 1, 'diizinkan terus');
    ctx.said = 'no'; ok(!(await call('baca_pilihan', {dari: 'papan klip'})).ok && asked.length === 2, 'yang mirip kata sandi tetap ditanyakan');
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan layar lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
exit(code);
