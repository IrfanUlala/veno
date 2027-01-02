// Daftar alat yang boleh dipakai otak Veno. Izin diperiksa di sini, bukan dititipkan pada modelnya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {KINDS, looksSecret} from '../store.js';
import {target} from './activity.js';
import {N, S, T} from './def.js';
import {picture} from './attach.js';
import * as files from './files.js';
import * as form from './form.js';
import * as gerak from './gerak.js';
import * as git from './git.js';
import * as habit from './habit.js';
import * as health from './health.js';
import * as jobs from './jobs.js';
import * as links from './links.js';
import * as peta from './peta.js';
import * as project from './project.js';
import * as recall from './recall.js';
import * as scout from './scout.js';
import * as upload from './upload.js';
import * as wants from './wants.js';
import {write} from './backup.js';
import {computerGuide} from './guide.js';
import {fix, linter, splices} from './mend.js';
import {PICTURE, checkPlan, planText} from './loop.js';
import {allows, answered, freed} from './consent.js';
import {BROWSER, keying, needsFocus, pointing, pressing, seeks, told} from './gate.js';
import {SECRET, Tail, caged, history, needsRoot, peeks, risky, run, secrets, shell, sleep} from './run.js';
import {list} from './screen.js';
import * as web from './web.js';

// Alat yang membawa masuk tulisan orang lain, selain isi jendela (lihat show). Sesudahnya ctx.session.luar menyala: tulisan itu bisa menyuruh Veno menitipkan data di sebuah alamat.
const FOREIGN = new Set(['cari_web', 'baca_web', 'daftar_jendela', 'baca_pilihan', 'perbesar', 'baca_formulir', 'isi_formulir', 'cari_dokumen', 'buka_dokumen', 'cari_alat', 'pakai_alat', 'panggil_api', 'lihat_github']);
const foreign = (name, args) => FOREIGN.has(name) || name === 'jalankan' && args?.internet === true;
// Alamat yang boleh dibuka tanpa bertanya: dari pengguna, hasil pencarian, atau tautan halaman yang sudah dibaca. Lampiran tidak dihitung sebagai ucapan pengguna.
function trusted(url, host, {session, asks, asked}) {
    const said = (asks ?? [asked ?? '']).join('\n');
    return !session.luar && web.simple(url) || !!session.known?.some(k => web.bare(k) === web.bare(url)) || web.mentioned(host, said) || web.named(host, said) || !!session.hosts?.includes(host);
}
// Menanyakan sebuah alamat. Yang disetujui tidak ditanyakan lagi.
async function vouch(url, host, ctx, always = true) {
    const said = await ctx.approve({title: 'Buka alamat ini?', detail: url, note: ctx.session.luar ? 'Veno sudah membaca isi dari luar, dan alamat ini tidak berasal dari Anda. Periksa apakah ada data Anda di dalamnya.' : null, always: always ? 'Izinkan situs ini di obrolan ini' : null});
    if (said === 'always') (ctx.session.hosts ??= []).push(host); else if (said !== 'no') (ctx.session.known ??= []).push(url);
    return said !== 'no';
}

// Pengaturan yang boleh diubah lewat obrolan: hanya tubuh, bahasa, dan interaksi. Kunci, otak, dan izin tidak pernah.
export const TUNABLE = {
    'body-size': [.7, 1.3], 'body-speed': [.5, 1.5], 'body-color': ['biru', 'merah', 'hijau', 'ungu', 'emas', 'putih', 'toska', 'jingga', 'mawar', 'limau', 'nila', 'perak'], outings: ['jarang', 'sedang', 'sering'],
    typing: ['diam', 'intip', 'usil'], chatter: ['diam', 'jarang', 'biasa'], language: ['en', 'id'], 'follow-language': 'bool',
    startle: 'bool', social: 'bool', draggable: 'bool', 'ctrl-strike': 'bool', 'watch-comments': 'bool',
};
const WINDOW = 'Bagian dari judul jendela, nama aplikasi, nomor jendelanya, atau "terakhir" untuk jendela yang terakhir dipakai pengguna';
const HANDS = ['klik', 'ketik', 'tekan', 'gulir'];
// Tanda sebuah perintah gagal karena tidak ada jaringan.
const OFFLINE = /could not resolve|network is unreachable|temporary failure in name resolution|name or service not known|ENOTFOUND|EAI_AGAIN|ENETUNREACH|issue establishing a connection|failed to fetch .{0,80}(font|https?:)/i;
const MAX = 40000;
const clip = t => t.length > MAX ? `${t.slice(0, MAX)}\n… ${t.length - MAX} huruf berikutnya dipotong` : t;

// Kelompok alat di berkas lain. Masing-masing: tools(ctx), say (kalimat untuk pengguna), aim (sasaran untuk log), dan run.
const MORE = [form, upload, recall, health, habit, wants, links, files, jobs, gerak, git, scout, project, peta];
const INSIDE = [files, jobs, gerak, git]; // bekerja di folder kerja
// Saat tidak ada yang menonton (tugas terjadwal), Veno tidak menyentuh penunjuk, papan ketik, dan jendela pengguna.
export const LOUD = new Set(['lihat_jendela', 'klik', 'ketik', 'tekan', 'gulir', 'perbesar', 'beruntun', 'fokus_jendela', 'tutup_jendela', 'pindah_workspace', 'baca_pilihan', 'buka_web', 'ubah_pengaturan', 'pakai_alat', 'baca_formulir', 'isi_formulir', 'baca_paket_video', 'pilih_berkas', 'pelajari_aplikasi']);

// Yang harus bergantian antar percakapan (giliran.js), dan yang menunjuk ke unsur atau isi jendela yang terakhir dilihat.
export const SCREEN = new Set([...LOUD, 'buka_aplikasi']);
const AIMED = new Set(['klik', 'ketik', 'tekan', 'gulir', 'perbesar', 'beruntun', 'pilih_berkas']);
// Layarnya sempat dipakai percakapan lain sejak terakhir dilihat. turn: giliran yang sekarang. Hasil: penjelasan untuk modelnya, atau null.
export function outdated(name, {view, form, layar}, turn) {
    const old = AIMED.has(name) ? view && layar?.view !== turn : name === 'isi_formulir' && form && layar?.form !== turn;
    return old ? `Belum dijalankan: layar sempat dipakai percakapan lain sejak terakhir kamu melihatnya, jadi isinya bisa sudah berubah. Panggil "${name === 'isi_formulir' ? 'baca_formulir' : 'lihat_jendela'}" dulu, lalu lanjutkan dari keadaannya sekarang.` : null;
}

// Di dalam proyek alat layar dan alat pribadi disembunyikan di balik "alat_lain", supaya daftar yang dibaca model tetap pendek.
const ASIDE = new Set([...LOUD, 'daftar_jendela', 'buka_aplikasi', 'tubuh', 'periksa_diri', 'jadwal', 'cari_dokumen', 'buka_dokumen']);
ASIDE.delete('pakai_alat');
// Di obrolan umum alat layar sering dipakai, jadi yang disembunyikan hanya yang jarang.
const RARE = new Set(['baca_formulir', 'isi_formulir', 'baca_paket_video', 'pilih_berkas', 'jadwal', 'pelajari_aplikasi']);
const aside = ctx => ctx.mode === 'work' ? ASIDE : RARE;
// Yang diperlihatkan ke modelnya. Alat yang tersembunyi tetap lewat pintu izin yang sama.
export const shown = ctx => toolsFor(ctx).filter(t => ctx.scouting || !aside(ctx).has(t.name));
// Membuka bungkus "alat_lain" dan membetulkan bentuk panggilannya. Hasil: {name, args, why?}
export function prepare(name, args, ctx) {
    const r = unwrap(name, args, ctx);
    return {...r, args: aimed(r.name, r.args, ctx)};
}
// Jendela yang tidak disebut berarti jendela yang terakhir dilihat; untuk melihat, boleh juga yang terakhir dipakai pengguna.
function aimed(name, args, {session}) {
    if (!args || args.jendela || !/^(lihat_jendela|tekan|ketik|baca_formulir)$/.test(name)) return args;
    const jendela = session?.opened ?? session?.view?.id ?? (/^(lihat|baca)/.test(name) ? 'terakhir' : null);
    return jendela ? {...args, jendela} : args;
}
function unwrap(name, args, ctx) {
    const defs = toolsFor(ctx);
    if (name === 'alat_lain' && args?.nama) { name = args.nama; args = typeof args.isian === 'string' ? fix('alat_lain', args, defs).args.isian : args.isian ?? {}; }
    return fix(name, args, defs);
}

export function toolsFor(ctx) {
    const {mode, settings, skills} = ctx;
    const list = [
        T('cari_web', 'Mencari di internet. Hasilnya dikembalikan kepadamu dan halaman pencariannya juga dibuka di peramban pengguna. Pakai ini setiap kali pengguna minta dicarikan sesuatu atau butuh informasi terbaru.',
            {kata: S('Kata pencarian'), tampilkan: {type: 'boolean', description: 'Buka juga di peramban. Bawaannya ya; isi false untuk pencarian lanjutan'}}, ['kata']),
        T('baca_web', 'Membaca isi sebuah halaman web sebagai teks, tanpa login.', {alamat: S('Alamat halaman, atau nomor dari hasil cari_web terakhir')}),
        T('buka_web', 'Membuka sebuah alamat web di peramban pengguna, sebagai tab baru.', {alamat: S('Alamat halaman, atau nomor dari hasil cari_web terakhir')}),
        T('buka_aplikasi', 'Membuka aplikasi yang terpasang, atau "browser" dan "file" untuk aplikasi bawaannya. Bila aplikasinya sudah terbuka, jendela lamanya yang dibawa ke depan kecuali "baru" diisi true.',
            {nama: S('Nama aplikasi'), baru: {type: 'boolean', description: 'Buka jendela baru walau aplikasinya sudah terbuka'}}, ['nama']),
        T('daftar_jendela', 'Melihat jendela yang sedang terbuka beserta nomornya.'),
        T('baca_pilihan', 'Membaca teks yang sedang disorot pengguna atau isi papan klipnya. Pakai saat ia menyebut "ini", "teks ini", atau "yang kusalin".', {dari: S('Sumbernya', {enum: ['disorot', 'papan klip']})}),
        T('fokus_jendela', 'Membawa sebuah jendela ke depan.', {cari: S(WINDOW)}),
        T('tutup_jendela', 'Menutup jendela. Pengguna mengonfirmasi sendiri di layar.', {cari: S(WINDOW)}),
        T('pindah_workspace', 'Berpindah workspace.', {ke: S('Nomor workspace, atau "kanan" atau "kiri"')}),
        T('tubuh', 'Menggerakkan tubuhmu sendiri di desktop: tidur bila diminta tidak mengganggu, bangun, ke sarang, atau menunjukkan perasaan.',
            {aksi: S('Yang dilakukan', {enum: ['tidur', 'bangun', 'sarang', 'senang', 'marah', 'bingung', 'penasaran', 'capek', 'bosan', 'gembira', 'malu', 'bangga', 'sedih', 'meregang']})}),
        T('ubah_pengaturan', `Mengubah pengaturan tubuh, bahasa, atau interaksimu. Pilihan: ${Object.entries(TUNABLE).map(([k, v]) => `${k} (${v === 'bool' ? 'true/false' : typeof v[0] === 'number' ? `${v[0]} sampai ${v[1]}` : v.join('/')})`).join('; ')}.`,
            {nama: S('Nama pengaturan', {enum: Object.keys(TUNABLE)}), nilai: S('Nilai baru')}),
        T('ingat', 'Menyimpan satu fakta singkat tentang pengguna ke ingatan jangka panjang. Jangan simpan kata sandi, kunci, atau hal yang hanya berlaku sebentar.', {isi: S('Faktanya, satu kalimat'), jenis: S('Jenisnya. "keputusan" untuk hal yang sudah diputuskan pengguna beserta alasannya', {enum: Object.keys(KINDS)}),
            menggantikan: S('Bila fakta ini memperbarui ingatan lama: teks lamanya, persis seperti yang tertulis'), ...mode === 'work' ? {lingkup: S('"folder ini" bila hanya berlaku untuk proyek ini', {enum: ['umum', 'folder ini']})} : {}}, ['isi', 'jenis']),
        T('lupakan', 'Menghapus ingatan yang diminta pengguna untuk dilupakan.', {isi: S('Teks ingatannya, persis seperti yang tertulis')}),
        T('rencana', 'Menyusun atau memperbarui rencana untuk tugas yang butuh tiga langkah atau lebih. Pengguna melihatnya. Kirim seluruh daftarnya setiap kali, dengan kalimat langkah yang sama. Tandai "selesai" hanya setelah kamu memeriksa hasilnya sendiri. Panggil bersama alat berikutnya, jangan sendirian.',
            {langkah: {type: 'array', description: '2 sampai 7 langkah', items: {type: 'object', required: ['isi', 'status'], properties: {isi: S('Langkahnya, satu kalimat pendek'), status: S('Keadaannya', {enum: ['belum', 'jalan', 'selesai', 'batal']}), bukti: S('Wajib untuk "selesai": apa yang kamu lihat sebagai bukti. Untuk "batal": alasannya')}}}}),
    ];
    const nomor = {type: 'integer', description: 'Nomor unsur dari lihat_jendela terakhir'}, nama = S('Pengganti "nomor": nama unsurnya, persis seperti di peta aplikasi'), titik = d => ({type: 'integer', description: d});
    if (settings.get_string('control') !== 'mati') list.push(
        T('lihat_jendela', 'Melihat isi sebuah jendela: teksnya dan daftar unsur bernomor (tombol, kolom, tautan) yang bisa dipakai di klik, ketik, dan gulir. Selalu panggil ini sebelum mengklik.',
            {jendela: S(WINDOW), gambar: {type: 'boolean', description: 'Sertakan potret jendelanya. Perlu untuk kanvas, gambar, atau unsur yang tidak ada di daftar'}, tunggu: {type: 'integer', description: 'Paling lama berapa detik menunggu isinya berubah atau selesai dimuat, 0 sampai 10. Kembali lebih cepat begitu siap'}}, ['jendela']),
        T('klik', 'Mengklik di jendela yang terakhir dilihat, lalu mengembalikan isinya yang baru. Isi "nomor", atau "x" dan "y" dari potretnya.',
            {nomor, nama, x: titik('Titik mendatar di potret'), y: titik('Titik tegak di potret'), ganda: {type: 'boolean', description: 'Klik dua kali'}, kanan: {type: 'boolean', description: 'Klik kanan'}}, []),
        T('ketik', 'Mengetik teks di jendela aplikasi. Isi "nomor" untuk mengklik kolomnya dulu. Tidak untuk kata sandi.',
            {jendela: S(WINDOW), teks: S('Teks yang diketik, paling banyak 2000 huruf'), nomor, nama, ganti: {type: 'boolean', description: 'Ganti seluruh isi lamanya'}, enter: {type: 'boolean', description: 'Tekan Enter di akhir'}}, ['jendela', 'teks']),
        T('tekan', 'Menekan tombol atau pintasan di jendela aplikasi, misalnya "enter", "ctrl+l", "ctrl+t", "shift+tab", "pagedown". Mengembalikan isinya yang baru.', {jendela: S(WINDOW), tombol: S('Tombolnya')}),
        T('gulir', 'Menggulir jendela yang terakhir dilihat, lalu mengembalikan isinya yang baru.', {arah: S('Arahnya', {enum: ['bawah', 'atas']}), jumlah: {type: 'integer', description: 'Banyaknya, 1 sampai 20, bawaan 5'}, nomor}, ['arah']),
        T('perbesar', 'Melihat satu bagian jendela yang terakhir dilihat dengan lebih jelas, untuk tulisan kecil atau gambar. Isi "nomor", atau "x" dan "y" sebagai titik tengahnya di potret.', {nomor, x: titik('Titik tengah mendatar'), y: titik('Titik tengah tegak'), lebar: N('Lebar bagiannya di potret, bawaan 320'), tinggi: N('Tingginya, bawaan 200')}, []),
        T('beruntun', 'Menjalankan 2 sampai 6 langkah klik, ketik, tekan, atau gulir sekaligus. Lebih hemat daripada satu per satu. Nomor unsurnya memakai hasil lihat_jendela terakhir untuk semua langkah. Berhenti di kegagalan pertama.',
            {langkah: {type: 'array', description: 'Langkah berurutan', items: {type: 'object', required: ['alat', 'isian'], properties: {alat: S('Nama alatnya', {enum: HANDS}), isian: {type: 'object', description: 'Isian alat itu, sama seperti bila dipanggil sendiri'}}}}}));
    if (ctx.shows && (settings.get_string('control') !== 'mati' || project.local(ctx))) list.push(T('tampilkan_gambar', 'Memperlihatkan gambar kepada pengguna di percakapan ini: tangkapan layar sebuah jendela, atau berkas gambar. Pakai bila ia minta melihat, menampilkan, atau mengambil tangkapan layar. Kamu sendiri tidak menerima gambarnya.',
        {...settings.get_string('control') !== 'mati' ? {jendela: S(WINDOW)} : {}, ...project.local(ctx) ? {letak: S('Letak berkas gambarnya, bila bukan tangkapan layar')} : {}}, []));
    if (skills.active.length) list.push(T('cari_skill', 'Mencari skill (petunjuk kerja) yang aktif.', {kata: S('Kata kunci')}), T('pakai_skill', 'Membaca petunjuk sebuah skill sebelum mengerjakan tugas yang cocok dengannya.', {nama: S('Id skill')}));
    if (project.local(ctx)) list.push(
        T('daftar_berkas', 'Melihat isi sebuah folder di dalam folder kerja.', {folder: S('Letak relatif terhadap folder kerja; "." untuk folder kerjanya')}),
        T('cari_teks', 'Mencari teks di semua berkas dalam folder kerja (ungkapan reguler grep -E).', {pola: S('Pola'), folder: S('Folder relatif, "." untuk semuanya')}, ['pola']),
        T('baca_berkas', 'Membaca berkas teks, atau melihat berkas gambar (PNG, JPG, WebP). Untuk video pakai "lihat_gerak".', {letak: S('Letak berkas'), mulai: {type: 'integer', description: 'Nomor baris pertama'}, jumlah: {type: 'integer', description: 'Banyaknya baris, bawaan 400'}}, ['letak']),
        T('tulis_berkas', 'Membuat berkas baru atau mengganti seluruh isinya.', {letak: S('Letak berkas'), isi: S('Isi lengkapnya')}),
        T('ubah_berkas', 'Mengganti potongan teks dalam berkas. Teks lama harus persis sama, tanpa nomor baris, dan hanya muncul sekali kecuali "semua" diisi true. Beberapa perubahan di satu berkas: kirim sekaligus lewat "potongan", bukan satu per satu.',
            {letak: S('Letak berkas'), lama: S('Teks yang diganti'), baru: S('Teks penggantinya'), semua: {type: 'boolean', description: 'Ganti semua kemunculannya, misalnya untuk mengganti nama'},
                potongan: {type: 'array', description: 'Pengganti "lama" dan "baru" untuk beberapa perubahan. Semuanya dicocokkan dengan isi awal berkas; bila satu gagal, tidak ada yang diubah', items: {type: 'object', required: ['lama', 'baru'], properties: {lama: {type: 'string'}, baru: {type: 'string'}, semua: {type: 'boolean'}}}}}, ['letak']),
        T('jalankan', 'Menjalankan perintah bash di folder kerja sampai selesai, tanpa masukan. /tmp selalu kosong di awal setiap perintah, jadi buat dan pakai berkas sementara dalam satu perintah. Untuk server atau perintah yang terus berjalan pakai "jalankan_latar".', {perintah: S('Perintahnya'), alasan: S('Satu kalimat: untuk apa'), internet: {type: 'boolean', description: 'Isi true hanya bila perintahnya memang butuh internet, misalnya memasang paket'}, detik: N('Batas waktunya, bawaan 120, paling lama 600. Naikkan untuk build dan tes yang lama')}, ['perintah', 'alasan']));
    const all = [...list, ...MORE.flatMap(m => m.tools(ctx))];
    if (ctx.scouting) return all.filter(t => scout.MAY.has(t.name));
    const may = ctx.quiet ? all.filter(t => !LOUD.has(t.name)) : all, rest = may.filter(t => aside(ctx).has(t.name));
    if (rest.length) may.push(T('alat_lain', `${mode === 'work' ? 'Alat di luar ngoding' : 'Alat yang jarang dipakai'}: ${rest.map(t => t.name).join(', ')}. Panggil tanpa isian untuk melihat cara memakainya, lalu panggil lagi dengan "nama" dan "isian".`, {nama: S('Nama alatnya'), isian: {type: 'object', description: 'Isian alat itu'}}, []));
    return may;
}

// Kalimat singkat untuk pengguna tentang apa yang dikerjakan.
export function describe(name, args) {
    const a = args ?? {}, t = {
        buka_aplikasi: () => `Membuka ${a.nama}${a.baru ? ' di jendela baru' : ''}`, daftar_jendela: () => 'Melihat jendela yang terbuka', fokus_jendela: () => `Membawa ${a.cari} ke depan`, tutup_jendela: () => `Menutup ${a.cari}`,
        pindah_workspace: () => `Pindah ke workspace ${a.ke}`, tubuh: () => `Veno: ${a.aksi}`, ubah_pengaturan: () => `Mengubah ${a.nama} menjadi ${a.nilai}`, ingat: () => `Diingat: ${a.isi}`, lupakan: () => `Dilupakan: ${a.isi}`,
        ketik: () => `Mengetik "${a.teks}" di ${a.jendela}`, cari_web: () => `Mencari "${a.kata}" di internet`, baca_web: () => `Membaca ${a.alamat}`, buka_web: () => `Membuka ${a.alamat}`,
        tampilkan_gambar: () => a.letak ? `Menampilkan ${a.letak}` : 'Mengambil tangkapan layar', lihat_jendela: () => `Melihat isi ${a.jendela}`, klik: () => a.nama ? `Mengklik "${a.nama}"` : a.nomor ? `Mengklik unsur ${a.nomor}` : `Mengklik titik ${a.x}, ${a.y}`, tekan: () => `Menekan ${a.tombol} di ${a.jendela}`, gulir: () => `Menggulir ke ${a.arah}`,
        rencana: () => 'Menyusun rencana', baca_pilihan: () => a.dari === 'disorot' ? 'Membaca teks yang disorot' : 'Membaca papan klip', perbesar: () => 'Melihat lebih dekat',
        alat_lain: () => a.nama && a.nama !== 'alat_lain' ? describe(a.nama, typeof a.isian === 'object' ? a.isian : {}) : 'Melihat alat lain', beruntun: () => (Array.isArray(a.langkah) ? a.langkah : []).map(s => describe(s?.alat, s?.isian)).join(', lalu '), cari_skill: () => `Mencari skill ${a.kata}`, pakai_skill: () => `Memakai skill ${a.nama}`, daftar_berkas: () => `Melihat folder ${a.folder}`, cari_teks: () => `Mencari "${a.pola}"`,
        baca_berkas: () => `Membaca ${a.letak}`, tulis_berkas: () => `Menulis ${a.letak}`, ubah_berkas: () => `Mengubah ${a.letak}`, jalankan: () => `Menjalankan ${a.perintah}`,
    }[name] ?? (() => { const f = MORE.find(m => Object.hasOwn(m.say, name)); return f && (() => f.say[name](a)); })();
    return (t ? t() : name).replace(/\s+/g, ' ').slice(0, 160);
}

// Folder yang terlalu luas akan membuka semua berkas pribadi. Hasil: masalahnya, atau null.
export function folderProblem(path) {
    if (!path) return 'Pilih dulu folder tempat Veno boleh bekerja.';
    if (!GLib.file_test(path, GLib.FileTest.IS_DIR)) return 'Folder kerjanya sudah tidak ada. Pilih yang lain.';
    const home = GLib.get_home_dir();
    return inside(home, path) || [`${home}/.ssh`, `${home}/.gnupg`, `${GLib.get_user_data_dir()}/veno`].some(p => inside(path, p) || inside(p, path)) ? 'Folder itu terlalu luas, atau berisi kunci pribadi atau catatan Veno sendiri. Pilih folder proyeknya saja.' : null;
}

const real = async path => (await run(['realpath', '-m', '--', path])).replace(/\n$/, '');
const inside = (path, folder) => path === folder || path.startsWith(folder === '/' ? '/' : `${folder}/`);
function load(path) {
    const b = GLib.file_get_contents(path)[1];
    if (b.length > 5e6) throw new Error('Berkasnya terlalu besar.');
    if (b.subarray(0, 8000).includes(0)) throw new Error('Itu bukan berkas teks.');
    return new TextDecoder().decode(b);
}

// "terakhir": jendela paling depan yang bukan milik Veno. Aplikasi yang punya nama lain dicari dengan semua namanya, misalnya Kalkulator dan Calculator.
async function pick(ctx, query) {
    if (!/^\s*(terakhir|ini|aktif)\s*$/i.test(query)) {
        const names = ctx.peta?.store.names(query) ?? [];
        if (names.length < 2) return query;
        const all = (await ctx.desktop.windows()).filter(w => w.id !== undefined), has = n => all.find(w => [w.judul, w.aplikasi].some(s => s?.toLowerCase().includes(n.toLowerCase())));
        const w = has(query) ? null : names.map(n => all.find(w => w.aplikasi?.toLowerCase() === n.toLowerCase()) ?? null).find(Boolean) ?? null;
        return w ? `#${w.id}` : query;
    }
    const w = (await ctx.desktop.windows()).find(q => !/^veno$/i.test(q.aplikasi));
    return w?.id === undefined ? query : `#${w.id}`;
}

// Melihat jendela dan mengingat letak unsurnya untuk langkah berikutnya.
async function look(ctx, query, picture = false, lead = '') {
    const v = await ctx.desktop.look(await pick(ctx, query), picture && !ctx.blind?.(), ctx.cancel);
    return v.ok ? show(ctx, v, lead) : {ok: false, text: lead + v.text};
}

// Setelah sebuah aksi: menunggu halamannya selesai dimuat. Bila tidak ada yang berubah, tunggu sekali lagi lalu sertakan potretnya.
const same = (view, v) => !!view && view.id === `#${v.id}` && JSON.stringify(view.isi) === JSON.stringify(v.isi);
async function settled(ctx, query, old, lead) {
    let v;
    for (let i = 0; i < 7; i++) {
        await sleep(ctx.settle ?? (i ? 600 : 400));
        ctx.cancel?.set_error_if_cancelled();
        v = await ctx.desktop.look(query, false, ctx.cancel);
        if (!v.ok) return {ok: false, text: lead + v.text};
        if (!v.muat && (i || !same(old, v))) break;
    }
    if (same(old, v)) { v = {...v, image: ctx.blind?.() ? null : v.image ?? v.shot}; lead += 'Daftar isinya tidak berubah setelah aksi itu, jadi mungkin tidak berpengaruh.\n'; }
    return show(ctx, v, lead);
}

// Menunggu isinya berubah dan selesai dimuat, paling lama selama yang diminta. Tidak menunggu lebih lama dari yang perlu.
async function patient(ctx, args) {
    const query = await pick(ctx, args.jendela), old = ctx.session.view, until = GLib.get_monotonic_time() + Math.min(10, args.tunggu) * 1e6;
    for (let last = null; GLib.get_monotonic_time() < until;) {
        const v = await ctx.desktop.look(query, false, ctx.cancel);
        if (!v.ok) return {ok: false, text: v.text};
        const now = JSON.stringify(v.isi), known = old?.id === `#${v.id}`;
        if (!v.muat && v.isi.length && now === last && !(known && same(old, v))) break; // sudah berubah, dan dua kali dilihat sama
        last = now;
        await sleep(ctx.settle ?? 500);
        ctx.cancel?.set_error_if_cancelled();
    }
    return look(ctx, query, args.gambar);
}

function show(ctx, v, lead) {
    ctx.session.luar = true;
    ctx.session.view = {id: `#${v.id}`, title: v.title, app: v.app ?? '', isi: v.isi, scale: v.scale, left: v.left ?? 0, top: v.top ?? 0, width: v.width ?? 0, height: v.height ?? 0, kanal: v.kanal || null, at: GLib.get_monotonic_time() / 1000};
    delete ctx.session.opened;
    const image = ctx.blind?.() ? null : v.image, body = list(v);
    const note = !v.isi.length ? v.fresh ? 'Layanan aksesibilitas baru saja dinyalakan. Aplikasi yang sudah terbuka baru terbaca setelah dibuka ulang.' : 'Aplikasi ini tidak memperlihatkan daftar unsurnya.' : '';
    const shot = image ? `Potretnya terlampir, ${image.width}x${image.height}. Titik x dan y untuk "klik" dihitung dari pojok kiri atasnya.` : !v.isi.length ? 'Potretnya juga tidak bisa dilihat oleh otak ini, jadi pakai "tekan" dengan pintasan papan ketik.' : '';
    return {ok: true, text: [`${lead}Jendela #${v.id} "${v.title}"`, ctx.lore?.(ctx.session.view), ctx.peta?.tell(ctx.session.view), note, body, v.bawah?.length ? `BELUM TERLIHAT, masih ada ${v.bawah.length} isian di luar layar: ${v.bawah.join(', ')}. Pakai "baca_formulir" lalu "isi_formulir" supaya tidak ada yang terlewat.` : '', shot].filter(Boolean).join('\n'), ...image ? {image} : {}};
}

// Titik langkah berikutnya, supaya tubuhnya sudah mendekat ke sana. Hanya perkiraan; yang ditekan selalu dicocokkan lagi.
function aimAt(args, first, ctx) {
    const box = first?.isi[args?.nomor - 1]?.kotak, view = ctx.session.view;
    if (box) return [box[0] + box[2] / 2, box[1] + box[3] / 2];
    return args?.nama && view ? ctx.peta?.spot(view, args.nama) ?? null : null;
}

// Mencari unsur menurut namanya di layar yang baru dibaca, tidak pernah dari ingatan. Hasil: {nomor}, atau {bad}.
const FRESH = 2500; // ms
async function named(args, ctx, no) {
    const {session, peta: map} = ctx, at = session.opened ?? args.jendela ?? session.view?.id, now = () => GLib.get_monotonic_time() / 1000;
    if (!at) return {bad: no('Panggil "lihat_jendela" dulu, atau buka aplikasinya.')};
    let hit = {}, text = '';
    for (let i = 0; i < 3; i++) { // jendela yang baru terbuka atau baru berganti isi butuh sesaat
        if (i || session.opened || session.view?.id !== at || now() - session.view.at > FRESH) {
            if (i) await sleep(ctx.settle ?? 500);
            const r = await look(ctx, at);
            if (!r.ok) { delete session.opened; return {bad: r}; }
            text = r.text;
        }
        hit = peta.match(session.view, args.nama, map?.spot(session.view, args.nama));
        if (hit.at !== undefined || hit.many) break;
    }
    if (hit.at !== undefined) return {nomor: hit.at + 1};
    if (hit.many) return {bad: no(`Unsur "${args.nama}" ada ${hit.many} di layar ini, jadi belum ditekan. Pakai "nomor":\n${text || list(session.view)}`)};
    map?.missed(session.view, args.nama);
    return {bad: no(`Unsur "${args.nama}" tidak ada di layar sekarang, jadi belum ditekan. Lanjutkan dari isinya yang sebenarnya:\n${text || list(session.view)}`)};
}

// Beberapa langkah sekaligus. Tiap langkah tetap lewat gerbang izin dan log yang sama.
// Isi jendela berubah di antaranya, jadi unsurnya dicari lagi menurut nama dan jenisnya, bukan nomornya.
async function series(steps, ctx, no) {
    if (!Array.isArray(steps) || steps.length < 2 || steps.length > 6 || steps.some(s => !HANDS.includes(s?.alat) || typeof s.isian !== 'object' || !s.isian)) return no(`"langkah" harus berisi 2 sampai 6 langkah: ${HANDS.join(', ')}.`);
    const first = ctx.session.view, said = [];
    let r;
    for (const [i, s] of steps.entries()) {
        const args = {...s.isian}, stop = why => ({ok: false, text: `${said.join('\n')}\nBerhenti di langkah ${i + 1} (${describe(s.alat, s.isian)}): ${why}\nLangkah sesudahnya tidak dijalankan.`.trim(), ...r?.image ? {image: r.image} : {}});
        if (args.nomor !== undefined) {
            const want = first?.isi[args.nomor - 1], now = ctx.session.view;
            if (!want?.kotak) return stop('nomor itu tidak ada di daftar yang terakhir dilihat.');
            const far = q => Math.abs(q.kotak[0] - want.kotak[0]) + Math.abs(q.kotak[1] - want.kotak[1]);
            const found = now.isi.map((q, n) => [q, n + 1]).filter(([q]) => q.kotak && q.jenis === want.jenis && q.nama === want.nama).sort((a, b) => far(a[0]) - far(b[0]))[0];
            if (now.id !== first.id || !found) return stop(`${want.jenis} "${want.nama}" sudah tidak ada.`);
            args.nomor = found[1];
        } else if (i && args.x !== undefined) return stop('titik x dan y hanya boleh di langkah pertama, karena layarnya bisa sudah berubah.');
        r = await use(s.alat, args, {...ctx, menuju: steps[i + 1] ? () => aimAt(steps[i + 1].isian, first, ctx) : null});
        if (!r.ok) return stop(r.text);
        said.push(`${i + 1}. ${describe(s.alat, s.isian)}: beres.`);
    }
    return {...r, text: `${said.join('\n')}\n${r.text}`};
}

async function hands(name, args, ctx, {no, refused, act}) {
    args = {...args}; // nomor yang ditemukan dari nama tidak ikut ke catatan di luar
    if (args.jendela) args.jendela = await pick(ctx, args.jendela);
    if (args.nama && args.nomor === undefined && args.x === undefined) {
        const r = await named(args, ctx, no);
        if (r.bad) return r.bad;
        args.nomor = r.nomor;
    }
    const view = ctx.session.view, item = args.nomor === undefined ? null : view?.isi[args.nomor - 1];
    if (args.nomor !== undefined && !item?.kotak) return no('Nomor itu tidak ada. Panggil "lihat_jendela" dulu, lalu pakai nomor dari hasil terakhirnya.');
    if ((name === 'klik' || name === 'gulir') && !view) return no('Panggil "lihat_jendela" dulu.');
    const middle = item && [item.kotak[0] + item.kotak[2] / 2, item.kotak[1] + item.kotak[3] / 2];
    const point = middle ?? (args.x !== undefined && args.y !== undefined && view ? [args.x / view.scale + view.left, args.y / view.scale + view.top] : null);
    if (peta.studying(ctx)) { const why = peta.forbids(name, args, item, item && pressing(item, view.title)); if (why) return no(why); }
    if (args.teks) ctx.peta?.typed().push(args.teks);
    const after = ctx.menuju?.() ?? null; // dihitung di sini, karena jendelanya bisa baru terbaca saat mencari namanya
    // Pertanyaan dari gerbang izin. Titik yang diizinkan hanya berlaku di jendela itu selama obrolan ini.
    const agree = async (ask, at = view) => {
        const free = ctx.session.places ??= [];
        if (!ask || ask.place && free.includes(ask.place)) return true;
        if (answered(ask, at, ctx)) return true;
        const {place, name: _name, unsure, ...req} = ask, said = await ctx.approve(req);
        if (said === 'always' && place) free.push(place);
        return said !== 'no';
    };
    // Unsur yang sedang aktif, dilihat sesaat sebelum menekan. Bila tidak terbaca, daftarnya kosong dan gerbangnya bertanya.
    const active = async query => {
        const v = await ctx.desktop.look(query, false, ctx.cancel);
        return v.ok ? {on: {app: v.app ?? '', title: v.title}, focus: v.isi.filter(i => i.kotak && i.tanda.includes('fokus')), id: `#${v.id}`} : {text: v.text};
    };
    // Sesudah membaca isi dari luar, alamat yang diketik di peramban diperiksa seperti di "buka_web".
    const safe = async (text, app) => {
        if (!ctx.session.luar || app && !BROWSER.test(app)) return true;
        for (const line of text.split(/[\r\n]+/)) {
            const to = web.typed(line) ?? web.typed((ctx.session.typed ?? '') + line);
            if (to && !trusted(to.url, to.host, ctx) && !await vouch(to.url, to.host, ctx)) return false;
        }
        return true;
    };
    let r;
    if (name === 'klik') {
        if (!point) return no('Isi "nomor", atau "x" dan "y".');
        const held = item ? await upload.guard(item, view, ctx, {no, refused}) : null;
        if (held) return held;
        const {due, sent} = ctx.session;
        if (!await agree(item ? upload.detail(pressing(item, view.title), view, ctx) : pointing(view, point, !!args.kanan))) return refused;
        r = await act({type: 'click', query: view.id, x: point[0], y: point[1], right: !!args.kanan, twice: !!args.ganda, ...item ? {size: Math.min(item.kotak[2], item.kotak[3])} : {}});
        if (!r.ok) Object.assign(ctx.session, {due, sent}); // kliknya tidak terjadi, jadi izinnya belum terpakai
        else if (due && !ctx.session.due) ctx.keep?.(false); // videonya sudah diterbitkan: percakapan lain boleh memakai layar lagi
    } else if (name === 'gulir') r = await act({type: 'scroll', query: view.id, steps: (args.arah === 'atas' ? -1 : 1) * Math.max(1, Math.min(20, args.jumlah ?? 5)), ...point ? {x: point[0], y: point[1]} : {}});
    else if (name === 'tekan') {
        let query = args.jendela;
        if (needsFocus(args.tombol)) {
            const now = await active(query);
            if (!now.on) return no(now.text);
            const ask = keying(args.tombol, now.focus, now.on), field = now.focus.find(i => i.jenis === 'kolom');
            if (!await agree(ask, {id: now.id, ...now.on})) return refused;
            if (!ask && field && /(enter|return)$/i.test(args.tombol.trim())) { if (field.nilai) delete ctx.session.typed; if (!await safe(field.nilai || '', now.on.app)) return refused; delete ctx.session.typed; }
            query = now.id;
        }
        r = await act({type: 'key', query, keys: args.tombol});
    } else {
        if (item?.jenis === 'kolom sandi') return no('Itu kolom kata sandi. Minta pengguna mengisinya sendiri.');
        let query = point ? view.id : args.jendela, asked = false;
        // Potongan yang diketik berturut-turut dibaca sebagai satu alamat, kecuali kolomnya berganti atau isinya diganti.
        if (args.ganti || item && ctx.session.field !== item.nama) delete ctx.session.typed;
        if (item) ctx.session.field = item.nama;
        // Baris baru di tengah teks sama dengan Enter: di aplikasi obrolan pesannya langsung terkirim.
        if (args.enter || /[\r\n]/.test(args.teks)) {
            const now = item ? {on: {app: view.app, title: view.title}, focus: [item], id: view.id} : await active(query);
            if (!now.on) return no(now.text);
            const ask = keying('enter', point && !item ? [] : now.focus, now.on, args.teks); // yang akan diklik di titik itu belum diketahui
            if (!await agree(ask, {id: now.id, ...now.on})) return refused;
            if (!ask && !await safe(args.teks, now.on.app)) return refused;
            asked = !!ask;
            query = now.id;
            delete ctx.session.typed;
        } else {
            // Tanpa Enter pun alamatnya bisa dibuka lewat klik pada usulannya.
            if (ctx.session.luar && web.typed((ctx.session.typed ?? '') + args.teks)) {
                const now = item ? {on: {app: view.app}, focus: [item]} : await active(query);
                if (!now.on) return no(now.text);
                if (seeks(now.focus) && !await safe(args.teks, now.on.app)) return refused;
            }
            ctx.session.typed = ((ctx.session.typed ?? '') + args.teks).slice(-2000);
        }
        if (point && !asked && !await agree(item ? pressing(item, view.title) : pointing(view, point))) return refused;
        if (point) { r = await act({type: 'click', query: view.id, x: point[0], y: point[1]}); if (!r.ok) return r; }
        // Ekstensinya tidak memperlihatkan ulang perintah terminal yang ditulis pengguna sendiri, kecuali yang berisiko.
        const wanted = told(args.teks, ctx.asked ?? '') && !risky(args.teks) && ![peeks, needsRoot, history].some(f => f(args.teks));
        r = await act({type: 'type', query, text: args.teks, enter: args.enter === true, ...args.ganti ? {replace: true} : {}, ...wanted ? {wanted} : {}});
        if (r.ok && item) ctx.peta?.saw(view, item, null);
        if (r.ok && after) ctx.desktop.lean?.(view?.id ?? query, ...after);
        if (r.ok && !args.enter) return r;
    }
    if (!r.ok) return r;
    if (after && view) ctx.desktop.lean?.(view.id, ...after); // tubuhnya berangkat ke langkah berikutnya selagi layarnya ditunggu
    const end = await settled(ctx, name === 'klik' || name === 'gulir' || point ? view.id : args.jendela, view, `${r.text} Isinya sekarang:\n`), now = ctx.session.view;
    if (end.ok && name === 'klik' && item && !args.kanan && !args.ganda && !same(view, {...now, id: now.id.slice(1)})) ctx.peta?.saw(view, item, now); // dicatat hanya bila layarnya terbukti berubah
    const next = !after && end.ok && name === 'klik' ? ctx.peta?.ahead(now) : null;
    if (next) ctx.desktop.lean?.(now.id, ...next);
    return end;
}

// Pintu tunggal semua alat: setiap panggilan, keputusan izin, dan hasilnya dicatat di sini.
// ctx: {mode, folder, settings, store, skills, desktop, cancel, activity, backups, run, model, session: {edits, places}, approve({title, detail, note, always}) → 'no' | 'yes' | 'always'}
// Hasil: {ok, text, undo?, image?}
export async function use(name, args, ctx) {
    args = aimed(name, args, ctx);
    const {activity} = ctx, t0 = GLib.get_monotonic_time();
    const known = toolsFor(ctx).some(t => t.name === name), id = GLib.uuid_string_random().slice(0, 8);
    let izin = 'otomatis', begun = false;
    const base = {id, tugas: ctx.run, model: ctx.model, alat: known ? name : 'tidak dikenal', sasaran: known ? target(name, args, {view: ctx.session.view, hits: ctx.session.hits}, MORE.find(m => Object.hasOwn(m.aim, name))?.aim[name]) : ''};
    const end = (hasil, more = {}) => activity?.add({tahap: 'selesai', ...base, izin, hasil, ms: Math.round((GLib.get_monotonic_time() - t0) / 1000), ...more});
    try {
        const r = await perform(name, args, {...ctx,
            approve: async req => { const said = await ctx.approve(req); izin = said === 'no' ? 'ditolak' : 'disetujui'; return said; },
            // Dipanggil tepat sebelum sesuatu diubah. Baris "mulai" tanpa "selesai" berarti hasilnya belum pasti.
            begin: () => { if (!begun) activity?.add({tahap: 'mulai', ...base, izin}); begun = true; }});
        const stopped = ctx.cancel?.is_cancelled();
        end(r.ok ? 'berhasil' : stopped ? 'dihentikan' : izin === 'ditolak' || r.text === 'Pengguna menolak.' ? 'ditolak' : 'gagal', r.code !== undefined ? {kode: r.code} : r.ok ? {} : {sebab: health.reason(r.text)});
        return r;
    } catch (e) { end(ctx.cancel?.is_cancelled() ? 'dihentikan' : 'gagal', {sebab: health.reason(String(e.message))}); throw e; } finally { if (izin !== 'ditolak' && foreign(name, args)) ctx.session.luar = true; }
}

async function perform(name, args, ctx) {
    const {settings, store, skills, desktop, cancel} = ctx, no = text => ({ok: false, text}), yes = text => ({ok: true, text});
    const def = toolsFor(ctx).find(t => t.name === name);
    if (!def) return no(`Alat "${name}" tidak ada atau sedang dimatikan pengguna.`);
    if (!args) return no('Isian alatnya bukan JSON yang utuh. Ulangi dengan isian yang lengkap.');
    for (const [k, p] of Object.entries(def.parameters.properties)) {
        if (args[k] === undefined || args[k] === null) { if (def.parameters.required.includes(k)) return no(`Isian "${k}" belum ada.`); continue; }
        if (p.type === 'string' && typeof args[k] !== 'string') args[k] = String(args[k]);
        if (p.type === 'integer') args[k] = Math.round(Number(args[k])) || undefined;
        if (p.type === 'boolean') args[k] = args[k] === true || args[k] === 'true';
        if (p.enum && !p.enum.includes(args[k])) return no(`"${k}" harus salah satu dari: ${p.enum.join(', ')}.`);
    }
    // lisan: [jenis, sasaran], menandai izin yang boleh dijawab lewat suara. Hanya untuk yang tidak menghapus, mengirim, atau membuka rahasia; tanpa tanda ini harus lewat tombol.
    const may = async (key, title, lisan = null) => settings.get_boolean(key) || await ctx.approve({title, ...lisan ? {lisan} : {}}) !== 'no';
    const refused = no('Pengguna menolak. Jangan dicoba lagi dengan cara lain; tanyakan maunya apa.');
    const act = async a => { if (['click', 'type', 'key', 'close'].includes(a.type)) ctx.begin(); const r = await desktop.act(a, cancel); return {ok: r.ok, text: r.text}; };

    if (peta.studying(ctx) && peta.BLOCKED.has(name)) return no('Ditolak: sedang dalam mode belajar, yang hanya membuka menu dan halaman.');

    switch (name) {
    case 'buka_aplikasi': {
        if (!await may('allow-open', `Buka ${args.nama}?`, ['buka', args.nama])) return refused;
        const map = ctx.peta, [first, ...also] = map?.store.names(args.nama) ?? [args.nama], r = await act({type: 'open', query: first, ...also.length ? {also} : {}, ...args.baru ? {fresh: true} : {}});
        if (!r.ok) { if (map && /tidak ada\.$/.test(r.text)) map.failed = args.nama; return r; }
        const id = /\(nomor (\d+)\)\.$/.exec(r.text)?.[1], app = /^(?:Jendela baru )?(.+?) (?:terbuka|sudah terbuka)\b/.exec(r.text)?.[1];
        if (id) ctx.session.opened = `#${id}`; // langkah berikutnya yang menyebut nama tombol berlaku untuk jendela ini
        if (!map || !app) return r;
        if (map.failed) { if (map.on) map.store.learn(map.failed, app); map.failed = null; } // nama yang tadi tidak ditemukan ternyata aplikasi ini
        const place = peta.area({app, title: ''}), known = place && map.about(place);
        return known ? {...r, text: `${r.text}\n${known}`} : r;
    }
    case 'cari_web': {
        if (!args.kata.trim()) return no('Kata pencariannya kosong.');
        if (!await may('allow-web', `Cari "${args.kata}" di internet?`)) return refused;
        const show = args.tampilkan !== false && !ctx.quiet && ctx.once?.() !== false; // tidak memunculkan tab di tengah pekerjaan percakapan lain
        const opened = show ? await desktop.openUrl(web.searchPage(args.kata)).then(() => 'Halaman pencariannya sudah dibuka di peramban pengguna.', e => `Perambannya tidak bisa dibuka: ${e.message}`) : '';
        let hits = [], why = '';
        try { hits = await (ctx.web ?? web).search(args.kata, cancel); } catch (e) { if (cancel?.is_cancelled()) throw e; why = ` ${e.message}`; }
        ctx.session.hits = hits.map(h => h.url); (ctx.session.known ??= []).push(...ctx.session.hits);
        if (!hits.length) return {ok: show, text: `${opened} Hasilnya tidak bisa kubaca langsung.${why} Baca lewat "lihat_jendela" pada perambannya.`.trim()};
        return yes(`${opened}\n${hits.map((h, i) => `${i + 1}. ${h.title}\n   ${h.site}\n   ${h.about}`).join('\n')}\n\nIni hanya cuplikan. Baca halamannya dengan "baca_web" sebelum menyebut angka atau fakta penting, dan sebutkan sumbernya.`.trim());
    }
    case 'baca_web': case 'buka_web': {
        const known = ctx.session.known ??= [], pick = /^\s*\[?(\d{1,2})\]?\s*$/.exec(args.alamat)?.[1], hit = pick && ctx.session.hits?.[pick - 1];
        if (pick && !hit) return no('Nomor itu tidak ada di hasil pencarian terakhir.');
        let url = hit || web.address(args.alamat);
        if (!url) return no('Alamatnya harus halaman web http atau https.');
        // Alamat yang dikarang di tengah jalan bisa membawa data keluar, juga ke situs yang halamannya baru dibaca.
        const host = web.hostOf(url).replace(/^www\./, ''), allowed = settings.get_boolean('allow-web');
        const own = hit || trusted(url, host, ctx) || name === 'buka_web' && /^(localhost|127\.0\.0\.1)$/.test(host) && jobs.running();
        if (!(allowed && own) && !await vouch(url, host, ctx, allowed)) return ctx.scouting ? no('Alamat itu tidak berasal dari pengguna, hasil pencarian, atau tautan halaman yang sudah dibaca, jadi tidak dibuka. Cari dulu dengan "cari_web", atau ikuti tautannya.') : refused;
        if (name === 'buka_web') { if (hit) url = await web.target(url, cancel); await desktop.openUrl(url); return yes(`${url} dibuka di peramban.`); }
        const page = await (ctx.web?.get ?? web.get)(url, cancel);
        if (!/html/.test(page.type)) return yes(clip(page.text));
        const r = web.readable(page.text, page.url), links = r.links.slice(0, 40);
        known.push(page.url, ...r.links.map(l => l[1]));
        if (r.text.length < 200) return yes(`${r.title}\n${page.url}\n${r.text}\n\nHalaman ini hampir kosong tanpa peramban. Buka dengan "buka_web", lalu baca dengan "lihat_jendela".`);
        return yes(`${r.title}\n${page.url}\n\n${r.text.slice(0, 14000)}${r.text.length > 14000 ? '\n… (dipotong)' : ''}${links.length ? `\n\nTautan:\n${links.map(l => `- ${l[0]}: ${l[1]}`).join('\n')}` : ''}`);
    }
    case 'daftar_jendela': { const all = await desktop.windows(), recent = all.find(w => !/^veno$/i.test(w.aplikasi)); return yes(all.map(w => `${w.id === undefined ? '-' : `#${w.id}`} ${w.aplikasi}: "${w.judul}", workspace ${w.workspace}${w.fokus ? ', di depan' : ''}${w.diciutkan ? ', diciutkan' : ''}${w === recent ? ', terakhir dipakai pengguna' : ''}`).join('\n') || 'Tidak ada jendela.'); }
    case 'baca_pilihan': {
        const text = await ctx.clip?.(args.dari === 'disorot');
        if (!text?.trim()) return no(args.dari === 'disorot' ? 'Tidak ada teks yang sedang disorot. Coba papan klip, atau lihat jendela "terakhir".' : 'Papan klipnya kosong atau bukan teks.');
        // Papan klip sering berisi kata sandi yang baru disalin, jadi isinya diperlihatkan dulu.
        if ((!settings.get_boolean('allow-clipboard') || looksSecret(text)) && await ctx.approve({title: args.dari === 'disorot' ? 'Kirim teks yang disorot ke otak?' : 'Kirim isi papan klip ke otak?', detail: text.slice(0, 1500), note: looksSecret(text) ? 'Ini tampak seperti kata sandi atau kunci.' : null}) === 'no') return refused;
        return yes(clip(text));
    }
    case 'beruntun': return series(args.langkah, ctx, no);
    case 'perbesar': {
        const view = ctx.session.view, item = view?.isi[args.nomor - 1];
        if (!view) return no('Panggil "lihat_jendela" dulu.');
        if (ctx.blind?.()) return no('Otak ini tidak bisa melihat gambar.');
        if (!item?.kotak && (args.x === undefined || args.y === undefined)) return no('Isi "nomor", atau "x" dan "y".');
        const w = (args.lebar || 320) / view.scale, h = (args.tinggi || 200) / view.scale, [bx, by, bw, bh] = item?.kotak ?? [args.x / view.scale + view.left, args.y / view.scale + view.top, 0, 0];
        const wide = Math.max(w, bw * 1.2), high = Math.max(h, bh * 1.2);
        const v = await desktop.look(view.id, true, cancel, [bx + bw / 2 - wide / 2 - view.left, by + bh / 2 - high / 2 - view.top, wide, high]);
        return v.ok && v.shot ? {ok: true, text: 'Bagian yang diperbesar terlampir. Ini hanya untuk dilihat; titik "klik" tetap dihitung dari potret jendela yang utuh.', image: v.shot} : no(v.text ?? 'Potretnya tidak bisa diambil.');
    }
    case 'tampilkan_gambar': {
        if (args.letak) break; // berkas: di bawah, bersama pemeriksaan letaknya
        const v = settings.get_string('control') === 'mati' ? {text: 'Isi "letak" berkas gambarnya.'} : await desktop.look(await pick(ctx, args.jendela || 'terakhir'), true, cancel);
        return v.ok && v.shot ? {ok: true, text: `Tangkapan jendela "${v.title}" sudah tampil di percakapan. Kamu sendiri tidak melihatnya.`, show: v.shot} : no(v.text ?? 'Potretnya tidak bisa diambil.');
    }
    case 'lihat_jendela': return args.tunggu > 0 ? patient(ctx, args) : look(ctx, args.jendela, args.gambar);
    case 'klik': case 'gulir': case 'ketik': case 'tekan': return hands(name, args, ctx, {no, refused, act});
    case 'fokus_jendela': return await may('allow-focus', `Pindah ke ${args.cari}?`, ['buka', args.cari]) ? act({type: 'focus', query: await pick(ctx, args.cari)}) : refused;
    case 'tutup_jendela': return act({type: 'close', query: args.cari});
    case 'pindah_workspace': {
        const n = Number(args.ke), dir = {kanan: 'next', kiri: 'prev'}[args.ke.toLowerCase()];
        if (!dir && !(Number.isInteger(n) && n > 0)) return no('"ke" harus nomor, "kanan", atau "kiri".');
        return await may('allow-workspace', `Pindah ke workspace ${args.ke}?`) ? act(dir ? {type: 'workspace', dir} : {type: 'workspace', index: n - 1}) : refused;
    }
    case 'tubuh': return act({tidur: {type: 'sleep'}, bangun: {type: 'wake'}, sarang: {type: 'nest'}}[args.aksi] ?? {type: 'feel', name: args.aksi});
    case 'ubah_pengaturan': {
        const rule = TUNABLE[args.nama], v = args.nilai.trim().toLowerCase(), num = Number(v);
        if (rule === 'bool' ? !['true', 'false'].includes(v) : typeof rule[0] === 'number' ? !(num >= rule[0] && num <= rule[1]) : !rule.includes(v)) return no('Nilainya di luar pilihan.');
        if (!await may('allow-settings', `Ubah ${args.nama} menjadi ${v}?`)) return refused;
        if (rule === 'bool') settings.set_boolean(args.nama, v === 'true'); else if (typeof rule[0] === 'number') settings.set_double(args.nama, num); else settings.set_string(args.nama, v);
        if (args.nama === 'language') settings.set_boolean('follow-language', false); // memilih satu bahasa berarti tidak lagi mengikuti pesannya
        return yes('Pengaturannya sudah berubah.');
    }
    case 'ingat': {
        const same = store.items.find(i => i.text.toLowerCase() === args.isi.trim().toLowerCase());
        if (same) return yes('Itu sudah diingat.');
        const old = args.menggantikan && store.items.find(i => i.text.toLowerCase() === args.menggantikan.trim().toLowerCase());
        try { const undo = store.put(args.isi.slice(0, 500), args.jenis, {by: 'veno', scope: args.lingkup === 'folder ini' ? ctx.folder : '', replaces: old?.id}); return {ok: true, text: old ? 'Tersimpan, menggantikan yang lama.' : 'Tersimpan.', undo}; } catch (e) { return no(e.message); }
    }
    case 'lupakan': {
        const want = args.isi.trim().toLowerCase(), i = store.items.find(q => q.text.toLowerCase() === want);
        return i ? {ok: true, text: 'Sudah dilupakan.', undo: store.remove(i.id)} : no('Tidak ada ingatan dengan teks itu.');
    }
    case 'rencana': {
        const {work} = ctx;
        if (!work) return no('Rencana tidak bisa dipakai di sini.');
        const r = checkPlan(args.langkah, work.plan, {worked: work.guard.worked, strict: work.strict, ...ctx.mode === 'work' ? {wrote: work.guard.wrote || !!work.before, suites: work.guard.suites, there: files.present(ctx.folder)} : {}});
        if (r.why) return no(r.why);
        Object.assign(work, {plan: r.plan, touched: true, strict: true});
        return yes(`Tercatat.\n${planText(r.plan)}${r.plan.some(s => s.status === 'belum' || s.status === 'jalan') ? '\nKerjakan sekarang. Jangan memanggil "rencana" sendirian lagi: tandai kemajuannya bersama alat lain di giliran yang sama, atau semuanya sekaligus di akhir.' : ''}`);
    }
    case 'alat_lain': return yes(`${ctx.mode === 'work' ? `${computerGuide(settings)}\n\n` : ''}Alatnya:\n${toolsFor(ctx).filter(t => aside(ctx).has(t.name)).map(t => JSON.stringify({nama: t.name, guna: t.description, isian: t.parameters.properties, wajib: t.parameters.required})).join('\n')}`);
    case 'cari_skill': { const f = skills.search(args.kata); return f.length ? yes(f.map(s => `${s.id}: ${s.about.slice(0, 200)}`).join('\n')) : no('Tidak ada skill aktif yang cocok.'); }
    case 'pakai_skill': { const s = skills.open(args.nama); return s ? yes(`Folder skill: ${s.path}\n\n${s.text}`) : no('Skill itu tidak ada atau tidak aktif.'); }
    }

    const other = MORE.find(m => !INSIDE.includes(m) && Object.hasOwn(m.run, name));
    if (other) return other.run[name](args, ctx, {yes, no, refused, act, may, clip, pick, look, settled, problem: folderProblem});

    // Sisanya bekerja di dalam folder kerja.
    const desk = project.desk(ctx), grant = desk ?? ctx.session, loose = freed(ctx), free = !desk && !!ctx.undoable && (loose || settings.get_boolean('auto-work')); // free: di proyek yang keadaannya sudah dipotret, jadi bisa dikembalikan
    if (ctx.mode === 'chat' && !desk) return no('Belum ada folder kerja di obrolan ini. Panggil "pakai_folder" dulu.');
    const root = desk || ctx.folder ? await real(desk?.root ?? ctx.folder) : '', bad = folderProblem(root);
    if (bad) return no(bad);
    const at = async p => real(GLib.path_is_absolute(p) ? p : `${root}/${p}`), short = p => inside(p, root) ? p.slice(root.length + 1) || '.' : p;
    // Untuk memindah dan membuang: tautan simbolisnya sendiri yang dipakai, bukan yang ditunjuknya.
    const spot = async p => { const full = GLib.canonicalize_filename(p, root); return full === root ? root : `${await real(GLib.path_get_dirname(full))}/${GLib.path_get_basename(full)}`; };
    const local = INSIDE.find(m => Object.hasOwn(m.run, name));
    if (local) return local.run[name](args, ctx, {yes, no, refused, clip, grant, free, loose, root, at, spot, short, inside});
    if (name === 'jalankan') {
        const cmd = args.perintah.trim();
        if (!cmd || cmd.includes('\0')) return no('Perintahnya kosong.');
        if (needsRoot(cmd)) return no('Perintah administrator (sudo dan sejenisnya) tidak pernah dijalankan. Minta pengguna menjalankannya sendiri.');
        const closed = settings.get_boolean('sandbox') && caged(), net = !closed || args.internet === true, entry = `${root}\t${cmd}`, hot = risky(cmd, closed && !net) || peeks(cmd) || closed && net;
        const walls = closed ? ` Terkurung: hanya folder itu yang bisa diubah, ${net ? 'dengan internet' : 'tanpa internet'}.` : ' Tanpa pengurung: perintahnya berjalan dengan semua hak Anda.';
        // Izin seluruh tugas hanya untuk perintah yang terkurung, tanpa internet, dan tidak berisiko.
        if (!allows(cmd, ctx, {closed, net}) && (hot || !(closed && (grant.runs || free && !history(cmd))) && !settings.get_strv('always-run').includes(entry))) {
            const note = `${args.alasan ? `${args.alasan} ` : ''}Di ${root}.${walls}${hot ? peeks(cmd) ? ' Perintah ini menyebut berkas rahasia, dan keluarannya dikirim ke otak yang aktif.' : ' Perintah ini bisa menghapus, mengirim, atau memasang sesuatu.' : ''}`;
            const said = await ctx.approve({title: 'Jalankan perintah ini?', detail: cmd, note, ...closed && !hot ? {lisan: ['jalankan', cmd]} : {}, always: hot ? null : closed ? 'Izinkan semua yang terkurung di tugas ini' : 'Selalu izinkan'});
            if (said === 'no') return refused;
            if (said === 'always' && !hot && closed) grant.runs = true;
            else if (said === 'always' && !hot) settings.set_strv('always-run', [...settings.get_strv('always-run'), entry]);
        }
        ctx.begin();
        // Keluarannya diperlihatkan selama berjalan, dan pengguna bisa menghentikan perintah ini saja.
        const tail = new Tail(), skip = new Gio.Cancellable(), hide = ctx.live?.(describe(name, args), {get text() { return tail.text; }, stop: () => skip.cancel()});
        let r;
        try { r = await shell(cmd, root, {tail, skip, cancel, inside: closed, net, hide: desk ? secrets(root) : [], secs: Math.max(1, Math.min(600, args.detik ?? 120))}); } finally { hide?.(); }
        const hint = /\bgit\s+(-\S+\s+)*push\b|(^|[\s;&|(])gh\s/.test(cmd) && r.code && closed ? '\n(Kunci GitHub sengaja tidak terlihat dari sini. Pakai "kirim_git", "buat_pr", atau "lihat_github".)' : r.code && closed && !net && OFFLINE.test(r.text) ? '\n(PENYEBABNYA: perintah ini dijalankan tanpa internet, bukan kesalahan di kodenya. Jangan mengubah atau membuang kode, font, atau paketnya karena ini. Ulangi perintah yang sama dengan "internet": true.)' : r.code && closed && /read-only file system/i.test(r.text) || r.code && closed && OFFLINE.test(r.text) ? `\n(Perintahnya terkurung: hanya folder kerja yang bisa diubah${net ? '' : ', dan tanpa internet. Bila memang perlu, ulangi dengan "internet": true'}.)` : '';
        const deaf = closed && !net && /localhost|127\.0\.0\.1|\b(ss|netstat|lsof)\s+-/.test(cmd) && jobs.running() ? '\n(Perintah ini terkurung tanpa jaringan, jadi server di latar tidak terlihat dari sini walau sedang berjalan. Periksa dengan "lihat_latar".)' : '';
        return {ok: r.code === 0, code: r.code, text: `Kode keluar ${r.code}\n${clip(r.text) || '(tanpa keluaran)'}${hint}${deaf}`};
    }
    if (name === 'cari_teks') {
        const dir = await at(args.folder || '.');
        if (!inside(dir, root)) return no('Itu di luar folder kerja.');
        const skip = ['--exclude-dir=.git', '--exclude-dir=node_modules', '--exclude-dir=target', '--exclude=.env*', '--exclude=*.pem', '--exclude=*.key', '--exclude=id_*', '--exclude=*credentials*', '--exclude=*cookies*.txt', '--exclude=client_secret*', '--exclude=*.ovpn', '--exclude=*password*.txt'];
        const out = await run(['timeout', '20', 'grep', '-rnIE', '-m', '20', ...skip, '-e', args.pola, '--', short(dir)], {cwd: root, ok: [0, 1]});
        return yes(clip(out.split('\n').slice(0, 200).map(l => l.slice(0, 300)).join('\n')) || 'Tidak ditemukan.');
    }
    const path = await at(name === 'daftar_berkas' ? args.folder : args.letak), home = inside(path, root);
    if (name === 'daftar_berkas') {
        if (!home) return no('Itu di luar folder kerja.');
        const e = Gio.File.new_for_path(path).enumerate_children('standard::name,standard::type,standard::size', 0, null), out = [];
        for (let i; out.length < 500 && (i = e.next_file(null));) out.push(i.get_file_type() === Gio.FileType.DIRECTORY ? `${i.get_name()}/` : `${i.get_name()} (${i.get_size()} bita)`);
        return yes(out.sort().join('\n') || '(kosong)');
    }
    if (name === 'tampilkan_gambar') {
        if (!home) return no('Itu di luar folder kerja.');
        if (!PICTURE.test(path)) return no('Itu bukan berkas gambar.');
        const info = Gio.File.new_for_path(path).query_info('standard::size,standard::type', 0, cancel);
        if (info.get_file_type() !== Gio.FileType.REGULAR || info.get_size() > 30e6) return no('Gambarnya terlalu besar atau bukan berkas biasa.');
        try { return {ok: true, text: `Gambar ${short(path)} sudah tampil di percakapan. Kamu sendiri tidak melihatnya.`, show: picture(GLib.file_get_contents(path)[1])}; } catch { return no('Gambarnya tidak bisa dibaca.'); }
    }
    if (name === 'baca_berkas') {
        let skill = false;
        for (const s of home ? [] : skills.active) if (inside(path, await real(s.path))) { skill = true; break; }
        if (!home && !skill) return no('Itu di luar folder kerja.');
        if (SECRET.test(path) && await ctx.approve({title: 'Baca berkas ini?', detail: short(path), note: 'Isinya mungkin rahasia dan akan dikirim ke penyedia otak yang aktif.'}) === 'no') return refused;
        if (PICTURE.test(path)) {
            if (ctx.blind?.()) return no('Otak ini tidak bisa melihat gambar. Katakan ke pengguna bahwa tampilannya belum diperiksa.');
            const info = Gio.File.new_for_path(path).query_info('standard::size,standard::type', 0, cancel);
            if (info.get_file_type() !== Gio.FileType.REGULAR || info.get_size() > 30e6) return no('Gambarnya terlalu besar atau bukan berkas biasa.');
            try { return {ok: true, text: `Gambar ${short(path)} terlampir. Sebutkan dulu apa yang benar-benar terlihat, lalu bandingkan dengan yang seharusnya.`, image: picture(GLib.file_get_contents(path)[1])}; } catch { return no('Gambarnya tidak bisa dibaca.'); }
        }
        const lines = load(path).split('\n'), from = Math.max(1, args.mulai ?? 1), n = Math.max(1, args.jumlah ?? 400);
        const part = lines.slice(from - 1, from - 1 + n);
        return yes(clip(part.map((l, i) => `${from + i}\t${l}`).join('\n')) + (from - 1 + n < lines.length ? `\n(${lines.length} baris seluruhnya)` : ''));
    }
    if (!home || path === root) return no('Itu di luar folder kerja.');
    if (inside(path, `${root}/.git`)) return no('Isi folder .git tidak boleh diubah langsung.');
    const exists = GLib.file_test(path, GLib.FileTest.EXISTS);
    let body = args.isi, shown = args.isi;
    // Mengganti seluruh isi: yang diperlihatkan bedanya, bukan ribuan baris yang sama.
    if (name === 'tulis_berkas' && exists && (!(grant.edits || free) || SECRET.test(path))) {
        const d = await run(['diff', '-U2', '--', path, '-'], {ok: [0, 1], input: body}).catch(() => '');
        if (d) shown = d.split('\n').slice(2).join('\n').replace(/^-/gm, '− ').replace(/^\+/gm, '+ ');
    }
    if (name === 'ubah_berkas') {
        if (!exists) return no('Berkasnya tidak ada.');
        if (args.potongan !== undefined && args.potongan !== null && !Array.isArray(args.potongan)) return no('"potongan" harus berupa daftar.');
        // Sebagian model mengisi "lama" dan "baru" dengan teks kosong bila memakai "potongan".
        const many = args.potongan ?? [], list = args.lama || !many.length ? [args, ...many] : many;
        if (list.some(p => !p || typeof p !== 'object' || [p.lama, p.baru].some(t => t === undefined || t === null))) return no('Isi "lama" dan "baru", atau daftar "potongan" yang masing-masing berisi "lama" dan "baru".');
        const r = splices(load(path), list.map(p => ({lama: String(p.lama), baru: String(p.baru), semua: p.semua === true || p.semua === 'true'})));
        if (r.why) return no(SECRET.test(path) ? 'Teks lamanya tidak ditemukan.' : r.why); // isi berkas rahasia tidak ikut keluar lewat pesan kesalahan
        body = r.body;
        shown = r.parts.map(p => `${p.count > 1 ? `Di ${p.count} tempat:\n` : ''}${[...p.old.split('\n').map(l => `− ${l}`), ...p.fresh.split('\n').map(l => `+ ${l}`)].join('\n')}`).join('\n\n');
    }
    if (!(grant.edits || free) || SECRET.test(path)) {
        const said = await ctx.approve({title: `${exists ? name === 'ubah_berkas' ? 'Ubah' : 'Ganti seluruh isi' : 'Buat'} ${short(path)}?`, detail: shown, ...SECRET.test(path) ? {} : {lisan: [exists ? 'ubah' : 'buat', short(path)]}, always: 'Izinkan semua perubahan di tugas ini'});
        if (said === 'no') return refused;
        if (said === 'always') grant.edits = true;
    }
    ctx.begin();
    const undo = write(path, body, SECRET.test(path) ? null : ctx.backups); // isi berkas rahasia tidak disalin ke folder lain
    // Kesalahan sintaks langsung diberitahukan, supaya tidak baru ketahuan beberapa langkah kemudian. Berkasnya hanya diurai, tidak dijalankan.
    const lint = SECRET.test(path) ? null : linter(path, GLib.shell_quote, p => !!GLib.find_program_in_path(p));
    let wrong = '';
    if (lint) try { const r = await shell(lint, root, {cancel, inside: caged(), secs: 10}); if (r.code > 0 && r.code < 124 && !/Cannot use import statement|Unexpected token 'export'/.test(r.text)) wrong = `\nPERINGATAN: berkasnya sekarang salah sintaks. Perbaiki dulu:\n${r.text.trim().split('\n').filter(l => !/^\s*(File "<string>"|at |Node\.js|Traceback)/.test(l)).slice(-8).join('\n').slice(0, 800)}`; } catch (e) { if (cancel?.is_cancelled()) throw e; }
    return {ok: true, text: `${short(path)} tersimpan.${wrong}${await ctx.hooks?.edited(path, short(path), undo) ?? ''}`, undo};
}
