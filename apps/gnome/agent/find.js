// Otak yang sudah ada di komputer ini: memindai, mengambil kunci yang dipilih, dan menyalakan 9router.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {getJson} from './http.js';
import {run, sleep} from './run.js';

const SCRIPT = `${GLib.path_get_dirname(GLib.filename_from_uri(import.meta.url)[0])}/detect.py`;

// {found: [{id, brain, title, detail, key, usable, running, suggest}], programs: {nama: letak}}
export const scan = async () => JSON.parse(await run(['python3', '-I', SCRIPT]));
// Kuncinya hanya lewat di memori, langsung ke keyring.
export const take = async id => (await run(['python3', '-I', SCRIPT, 'take', id])).trim();

// Hanya mendengarkan di komputer ini sendiri, tidak ke jaringan.
export async function startRouter(program, url) {
    const port = GLib.Uri.parse(url, GLib.UriFlags.NONE).get_port();
    const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDOUT_SILENCE | Gio.SubprocessFlags.STDERR_SILENCE});
    l.setenv('PATH', `${GLib.path_get_dirname(program)}:${GLib.getenv('PATH')}`, true); // node ada di folder yang sama
    l.set_cwd(GLib.get_home_dir());
    const proc = l.spawnv(['setsid', program, '--no-browser', '--skip-update', '--host', '127.0.0.1', '--port', String(port > 0 ? port : 20128)]);
    for (let i = 0; i < 40; i++) {
        await sleep(1000);
        try { await getJson(`${url}/models`, {}); return proc; } catch (e) { if (e.status) return proc; } // menjawab apa pun berarti sudah hidup
        if (proc.get_if_exited?.() && proc.get_identifier() === null) break;
    }
    throw new Error('9router tidak kunjung menyala. Coba jalankan sendiri di terminal: 9router');
}
