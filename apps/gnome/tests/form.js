// Tes formulir web dengan peramban tiruan: tidak ada yang terlewat, diperiksa ulang, dan izinnya tetap berlaku.
// gjs -m apps/gnome/tests/form.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {empty, text} from '../agent/form.js';
import {Skills} from '../agent/skills.js';
import {toolsFor, use} from '../agent/tools.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const field = (jenis, nama, more = {}) => ({jenis, nama, nilai: '', wajib: false, tampak: true, mati: false, kelompok: '', salah: false, asli: jenis === 'kotak pilihan', ...more});

async function main() {
    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity(), asked = [];
    settings.set_string('control', 'bebas');
    const ctx = {mode: 'chat', settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop, activity, session: {}, settle: 0, cancel: null, said: 'yes', approve: async r => { asked.push(r.title); return ctx.said; }};
    const call = (name, args) => use(name, {jendela: 'x', ...args}, ctx);
    let page, focus, site;
    const fresh = () => { site = 'contoh.id'; page = [field('kolom', 'Nama', {wajib: true}), field('kolom', 'Telepon', {pola: true}), field('kolom sandi', 'Sandi'), field('kotak pilihan', 'Kota', {nilai: 'Pilih', tampak: false}), field('tanggal', 'Lahir', {tampak: false}), field('pilihan', 'Pria', {kelompok: 'JK', tampak: false}), field('pilihan', 'Wanita', {kelompok: 'JK', tampak: false}), field('centang', 'Setuju syarat', {tampak: false}), field('kolom', 'Pesan', {tampak: false})].map((f, i) => ({...f, urut: i + 1})); asked.length = desktop.log.length = 0; ctx.session = {}; ctx.said = 'yes'; };
    // Meniru halaman: Telepon menolak isian langsung, Kota hanya mengenal dua pilihan.
    desktop.onForm = ({aksi, situs, isian = []}) => {
        const hasil = isian.map(i => {
            const f = page.find(q => q.urut === i.urut && q.nama === i.nama);
            if (!f || situs !== site) return {urut: i.urut, ok: false, pesan: 'sudah berganti', ketik: ''};
            if (aksi === 'fokus') { focus = f; return {urut: i.urut, ok: true, pesan: '', ketik: i.nilai}; }
            if (!f.pola) f.nilai = ['centang', 'pilihan'].includes(f.jenis) ? i.nilai === 'ya' ? 'ya' : '' : i.nilai;
            return {urut: i.urut, ok: true, pesan: '', ketik: ''};
        });
        return {situs: site, kolom: page.map(f => ({...f})), tombol: ['Kirim'], hasil};
    };
    const act = desktop.act.bind(desktop); desktop.act = async a => { if (a.type === 'type') focus.nilai = focus.nama === 'Kota' ? ['Solo', 'Jakarta'].find(k => k.toLowerCase().startsWith(a.text.toLowerCase())) ?? focus.nilai : a.text; return act(a); };

    fresh(); ok(!(await call('isi_formulir', {isian: [{nomor: 1, nilai: 'x'}]})).ok, 'harus dibaca dulu');
    let r = await call('baca_formulir');
    ok(r.text.includes('[9] kolom "Pesan": KOSONG (di luar layar)') && r.text.includes('MASIH KOSONG 6') && r.text.includes('Nama (wajib)') && r.text.includes('Tombol di formulirnya: Kirim'), `yang di luar layar ikut: ${r.text}`);
    r = await call('isi_formulir', {isian: [{nomor: 1, nilai: 'Budi'}, {nomor: 2, nilai: '0811'}]});
    ok(r.ok && page[1].nilai === '0811' && r.text.includes('2 dari 2') && r.text.includes('MASIH KOSONG 4'), `yang tersisa disebut, dan kolom berpola diketik: ${r.text}`);
    r = await call('isi_formulir', {isian: [{nomor: 4, nilai: 'jakarta'}, {nomor: 5, nilai: '1990-02-28'}, {nomor: 6, nilai: true}, {nomor: 8, nilai: 'ya'}, {nomor: 9, nilai: 'Halo\ndunia'}]});
    page[8].nilai = 'Halo dunia'; ok(r.ok && r.text.includes('5 dari 5') && r.text.includes('Semua isian sudah terisi') && page[3].nilai === 'Jakarta', `lengkap: ${r.text}`); eq(asked, ['Ubah "Setuju syarat" menjadi "ya"?'], 'menyetujui syarat ditanyakan');
    ok(desktop.log.every(l => !l.type || l.type === 'type') && !desktop.log.some(l => l.enter), 'tidak ada klik, dan tidak dikirim');

    fresh(); await call('baca_formulir'); ok(!(await call('isi_formulir', {isian: [{nomor: 3, nilai: 'rahasia'}]})).ok && !page[2].nilai, 'kata sandi tidak diisi');
    r = await call('isi_formulir', {isian: [{nomor: 4, nilai: 'Zamrud'}]}); ok(!r.ok && r.text.includes('tidak ada pilihan "Zamrud"'), 'pilihan yang tidak ada dilaporkan gagal');
    ctx.said = 'no'; r = await call('isi_formulir', {isian: [{nomor: 1, nilai: 'a'}, {nomor: 8, nilai: 'ya'}]}); ok(!r.ok && !page[0].nilai && !page[7].nilai, 'ditolak: tidak ada yang diisi');
    ctx.said = 'yes'; for (const isian of [[], 'x', [{nomor: 99, nilai: 'a'}], [{nomor: 1}]]) ok(!(await call('isi_formulir', {isian})).ok, `isian keliru: ${JSON.stringify(isian)}`);
    site = 'jahat.id'; ok(!(await call('isi_formulir', {isian: [{nomor: 1, nilai: 'a'}]})).ok && !page[0].nilai, 'halaman yang berganti tidak diisi');
    fresh(); await call('baca_formulir'); page[0].nama = 'Nomor kartu'; r = await call('isi_formulir', {isian: [{nomor: 1, nilai: 'Budi'}]}); ok(!r.ok && !page[0].nilai, 'isian yang berubah tidak diisi');

    eq(empty([field('pilihan', 'A', {kelompok: 'g', nilai: 'ya'}), field('pilihan', 'B', {kelompok: 'g'}), field('centang', 'Kabar'), field('centang', 'Syarat', {wajib: true}), field('kolom', 'K', {mati: true})]).map(f => f.nama), ['Syarat'], 'yang benar-benar kosong');
    ok(text({kolom: [], tombol: [], situs: ''}).includes('Tidak ada isian'), 'tanpa formulir');
    ok(!JSON.stringify(activity.list()).includes('Budi') && activity.list().some(e => e.sasaran === '2 isian'), 'isinya tidak masuk log');
    const names = more => toolsFor({...ctx, ...more}).map(t => t.name); ok(names().includes('isi_formulir') && !names({quiet: true}).includes('isi_formulir'), 'tidak dipakai tanpa ditonton'); settings.set_string('control', 'mati'); ok(!names().includes('baca_formulir'), 'mati bersama izin memakai komputer'); settings.set_string('control', 'bebas');
    const look = desktop.look; desktop.look = async (...a) => ({...await look.apply(desktop, a), bawah: ['Alamat', 'Kota']}); r = await call('lihat_jendela'); ok(r.text.includes('BELUM TERLIHAT, masih ada 2 isian di luar layar: Alamat, Kota'), 'lihat_jendela memperingatkan');
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan formulir lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
exit(code);
