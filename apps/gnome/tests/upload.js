// Tes paket video dan pemilihan berkas, dengan desktop tiruan.
// gjs -m apps/gnome/tests/upload.js
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {exit} from 'system';
import {loadSettings} from '../settings.js';
import {Store} from '../store.js';
import {Activity} from '../agent/activity.js';
import {FakeDesktop} from '../agent/desktop.js';
import {pressing} from '../agent/gate.js';
import {Skills} from '../agent/skills.js';
import {toolsFor, use} from '../agent/tools.js';
import {contents, inspect, parse, search, text} from '../agent/upload.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const META = '=== JUDUL ===\r\nPipa 3 × 4: mampet?\r\n\r\n=== DESKRIPSI ===\r\nBaris satu.\r\n\r\nBab:\r\n0:00 Awal\r\nAcuan: SNI\r\n\r\n=== TAG ===\r\npipa, #tukang, pipa, SNI 8153\r\n';

async function main() {
    const p = parse(META);
    eq([p.judul, p.deskripsi, p.tag], ['Pipa 3 × 4: mampet?', 'Baris satu.\n\nBab:\n0:00 Awal\nAcuan: SNI', 'pipa, tukang, SNI 8153'], 'bentuk Indonesia, dengan CRLF');
    const e = parse('TITLE:\nSatu | Ep 1\n\nDESCRIPTION:\nIsi.\nCatatan: tetap\nA = ya\n\nTAGS:\na b, c'); eq([e.judul, e.deskripsi, e.tag], ['Satu | Ep 1', 'Isi.\nCatatan: tetap\nA = ya', 'a b, c'], 'bentuk Inggris');
    eq(inspect(p), {holes: [], notes: []}, 'paket yang beres');
    const g = inspect(parse(`${META}=== GANTI DULU SEBELUM UPLOAD ===\nGANTI-LINK-LONG-04`)); ok(!g.holes.length && g.notes[0].includes('sudah tidak ada di judul'), 'catatan tersisa, tetapi teksnya sudah diganti');
    eq(inspect(parse(META.replace('Baris satu.', 'Lihat GANTI-LINK-LONG-04 [LINK VIDEO]'))).holes, ['GANTI-LINK-LONG-04', '[LINK VIDEO]'], 'teks pengganti ditemukan');
    ok(inspect(parse('TITLE:\nJangan ganti oli dulu\nDESCRIPTION:\nMengganti-ganti\nTAGS:\nx')).holes.length === 0, 'kata biasa bukan teks pengganti');
    const long = inspect({judul: 'x'.repeat(101), deskripsi: '<b>', tag: '', lain: {}}).notes.join(' '); ok(long.includes('101 dari 100') && long.includes('tag tidak ada') && long.includes('< atau >'), 'batas YouTube');

    const root = GLib.dir_make_tmp('veno-paket-XXXXXX'), put = (path, text = 'isi') => { GLib.mkdir_with_parents(GLib.path_get_dirname(`${root}/${path}`), 0o755); GLib.file_set_contents(`${root}/${path}`, text); };
    put('out/pipa-01/meta.txt', META); put('out/pipa-01/pipa-01.mp4'); put('out/pipa-01/pipa-01-thumbnail.png'); put('out/pipa-01/lain.png'); put('out/pipa-01/kosong.mp4', '');
    put('out/pipa-01-b/meta.txt', META.replace('Baris satu.', 'GANTI-LINK-1')); put('out/pipa-01-b/a.mp4'); put('out/pipa-01-b/b.mp4'); put('node_modules/pipa-01/meta.txt', META); put('.rahasia/meta.txt', META); put('.rahasia/x.mp4'); put('kunci.pem');
    const dir = `${root}/out/pipa-01`;
    const c = contents(dir); eq([c.video, c.thumbnail], [`${dir}/pipa-01.mp4`, `${dir}/pipa-01-thumbnail.png`], 'video dan thumbnail dari nama foldernya');
    eq(contents(`${root}/out/pipa-01-b`).video, null, 'dua calon sama kuat tidak ditebak');
    eq(await search('pipa-01', [root]), [dir], 'nama persis menang, node_modules dilewati'); eq((await search('pipa', [root])).length, 2, 'semua yang cocok'); eq(await search('zzz', [root]), [], 'tidak ada');

    const settings = loadSettings(Gio.memory_settings_backend_new()), desktop = new FakeDesktop(), activity = new Activity(), asked = [];
    settings.set_string('control', 'bebas');
    const ctx = {mode: 'chat', settings, store: new Store(), skills: new Skills(settings, '/tidak/ada'), desktop, activity, session: {}, settle: 0, cancel: null, said: 'yes', approve: async r => { asked.push(`${r.title} ${r.detail ?? ''}`); return ctx.said; }};
    const call = (name, args) => use(name, args, ctx);
    // Meniru dialog GNOME: Enter pertama menuju berkasnya, Enter kedua memilihnya. accept: situsnya menerima jenis berkas itu.
    let open = false, typed = '', enters = 0, accept = true, appears = true, induk = 7;
    desktop.windows = async () => [...open ? [{id: 9, judul: 'File Upload', aplikasi: 'Files', ...induk === undefined ? {} : {induk}}] : [], {id: 7, judul: 'Contoh', aplikasi: 'Firefox', ...induk === undefined ? {} : {induk: null}}];
    const act = desktop.act.bind(desktop); desktop.act = async a => {
        if (a.type === 'click' && appears) { open = true; enters = 0; typed = ''; }
        if (a.query === '#9' && a.type === 'type') typed = a.text;
        if (a.query === '#9' && a.keys === 'enter' && accept && typed && ++enters === 2) open = false;
        if (a.keys === 'esc') open = false;
        return act(a);
    };
    ok(!(await call('pilih_berkas', {nomor: 3, berkas: '@video'})).ok, 'belum melihat jendelanya'); await call('lihat_jendela', {jendela: 'x'});
    ok((await call('pilih_berkas', {nomor: 3, berkas: '@video'})).text.includes('baca_paket_video'), 'belum ada paket');
    ctx.said = 'no'; ok(!(await call('baca_paket_video', {folder: dir})).ok && !ctx.session.pack, 'ditolak: tidak dibaca'); ctx.said = 'yes';
    let r = await call('baca_paket_video', {folder: dir}); ok(r.ok && r.text.includes('Judul: Pipa 3 × 4') && r.text.includes('pilih_berkas') && r.text.includes('Audiens'), `paket dan langkahnya: ${r.text}`);
    asked.length = 0; await call('baca_paket_video', {folder: dir}); eq(asked, [], 'cukup ditanya sekali per obrolan'); delete ctx.session.packs; ctx.asked = 'tolong upload video pipa-01'; await call('baca_paket_video', {folder: dir}); eq(asked, [], 'diminta mengunggah: langsung dibaca'); ctx.asked = ''; ok(!(await call('baca_paket_video', {folder: `${root}/.rahasia`})).ok, 'folder tersembunyi ditolak');

    desktop.log.length = 0; r = await call('pilih_berkas', {nomor: 3, berkas: '@video'});
    ok(r.ok && typed === `${dir}/pipa-01.mp4` && asked.length === 1 && asked[0].includes('pipa-01.mp4'), `terpilih setelah disetujui: ${r.text}`);
    ok(desktop.log.filter(a => a.type).every((a, i) => i === 0 ? a.type === 'click' : a.query === '#9'), 'ketikan hanya ke dialognya');
    ok(asked[0].includes('pipa-01-thumbnail.png'), 'thumbnailnya disebut di persetujuan yang sama'); asked.length = 0; induk = undefined; ok((await call('pilih_berkas', {nomor: 3, berkas: '@thumbnail'})).ok, 'ekstensi lama: jendela yang baru muncul'); eq(asked, [], 'satu persetujuan untuk seluruh paket'); induk = 7;
    ctx.said = 'no'; desktop.log.length = 0; r = await call('pilih_berkas', {nomor: 3, berkas: '@video'}); ok(!r.ok && !desktop.log.some(a => a.type), 'ditolak: tidak ada yang diklik'); ctx.said = 'yes';
    accept = false; r = await call('pilih_berkas', {nomor: 3, berkas: '@video'}); ok(!r.ok && !open && r.text.includes('tidak diterima'), 'jenis yang tidak cocok: dialognya ditutup lagi'); accept = true;
    asked.length = 0; for (const [berkas, why] of [[`${root}/kunci.pem`, 'kunci'], [`${root}/.rahasia/x.mp4`, 'tersembunyi'], [`${dir}/tidak-ada.mp4`, 'tidak ada'], [`${dir}/kosong.mp4`, 'kosong'], ['pipa-01.mp4', 'letak relatif'], [dir, 'folder']]) ok(!(await call('pilih_berkas', {nomor: 3, berkas})).ok, `ditolak: ${why}`);
    GLib.spawn_command_line_sync(`ln -s ${root}/kunci.pem ${dir}/tipu.mp4`); ok(!(await call('pilih_berkas', {nomor: 3, berkas: `${dir}/tipu.mp4`})).ok, 'tautan ke berkas kunci'); eq(asked, [], 'yang terlarang tidak pernah ditawarkan'); ok(!(await call('pilih_berkas', {nomor: 2, berkas: '@video'})).ok, 'bukan tombol');

    const look = desktop.look; desktop.look = async (...a) => ({...await look.apply(desktop, a), title: 'Channel content - YouTube Studio'}); ctx.session.handed = null; await call('lihat_jendela', {jendela: 'x'}); ctx.asked = 'tolong unggah video ini'; ctx.said = 'no'; asked.length = 0;
    ok((await call('pilih_berkas', {nomor: 3, berkas: '@video'})).ok && !asked.length, 'paket yang diminta diunggah langsung dipilih di Studio'); ctx.asked = ''; ctx.session.handed = null; ok(!(await call('pilih_berkas', {nomor: 3, berkas: '@video'})).ok && asked.length === 1, 'tanpa permintaan tetap ditanyakan'); desktop.look = look; ctx.said = 'yes'; ctx.session.handed = null; await call('lihat_jendela', {jendela: 'x'});
    for (const t of ['Judul: Satu\nDeskripsi: Dua\nTag: a, b', '**Title:** Satu\n**Description:** Dua\n**Tags:** a, b', '# Judul\nSatu\n# Deskripsi\nDua\n# Tag\na, b']) { const q = parse(t); eq([q.judul, q.deskripsi, q.tag], ['Satu', 'Dua', 'a, b'], `bentuk longgar: ${t}`); }
    eq(parse('JUDUL: Satu\nDESKRIPSI: Dua\nTag: tetap isi').deskripsi, 'Dua\nTag: tetap isi', 'bentuk baku tidak dilonggarkan');
    ok(text({...ctx.session.pack, secs: 1100}).includes('19 menit') && !text({...ctx.session.pack, secs: 60, thumbnail: null}).includes('TERVERIFIKASI: '), 'kebutuhan verifikasi disebut sebelum mengunggah');

    { const was = ctx.session.pack, mode = ctx.mode; Object.assign(ctx, {mode: 'work', folder: dir}); asked.length = 0; ok((await call('baca_paket_video', {folder: '.'})).ok && (await call('baca_paket_video', {folder: 'pipa-01.mp4'})).ok && !asked.length && ctx.session.pack.dir === dir, 'nama relatif dicari di folder kerja'); Object.assign(ctx, {mode, folder: undefined}); ctx.session.pack = was; }

    // Teks paket masuk utuh ke formulir tanpa lewat otaknya.
    const page = ['Title', 'Description', 'Tags'].map((nama, i) => ({jenis: 'kolom', nama, nilai: '', wajib: false, tampak: true, mati: false, kelompok: '', salah: false, asli: false, urut: i + 1})), filled = {}; let focus;
    desktop.onForm = ({aksi, isian = []}) => ({kolom: page.map(f => ({...f, nilai: f.nilai.slice(0, 300)})), hasil: isian.map(i => { if (aksi === 'fokus') focus = i; else { page[i.urut - 1].nilai = i.nilai; filled[i.nama] = i.nilai; } return {urut: i.urut, ok: true, pesan: '', ketik: aksi === 'fokus' ? i.nilai : ''}; })});
    const before = desktop.act; desktop.act = async a => { if (a.type === 'type' && focus) filled[focus.nama] = a.text; return before(a); };
    const fill = () => call('isi_formulir', {jendela: 'x', isian: [{nomor: 1, nilai: '@judul'}, {nomor: 2, nilai: '@deskripsi'}, {nomor: 3, nilai: '@tag'}]});
    await call('baca_formulir', {jendela: 'x'}); r = await fill(); eq(filled, {Title: p.judul, Description: p.deskripsi, Tags: `${p.tag},`}, 'teks utuh, tag diketik dengan koma penutup'); ok(r.ok && r.text.includes('3 dari 3'), r.text);
    focus = null; await call('isi_formulir', {jendela: 'x', isian: [{nomor: 3, nilai: 'satu, dua'}]}); eq(filled.Tags, 'satu, dua,', 'daftar tag yang ditulis otaknya sendiri juga diketik');
    await call('baca_paket_video', {folder: `${root}/out/pipa-01-b`}); ctx.said = 'no'; asked.length = 0; ok(!(await fill()).ok && asked[0].includes('GANTI-LINK-1'), 'teks yang belum diganti ditanyakan dulu'); ctx.said = 'yes';

    const b = nama => ({jenis: 'tombol', nama}); ok(pressing(b('Jadwalkan'), 'x') && pressing(b('Schedule'), 'x') && pressing(b('Save'), 'Channel content - YouTube Studio') && !pressing(b('Save'), 'Editor') && !pressing(b('Berikutnya'), 'YouTube Studio'), 'menjadwalkan ditanyakan');
    // Menerbitkan: langsung bila memang diminta, hanya untuk video yang baru dipilih, dan hanya sekali.
    {
        const was = desktop.look; let title = 'Channel content - YouTube Studio', tombol = 'Publish';
        desktop.look = async (...a) => { const v = await was.apply(desktop, a); return {...v, title, isi: v.isi.map(i => i.nama === 'Kirim' ? {...i, nama: tombol} : i)}; };
        const go = async (asks, {due = true, name = 'Publish', at = 'Channel content - YouTube Studio', times = 1} = {}) => {
            [title, tombol] = [at, name]; ctx.said = 'no'; ctx.asks = asks; ctx.session.sent = 0; ctx.session.due = null; await call('lihat_jendela', {jendela: 'x'});
            if (due) ctx.session.due = {window: ctx.session.view.id, taps: 0};
            asked.length = 0; for (let i = 0; i < times; i++) await call('klik', {nomor: 3}); return asked.length;
        };
        const up = ['buat video lalu upload ke youtube'];
        eq([await go(up), await go(up, {times: 2}), await go(up, {due: false}), await go(['halo']), await go([...up, 'jangan publish dulu'])], [0, 1, 1, 1, 1], 'terbit tanpa ditanya hanya bila diminta, sekali');
        eq([await go(up, {at: 'Toko'}), await go(up, {name: 'Delete'}), await go(up, {name: 'Schedule'}), await go(['upload, jadwalkan besok jam 7'], {name: 'Schedule', times: 2}), await go(['upload, jadwalkan besok jam 7'])], [1, 1, 1, 0, 1], 'situs, tombol, dan waktu yang tidak sesuai ditanyakan');
        const all = ['saya izinkan semua']; eq([await go(all, {due: false, name: ''}), await go(all, {due: false, name: '', at: 'WhatsApp'}), await go(all, {due: false, name: 'Bayar'})], [0, 1, 1], 'izin penuh tidak mencakup pesan dan pembayaran');
        tombol = 'Select files'; title = 'Channel content - YouTube Studio'; Object.assign(ctx, {asks: up, asked: up[0]}); ctx.session.handed = ctx.session.due = null; await call('baca_paket_video', {folder: dir}); await call('lihat_jendela', {jendela: 'x'}); ok((await call('pilih_berkas', {nomor: 3, berkas: '@video'})).ok && ctx.session.due?.window === ctx.session.view.id, 'video yang dipilih ditandai');
        desktop.look = was; delete ctx.asks; ctx.asked = ''; ctx.said = 'yes';
    }
    const names = more => toolsFor({...ctx, ...more}).map(t => t.name); ok(names().includes('pilih_berkas') && !names({quiet: true}).includes('pilih_berkas'), 'tidak dipakai tanpa ditonton'); settings.set_string('control', 'mati'); ok(!names().includes('pilih_berkas'), 'ikut izin memakai komputer');
    ok(!JSON.stringify(activity.list()).includes('Baris satu'), 'isinya tidak masuk log');
    GLib.spawn_command_line_sync(`rm -r -- ${root}`);
}
const loop = GLib.MainLoop.new(null, false);
let code = 1;
main().then(() => { print(`${n} pemeriksaan unggah lolos`); code = 0; }, e => printerr(`${e}\n${e.stack}`)).finally(() => loop.quit());
loop.run();
exit(code);
