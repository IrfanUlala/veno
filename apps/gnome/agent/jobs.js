// Perintah yang terus berjalan, misalnya server pengembangan. Hidup sampai dihentikan atau Veno ditutup.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {N, S, T} from './def.js';
import {cage, caged, launcher, needsRoot, sleep} from './run.js';

Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
const MOST = 4, KEEP = 20000, jobs = new Map();
let last = 0;

export const tools = ({mode, settings}) => mode !== 'work' || !settings.get_boolean('allow-work') ? [] : [
    T('jalankan_latar', 'Menjalankan perintah yang terus berjalan di folder kerja, misalnya server pengembangan. Kembali setelah beberapa detik beserta keluaran awalnya; perintahnya tetap hidup. Pengguna menyetujuinya dulu. Untuk perintah yang selesai sendiri pakai "jalankan".', {perintah: S('Perintahnya'), alasan: S('Satu kalimat: untuk apa')}),
    T('lihat_latar', 'Melihat keluaran terbaru dan keadaan perintah dari jalankan_latar.', {nomor: N('Nomornya')}),
    T('hentikan_latar', 'Menghentikan perintah dari jalankan_latar. Hentikan yang sudah tidak diperlukan.', {nomor: N('Nomornya')}),
];
export const say = {jalankan_latar: a => `Menjalankan ${a.perintah} di latar`, lihat_latar: a => `Melihat perintah latar ${a.nomor}`, hentikan_latar: a => `Menghentikan perintah latar ${a.nomor}`};
export const aim = {lihat_latar: a => `nomor ${a.nomor}`, hentikan_latar: a => `nomor ${a.nomor}`};

const alive = () => [...jobs.values()].filter(j => j.code === null);
export const running = () => alive().length > 0;
const end = j => { if (j.code === null) { if (j.inside) j.proc.force_exit(); else j.proc.send_signal(15); } }; // mematikan pengurungnya mematikan semua isinya
export const stopAll = () => { for (const j of alive()) end(j); };
const state = j => `Nomor ${j.id}, ${j.code === null ? 'masih berjalan' : `sudah berhenti dengan kode ${j.code}`}: ${j.command}\n${j.text.slice(-8000).trim() || '(belum ada keluaran)'}`;

function start(command, root, inside) {
    const l = launcher(root);
    if (inside) for (const v of ['DBUS_SESSION_BUS_ADDRESS', 'WAYLAND_DISPLAY', 'DISPLAY', 'SSH_AUTH_SOCK', 'XAUTHORITY']) l.unsetenv(v);
    const proc = l.spawnv(inside ? cage(command, root, true) : ['timeout', '-k', '2', '43200', 'bash', '-c', command]), j = {id: ++last, command, root, inside, proc, text: '', code: null}, pipe = proc.get_stdout_pipe(), dec = new TextDecoder();
    (async () => {
        for (;;) {
            const b = (await pipe.read_bytes_async(65536, GLib.PRIORITY_DEFAULT, null)).toArray();
            if (!b.length) return;
            j.text = (j.text + dec.decode(b, {stream: true})).slice(-KEEP);
        }
    })().catch(() => {});
    proc.wait_async(null).then(() => { j.code = proc.get_if_exited() ? proc.get_exit_status() : -1; }, () => { j.code = -1; });
    jobs.set(j.id, j);
    return j;
}

export const run = {
    async jalankan_latar({perintah, alasan}, ctx, {no, refused, root}) {
        const cmd = perintah.trim(), inside = ctx.settings.get_boolean('sandbox') && caged();
        if (!cmd || cmd.includes('\0')) return no('Perintahnya kosong.');
        if (needsRoot(cmd)) return no('Perintah administrator (sudo dan sejenisnya) tidak pernah dijalankan. Minta pengguna menjalankannya sendiri.');
        const same = alive().find(j => j.command === cmd && j.root === root);
        if (same) return {ok: true, text: `Perintah itu sudah berjalan.\n${state(same)}`};
        if (alive().length >= MOST) return no(`Sudah ada ${MOST} perintah latar. Hentikan salah satunya dulu: ${alive().map(j => `${j.id} (${j.command})`).join(', ')}.`);
        // Jaringannya terbuka, karena tanpa itu servernya tidak bisa dibuka dari peramban. Karena itu selalu ditanyakan.
        if (await ctx.approve({title: 'Jalankan ini di latar?', detail: cmd, note: `${alasan ? `${alasan} ` : ''}Di ${root}. ${inside ? 'Terkurung: hanya folder itu yang bisa diubah, dengan internet.' : 'Tanpa pengurung: perintahnya berjalan dengan semua hak Anda.'} Berjalan sampai dihentikan atau Veno ditutup.`}) === 'no') return refused;
        ctx.begin();
        const j = start(cmd, root, inside);
        for (let i = 0; i < 16 && j.code === null; i++) { await sleep(250); if (ctx.cancel?.is_cancelled()) { end(j); ctx.cancel.set_error_if_cancelled(); } if (i >= 7 && j.text) break; }
        return {ok: j.code === null || j.code === 0, text: state(j)};
    },
    async lihat_latar({nomor}, _ctx, {yes, no, root}) { const j = jobs.get(nomor); return j?.root === root ? yes(state(j)) : no('Nomor itu tidak ada di folder kerja ini.'); },
    async hentikan_latar({nomor}, _ctx, {yes, no, root}) {
        const j = jobs.get(nomor);
        if (j?.root !== root) return no('Nomor itu tidak ada di folder kerja ini.');
        end(j);
        for (let i = 0; i < 30 && j.code === null; i++) await sleep(100);
        return j.code === null ? no('Perintahnya belum mau berhenti.') : yes(`Perintah latar ${nomor} sudah berhenti.`);
    },
};
