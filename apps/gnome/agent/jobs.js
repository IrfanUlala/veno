// Perintah yang terus berjalan, misalnya server pengembangan. Hidup sampai dihentikan atau Veno ditutup.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GdkPixbuf from 'gi://GdkPixbuf?version=2.0';
import {B, N, S, T} from './def.js';
import {shrink} from './screen.js';
import {Tail, cage, caged, launcher, needsRoot, peeks, risky, run as program, sleep} from './run.js';

Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
const MOST = 4, KEEP = 20000, READY = 45, jobs = new Map(); // READY: detik paling lama menunggu server siap
const SERVER = /\b(dev|studio|start|serve|server|preview|vite|runserver|http\.server|storybook)\b/i, LOCAL = /(https?):\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})(\/[\w.~/-]*)?/;
// Skrip server bawaan proyek, dan permintaan pengguna yang memang tentang menjalankannya.
const PLAIN = /^(npm|pnpm|yarn|bun)( run)? (dev|start|serve|preview|studio)( --)?( (-p|--port)[ =]\d+| (-H|--host|--hostname)[ =](127\.0\.0\.1|localhost))*$/, WANTED = /\b(dev|studio|server|localhost|pratinjau|preview|jalankan (web|website|situs|aplikasi|proyek|project))(nya)?\b/i;
const WIDTH = {lebar: 1280, ponsel: 390}, TALL = 1500, SNAP = 40; // TALL: tinggi satu potongan potret; SNAP: detik paling lama memotret
let last = 0;

export const tools = ({mode, settings}) => mode !== 'work' || !settings.get_boolean('allow-work') ? [] : [
    T('jalankan_latar', 'Menjalankan perintah yang terus berjalan di folder kerja, misalnya server pengembangan. Untuk server, kembalinya setelah alamatnya menjawab (paling lama sekitar satu menit), jadi tidak perlu menunggu dengan sleep atau memeriksa dengan curl. Pakai skrip proyeknya, misalnya "npm run dev". Untuk perintah yang selesai sendiri pakai "jalankan".', {perintah: S('Perintahnya'), alasan: S('Satu kalimat: untuk apa'), buka: B('true bila pengguna ingin melihatnya: halamannya langsung dibuka di perambannya begitu siap')}, ['perintah', 'alasan']),
    T('lihat_latar', 'Melihat keluaran terbaru dan keadaan perintah dari jalankan_latar, dan memeriksa apakah halamannya menjawab. Satu-satunya cara memeriksa servernya: "jalankan" tidak bisa menjangkau localhost.', {nomor: N('Nomornya'), halaman: S('Halaman yang diperiksa, misalnya "/tentang"; bawaan "/"')}, ['nomor']),
    T('lihat_halaman', 'Memotret halaman dari server jalankan_latar untuk memeriksa tampilannya, seutuhnya dari atas sampai bawah, tanpa menyentuh layar pengguna. Pakai ini, bukan menggulir peramban.', {nomor: N('Nomor perintah latarnya'), halaman: S('Halamannya, misalnya "/tentang"; bawaan "/"'), layar: S('Lebar layarnya, bawaan "lebar"', {enum: Object.keys(WIDTH)}), bagian: N('Potongan ke berapa dari atas, bawaan 1. Jumlah potongannya disebut di hasilnya')}, ['nomor']),
    T('hentikan_latar', 'Menghentikan perintah dari jalankan_latar. Hentikan yang sudah tidak diperlukan.', {nomor: N('Nomornya')}),
];
export const say = {jalankan_latar: a => `Menjalankan ${a.perintah} di latar`, lihat_latar: a => `Melihat perintah latar ${a.nomor}`, lihat_halaman: a => `Memotret halaman ${a.halaman || '/'}${a.layar === 'ponsel' ? ' di layar ponsel' : ''}`, hentikan_latar: a => `Menghentikan perintah latar ${a.nomor}`};
export const aim = {lihat_halaman: a => `nomor ${a.nomor}`, lihat_latar: a => `nomor ${a.nomor}`, hentikan_latar: a => `nomor ${a.nomor}`};

const alive = () => [...jobs.values()].filter(j => j.code === null);
// Untuk jendelanya: dipanggil setiap ada perintah latar yang mulai atau berhenti, dan daftar yang masih hidup.
export const hear = new Set();
const tell = () => { for (const f of hear) try { f(); } catch (e) { logError(e, 'Veno'); } };
export const list = () => alive().map(j => ({id: j.id, command: j.command, root: j.root, get text() { return said(j); }, get url() { const a = address(j); return a && a.base + a.page; }, stop: () => end(j)}));
export const running = () => alive().length > 0;
const end = j => { if (j.code === null) { if (j.inside) j.proc.force_exit(); else j.proc.send_signal(15); } }; // mematikan pengurungnya mematikan semua isinya
export const stopAll = () => { for (const j of alive()) end(j); };
const said = j => j.out.text;
const state = j => `Nomor ${j.id}, ${j.code === null ? 'masih berjalan' : `sudah berhenti dengan kode ${j.code}`}: ${j.command}\n${said(j).slice(-8000).trim() || '(belum ada keluaran)'}`;

// Alamat yang disebut servernya sendiri. Selalu dibuka lewat localhost, apa pun yang tertulis.
const address = j => { const m = LOCAL.exec(said(j)); return m && {base: `${m[1]}://localhost:${m[2]}`, page: m[3] ?? '/'}; };
// Diperiksa dari luar kurungan, karena perintah tanpa jaringan tidak bisa menjangkau localhost. Hasil: {code, text}; kode 0 = tidak menjawab.
async function probe(at, page = at.page, secs = 30) {
    try {
        const out = await program(['curl', '-sk', '-m', String(secs), '--max-filesize', '3000000', '-w', '\n%{http_code}', '--', at.base + page]), i = out.lastIndexOf('\n');
        return {code: Number(out.slice(i + 1)), text: out.slice(0, i)};
    } catch { return {code: 0, text: ''}; }
}
const verdict = (at, page, r) => !r.code ? `${at.base}${page} belum menjawab.` : `${at.base}${page} menjawab dengan kode ${r.code}.${r.code < 400 ? '' : ` Halamannya bermasalah:\n${r.text.replace(/<(script|style)[\s\S]*?<\/\1>|<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 1500)}`}`;
// Menunggu alamatnya muncul dan menjawab, lalu membukanya bila diminta. Hasil: keterangannya, atau kosong bila ini bukan server.
async function ready(j, open, ctx) {
    const wait = open || SERVER.test(j.command) ? READY * 4 : 16;
    let at = null;
    for (let i = 0; i < wait && j.code === null && !(at = address(j)); i++) { await sleep(250); if (ctx.cancel?.is_cancelled()) return ''; if (wait === 16 && i >= 7 && j.out.raw.length) break; }
    if (!at) return wait > 16 && j.code === null ? '\n\nServernya belum menyebut alamatnya. Lihat lagi nanti dengan "lihat_latar".' : '';
    let r = {code: 0};
    for (let i = 0; i < 20 && !r.code && j.code === null && !ctx.cancel?.is_cancelled(); i++) { r = await probe(at); if (!r.code) await sleep(500); }
    let text = `\n\n${verdict(at, at.page, r)}`;
    if (open && r.code) text += await ctx.desktop.openUrl(at.base + at.page).then(() => ' Halamannya sudah dibuka di peramban pengguna.', e => ` Perambannya tidak bisa dibuka: ${e.message}`);
    return text;
}

// Peramban tersembunyi dengan profil kosong, jadi akun dan riwayat pengguna tidak ikut. Hasil: letak gambarnya.
// Firefox memotret seutuh halamannya bila tingginya tidak disebut; Chrome hanya setinggi jendelanya.
const BROWSERS = [['firefox', (dir, wide, url) => ['--headless', '--no-remote', '--profile', `${dir}/profil`, `--window-size=${wide}`, '--screenshot', `${dir}/a.png`, url]],
    ...['google-chrome', 'chromium', 'chromium-browser'].map(name => [name, (dir, wide, url) => ['--headless=new', '--no-first-run', '--hide-scrollbars', `--user-data-dir=${dir}/profil`, `--window-size=${wide},2600`, '--virtual-time-budget=6000', `--screenshot=${dir}/a.png`, url]])];
async function snapshot(dir, url, wide) {
    const [name, args] = BROWSERS.find(([n]) => GLib.find_program_in_path(n)) ?? [];
    if (!name) throw new Error('Tidak ada Firefox atau Chrome untuk memotret halaman.');
    GLib.mkdir_with_parents(`${dir}/profil`, 0o700);
    await program(['timeout', '-k', '2', String(SNAP), 'nice', '-n', '10', name, ...args(dir, wide, url)], {ok: [0, 1, 124]});
    if (!GLib.file_test(`${dir}/a.png`, GLib.FileTest.IS_REGULAR)) throw new Error('Halamannya tidak bisa dipotret.');
    return `${dir}/a.png`;
}

function start(command, root, inside) {
    const l = launcher(root);
    if (inside) for (const v of ['DBUS_SESSION_BUS_ADDRESS', 'WAYLAND_DISPLAY', 'DISPLAY', 'SSH_AUTH_SOCK', 'XAUTHORITY']) l.unsetenv(v);
    const proc = l.spawnv(inside ? cage(command, root, true) : ['timeout', '-k', '2', '43200', 'bash', '-c', command]), j = {id: ++last, command, root, inside, proc, out: new Tail(KEEP), code: null}, pipe = proc.get_stdout_pipe();
    (async () => {
        for (;;) {
            const b = (await pipe.read_bytes_async(65536, GLib.PRIORITY_DEFAULT, null)).toArray();
            if (!b.length) return;
            j.out.add(b);
        }
    })().catch(e => logError(e, 'Veno'));
    proc.wait_async(null).then(() => { j.code = proc.get_if_exited() ? proc.get_exit_status() : -1; }, () => { j.code = -1; }).finally(tell);
    jobs.set(j.id, j); tell();
    return j;
}

export const run = {
    async jalankan_latar({perintah, alasan, buka = false}, ctx, {no, refused, root, free, loose}) {
        const cmd = perintah.trim(), inside = ctx.settings.get_boolean('sandbox') && caged();
        if (!cmd || cmd.includes('\0')) return no('Perintahnya kosong.');
        if (needsRoot(cmd)) return no('Perintah administrator (sudo dan sejenisnya) tidak pernah dijalankan. Minta pengguna menjalankannya sendiri.');
        const same = alive().find(j => j.command === cmd && j.root === root);
        if (same) return {ok: true, text: `Perintah itu sudah berjalan.\n${state(same)}${await ready(same, buka, ctx)}`};
        if (alive().length >= MOST) return no(`Sudah ada ${MOST} perintah latar. Hentikan salah satunya dulu: ${alive().map(j => `${j.id} (${j.command})`).join(', ')}.`);
        // Jaringannya terbuka, karena tanpa itu servernya tidak bisa dibuka dari peramban. Karena itu ditanyakan, kecuali skrip server proyek yang memang diminta pengguna,
        // atau perintah sama yang sudah ia setujui di percakapan ini.
        const agreed = ctx.session.servers ??= [], key = `${root}\t${cmd}`, calm = inside && !risky(cmd) && !peeks(cmd);
        if (!(calm && (loose || agreed.includes(key) || free && PLAIN.test(cmd) && WANTED.test(ctx.asked ?? ''))) && await ctx.approve({title: 'Jalankan ini di latar?', detail: cmd, note: `${alasan ? `${alasan} ` : ''}Di ${root}. ${inside ? 'Terkurung: hanya folder itu yang bisa diubah, dengan internet.' : 'Tanpa pengurung: perintahnya berjalan dengan semua hak Anda.'} Berjalan sampai dihentikan atau Veno ditutup.`}) === 'no') return refused;
        if (!agreed.includes(key)) agreed.push(key);
        ctx.begin();
        const j = start(cmd, root, inside);
        const news = await ready(j, buka, ctx);
        if (ctx.cancel?.is_cancelled()) { end(j); ctx.cancel.set_error_if_cancelled(); }
        return {ok: j.code === null || j.code === 0, text: state(j) + news};
    },
    async lihat_latar({nomor, halaman}, _ctx, {yes, no, root}) {
        const j = jobs.get(nomor), at = j?.root === root && j.code === null && address(j), page = halaman?.trim() || at?.page;
        if (j?.root !== root) return no('Nomor itu tidak ada di folder kerja ini.');
        if (at && !/^\/[^\s\\]*$/.test(page)) return no('Halamannya harus diawali "/", tanpa spasi.');
        return yes(state(j) + (at ? `\n\n${verdict(at, page, await probe(at, page))}` : ''));
    },
    async lihat_halaman({nomor, halaman, layar = 'lebar', bagian = 1}, ctx, {no, root}) {
        const j = jobs.get(nomor), at = j?.root === root && j.code === null && address(j), page = halaman?.trim() || at?.page;
        if (j?.root !== root) return no('Nomor itu tidak ada di folder kerja ini.');
        if (!at) return no('Perintah itu tidak sedang melayani halaman web.');
        if (!/^\/[^\s\\]*$/.test(page)) return no('Halamannya harus diawali "/", tanpa spasi.');
        if (ctx.blind?.()) return no('Otak ini tidak bisa melihat gambar. Periksa jawabannya dengan "lihat_latar" dan baca kodenya, lalu katakan ke pengguna bahwa tampilannya belum diperiksa.');
        const r = await probe(at, page);
        if (!r.code || r.code >= 400) return no(verdict(at, page, r));
        const dir = `${GLib.get_user_cache_dir()}/veno/potret-${GLib.uuid_string_random()}`; // bukan /tmp: Firefox dari Snap tidak bisa menulis ke sana
        if (GLib.mkdir_with_parents(dir, 0o700) !== 0) return no('Tidak ada tempat untuk potretnya.');
        try {
            const path = await snapshot(dir, at.base + page, WIDTH[layar]);
            ctx.cancel?.set_error_if_cancelled();
            const [, wide, high] = GdkPixbuf.Pixbuf.get_file_info(path), parts = Math.max(1, Math.ceil((high - 60) / TALL)), n = Math.max(1, Math.min(parts, bagian));
            const image = shrink(path, [0, (n - 1) * TALL, wide, Math.min(TALL, high - (n - 1) * TALL)]);
            return {ok: true, image, text: `Potret ${at.base}${page} di layar ${layar} (${wide}x${high}), potongan ${n} dari ${parts}, terlampir.${n < parts ? ` Lanjutkan dengan "bagian": ${n + 1}.` : ''} Sebutkan dulu apa yang benar-benar terlihat, lalu bandingkan dengan yang diminta. Bagian yang baru muncul saat digulir bisa tampak kosong di sini.`};
        } finally { program(['rm', '-rf', '--', dir]).catch(e => logError(e, 'Veno')); }
    },
    async hentikan_latar({nomor}, _ctx, {yes, no, root}) {
        const j = jobs.get(nomor);
        if (j?.root !== root) return no('Nomor itu tidak ada di folder kerja ini.');
        end(j);
        for (let i = 0; i < 30 && j.code === null; i++) await sleep(100);
        return j.code === null ? no('Perintahnya belum mau berhenti.') : yes(`Perintah latar ${nomor} sudah berhenti.`);
    },
};
