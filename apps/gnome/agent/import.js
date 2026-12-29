// Membawa percakapan Claude Code ke riwayat Veno, supaya bisa dibaca, dicari, dan dilanjutkan di sini. Aslinya tidak pernah diubah.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {folderProblem} from './tools.js';

Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
const HERE = GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0]);
export const claudeHome = () => `${GLib.getenv('CLAUDE_CONFIG_DIR') || `${GLib.get_home_dir()}/.claude`}/projects`;

async function ask(more, home) {
    const p = Gio.Subprocess.new(['timeout', '120', 'python3', '-I', `${HERE}/claude_history.py`], Gio.SubprocessFlags.STDIN_PIPE | Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE);
    const [out, err] = await p.communicate_utf8_async(JSON.stringify({rumah: home, ...more}), null);
    if (!p.get_successful()) throw new Error(`Riwayat Claude Code tidak terbaca: ${err.trim().split('\n').at(-1) || 'terlalu lama'}`);
    return out;
}

const idOf = id => `cc-${id}`;
// Hasil: [{id, judul, folder, waktu}], terbaru dulu.
export const sessions = async (home = claudeHome()) => JSON.parse(await ask({aksi: 'daftar'}, home)).sesi;

// Yang diimpor sebelum folder asalnya dicatat: dicari lagi di riwayat aslinya, supaya jelas milik proyek mana.
export async function relabel(chats, home = claudeHome()) {
    const lost = chats.heads().filter(c => c.mode === 'chat' && c.asal?.dari === 'claude-code' && c.asal.folder === undefined);
    if (!lost.length) return 0;
    const all = new Map((await sessions(home)).map(s => [idOf(s.id), s.folder]));
    for (const {id} of lost) { const c = chats.load(id); if (c) { c.asal.folder = all.get(id) ?? ''; chats.save(c, false); } }
    return lost.length;
}

// ids: sesi yang dibawa. Hasil: {baru, lama, ids}. lama: tidak ditimpa karena sama saja, atau sudah dilanjutkan di Veno.
export async function bring(chats, ids, home = claudeHome()) {
    const done = {baru: 0, lama: 0, ids: []};
    for (const line of (await ask({aksi: 'ambil', id: ids}, home)).split('\n').filter(Boolean)) {
        const s = JSON.parse(line), id = idOf(s.id), was = chats.load(id);
        if (!s.pesan.some(m => m.role === 'user')) continue;
        done.ids.push(id);
        if (was && (was.messages.length !== was.asal?.jumlah || was.asal.waktu >= s.waktu)) { done.lama++; continue; }
        // Folder yang sudah hilang atau terlalu luas tidak bisa menjadi folder kerja; percakapannya tetap bisa dibaca, dan asalnya dicatat.
        const work = !folderProblem(s.folder);
        chats.save({id, mode: work ? 'work' : 'chat', folder: work ? s.folder : '', title: s.judul, at: s.waktu, messages: s.pesan.map(m => m.role === 'assistant' ? {...m, calls: []} : m), asal: {dari: 'claude-code', waktu: s.waktu, jumlah: s.pesan.length, folder: s.folder}}, false);
        done.baru++;
    }
    return done;
}
