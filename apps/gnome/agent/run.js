// Menjalankan program luar: perintah yang sudah disetujui, dan alat bantu kecil.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

Gio._promisify(Gio.InputStream.prototype, 'read_bytes_async', 'read_bytes_finish');
Gio._promisify(Gio.Subprocess.prototype, 'wait_async', 'wait_finish');
Gio._promisify(Gio.Subprocess.prototype, 'communicate_utf8_async', 'communicate_utf8_finish');
export const sleep = ms => new Promise(r => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => { r(); return GLib.SOURCE_REMOVE; }));

// Perintah yang butuh hak administrator tidak pernah dijalankan; yang berisiko tidak boleh diizinkan permanen.
const ROOT = /(^|[\s;&|(`/])(sudo|su|pkexec|doas|run0)(\s|$)/;
const RISKY = /(^|[\s;&|(`/])(rm|rmdir|shred|dd|mkfs\S*|truncate|kill|pkill|killall|reboot|shutdown|systemctl|dnf|flatpak|curl|wget|ssh|scp|rsync|eval|chmod|chown|crontab|gh)(\s|$)|\bgit\s+(-\S+\s+)*(push|reset|clean|rebase|checkout|restore|branch\s+-D)\b|\b(npm|pnpm|yarn|pip3?|cargo)\s+(publish|install|i|add|uninstall)\b|\bnpx\b|\s-delete\b|\|\s*(ba|z)?sh\b/;
// Mengubah catatan git, yang tidak ikut dikembalikan /undo.
const HISTORY = /\bgit\b[^;&|\n]*\s(commit|merge|stash|pull|config|tag|rm|mv|cherry-pick|am|apply|switch|worktree|branch|update-ref|gc|remote|init)\b/;
export const history = c => HISTORY.test(c);
export const needsRoot = c => ROOT.test(c);
// sealed: terkurung tanpa jaringan. Mengunduh dan mematikan proses di sana tidak bisa berakibat apa-apa ke luar kurungannya.
export const risky = (c, sealed = false) => RISKY.test(sealed ? c.replace(/(^|[\s;&|(`/])(curl|wget|kill|pkill|killall)(?=\s)|\bnpx\b/g, '$1') : c);
// Menyebut berkas rahasia: isinya bisa ikut terkirim ke otak lewat keluarannya.
const PEEK = /(^|[\s'"=:/(<])(\.env\b|\.netrc|\.npmrc|id_(rsa|ed25519|ecdsa)|\.?credentials|secrets?\.)|\.(pem|key|p12|kdbx)\b/i;
export const peeks = c => PEEK.test(c);
// Nama berkas yang isinya kunci, sandi, atau sesi masuk.
export const SECRET = /(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|kdbx|ovpn)|id_(rsa|ed25519|ecdsa)[^/]*|\.?credentials(\.json)?|\.netrc|\.npmrc|auth\.json|secrets?\.[^/]+|client_secret[^/]*\.json|[^/]*(cookies?|credentials?|passwords?)[^/]*\.(txt|json|csv))$/i;
// Berkas rahasia di sebuah folder pribadi dan satu tingkat di bawahnya, untuk ditutup dari perintah yang berjalan di sana.
export function secrets(dir, deep = 1) {
    const out = [];
    try {
        const e = Gio.File.new_for_path(dir).enumerate_children('standard::name,standard::type', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null);
        for (let i; (i = e.next_file(null));) {
            const path = `${dir}/${i.get_name()}`, type = i.get_file_type();
            if (type === Gio.FileType.REGULAR && SECRET.test(path)) out.push(path);
            else if (type === Gio.FileType.DIRECTORY && deep > 0) out.push(...secrets(path, deep - 1));
        }
    } catch { /* folder yang tidak bisa dibaca juga tidak bisa dibaca perintahnya */ }
    return out;
}

// Ujung keluaran perintah yang masih berjalan. Disimpan sebagai bita: TextDecoder di GJS tidak bisa membaca sepotong-sepotong.
export class Tail {
    raw = new Uint8Array();
    constructor(keep = 20000) { this.keep = keep; }
    add(b) { const all = new Uint8Array(this.raw.length + b.length); all.set(this.raw); all.set(b, this.raw.length); this.raw = all.slice(-this.keep); }
    // Tanpa kode warna, dan baris kemajuan yang ditimpa-timpa hanya tampil yang terakhir.
    get text() { return new TextDecoder().decode(this.raw).replace(/\x1b\[[\d;?]*[A-Za-z]/g, '').replace(/[^\n]*\r(?=[^\r\n])/g, '').replace(/\r/g, ''); }
}

// Rahasia di lingkungan tidak ikut terbawa ke perintah yang diminta model.
export function launcher(cwd) {
    const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_MERGE});
    for (const v of GLib.listenv()) if (/KEY|TOKEN|SECRET|PASSW/i.test(v)) l.unsetenv(v);
    l.setenv('PYTHONUNBUFFERED', '1', true); // tanpa ini keluaran Python baru terlihat setelah selesai
    l.set_cwd(cwd);
    return l;
}

// Pengurung: seluruh komputer hanya bisa dibaca, kecuali folder kerja. Kunci, profil peramban, dan data Veno tidak terlihat.
// Tanpa net, perintahnya tidak punya jaringan sama sekali. Soket desktop juga tidak terlihat, jadi tidak ada jalan memutar.
const HIDE = ['.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker', '.password-store', '.mozilla', '.thunderbird', '.claude', '.codex', '.gemini', '.9router', '.config/gh', '.config/gcloud', '.config/mozilla', '.config/google-chrome', '.config/chromium', '.config/BraveSoftware', '.config/rclone',
    '.local/share/keyrings', '.local/share/veno', '.var/app', '.netrc', '.npmrc', '.pypirc', '.git-credentials', '.claude.json', '.bash_history', '.zsh_history'];
// Tautan simbolis diikuti, supaya yang ditutup adalah isi aslinya.
export function follow(p) { for (let i = 0; i < 9 && GLib.file_test(p, GLib.FileTest.IS_SYMLINK); i++) p = GLib.canonicalize_filename(GLib.file_read_link(p), GLib.path_get_dirname(p)); return p; }
const STORES = {npm_config_cache: 'npm', npm_config_store_dir: 'pnpm', YARN_CACHE_FOLDER: 'yarn', BUN_INSTALL_CACHE_DIR: 'bun', PIP_CACHE_DIR: 'pip', UV_CACHE_DIR: 'uv', CARGO_HOME: 'cargo', GOMODCACHE: 'go-mod', GOCACHE: 'go-build', DENO_DIR: 'deno'};
// Model dan peramban yang sudah pernah diunduh pengguna, supaya tidak diunduh ulang di dalam kurungan. Tokennya tidak ikut.
const MODELS = ['huggingface/hub', 'whisper', 'torch/hub', 'ms-playwright', 'puppeteer'], seeded = new Set();
// Salinannya berbagi isi dengan aslinya (reflink), jadi seketika dan tidak memakan tempat, tetapi mengubahnya tidak mengubah yang asli. Di sistem berkas tanpa reflink dilewati.
function seed(dir, home) {
    if (seeded.has(dir)) return;
    seeded.add(dir);
    for (const m of MODELS) {
        const from = `${home}/.cache/${m}`, to = `${dir}/${m}`;
        if (!GLib.file_test(from, GLib.FileTest.IS_DIR) || GLib.mkdir_with_parents(to, 0o700) !== 0) continue;
        try { GLib.spawn_sync(null, ['timeout', '20', 'cp', '-a', '--update=none', '--reflink=always', '--', `${from}/.`, to], null, GLib.SpawnFlags.SEARCH_PATH, null); } catch (e) { logError(e, 'Veno'); }
    }
}
// Paket yang diunduh disimpan per folder kerja, jadi paket jahat di satu proyek tidak bisa mengotori proyek lain. Yang sebulan tidak dipakai dibuang.
function pantry(cwd, net, home) {
    const base = `${home}/.cache/veno-paket`, name = GLib.compute_checksum_for_string(GLib.ChecksumType.SHA256, cwd, -1).slice(0, 24), dir = `${base}/${name}`;
    if (!GLib.file_test(dir, GLib.FileTest.IS_DIR)) {
        if (!net && !MODELS.some(m => GLib.file_test(`${home}/.cache/${m}`, GLib.FileTest.IS_DIR)) || GLib.mkdir_with_parents(dir, 0o700) !== 0) return null; // tanpa internet dan tanpa model tidak ada yang perlu disimpan
        try {
            const e = Gio.File.new_for_path(base).enumerate_children('standard::name,time::modified', Gio.FileQueryInfoFlags.NOFOLLOW_SYMLINKS, null), old = Date.now() / 1000 - 30 * 86400;
            for (let i; (i = e.next_file(null));) if (/^[0-9a-f]{24}$/.test(i.get_name()) && i.get_name() !== name && i.get_modification_date_time().to_unix() < old) Gio.Subprocess.new(['rm', '-rf', '--', `${base}/${i.get_name()}`], 0);
        } catch (e) { logError(e, 'Veno'); }
    }
    if (GLib.file_test(dir, GLib.FileTest.IS_SYMLINK)) return null;
    try { Gio.File.new_for_path(dir).set_attribute_uint64('time::modified', Math.floor(Date.now() / 1000), 0, null); } catch { /* hanya penanda umur */ }
    seed(dir, home);
    return dir;
}
export const caged = () => !!GLib.find_program_in_path('bwrap');
export function cage(command, cwd, net = false, home = GLib.get_home_dir(), hide = []) {
    const out = ['bwrap', '--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--tmpfs', '/var/tmp', '--tmpfs', '/run/user'];
    if (GLib.file_test(`${home}/.cache`, GLib.FileTest.IS_DIR)) { const store = pantry(cwd, net, home); out.push(...store ? ['--bind', store] : ['--tmpfs'], `${home}/.cache`); }
    // Penyimpanan paket bawaannya hanya bisa dibaca, jadi memasang paket memakai milik Veno sendiri.
    for (const [v, d] of Object.entries(STORES)) out.push('--setenv', v, `${home}/.cache/${d}`);
    for (const h of HIDE) { const p = follow(`${home}/${h}`); if (GLib.file_test(p, GLib.FileTest.IS_DIR)) out.push('--tmpfs', p); else if (GLib.file_test(p, GLib.FileTest.EXISTS)) out.push('--ro-bind', '/dev/null', p); }
    return [...out, '--bind', cwd, cwd, ...hide.flatMap(p => ['--ro-bind', '/dev/null', p]), '--chdir', cwd, '--unshare-user', '--unshare-pid', '--unshare-ipc', '--unshare-uts', ...net ? [] : ['--unshare-net'], '--die-with-parent', '--new-session', 'bash', '-c', command];
}

const HEAD = 6000, TAIL = 14000;
// Hasil: {code, text}. timeout menjalankan bash dalam grupnya sendiri, jadi menghentikannya menghentikan semua anaknya.
// inside: true berarti di dalam pengurung; net: boleh memakai jaringan; hide: berkas yang ditutup di dalam pengurung.
// tail: ikut menerima keluarannya selama berjalan; skip: menghentikan perintah ini saja, bukan tugasnya.
export async function shell(command, cwd, {secs = 120, cancel = null, inside = false, net = false, hide = [], tail = null, skip = null} = {}) {
    const l = launcher(cwd);
    if (inside) for (const v of ['DBUS_SESSION_BUS_ADDRESS', 'WAYLAND_DISPLAY', 'DISPLAY', 'SSH_AUTH_SOCK', 'XAUTHORITY']) l.unsetenv(v);
    const proc = l.spawnv(['timeout', '-k', '2', String(secs), ...inside ? cage(command, cwd, net, undefined, hide) : ['bash', '-c', command]]);
    const stop = cancel?.connect(() => proc.send_signal(15)), halt = skip?.connect(() => proc.send_signal(15)), pipe = proc.get_stdout_pipe(), end = new Gio.Cancellable();
    const parts = [];
    let total = 0, ended = false;
    const reading = (async () => {
        for (;;) {
            const b = (await pipe.read_bytes_async(65536, GLib.PRIORITY_DEFAULT, end)).toArray();
            if (!b.length) return;
            parts.push(b); total += b.length; tail?.add(b);
            if (total > 2e7) { proc.send_signal(15); return; }
        }
    })().catch(e => { if (!end.is_cancelled()) throw e; }).finally(() => { ended = true; });
    await proc.wait_async(null);
    for (let i = 0; i < 10 && !ended; i++) await sleep(50); // proses latar bisa menahan salurannya; jangan ditunggu
    end.cancel();
    await reading;
    if (stop) cancel.disconnect(stop);
    if (halt) skip.disconnect(halt);
    const all = new Uint8Array(total);
    let at = 0;
    for (const p of parts) { all.set(p, at); at += p.length; }
    const said = new TextDecoder().decode(all), cut = said.length - HEAD - TAIL, code = proc.get_if_exited() ? proc.get_exit_status() : -1;
    const text = cut > 0 ? `${said.slice(0, HEAD)}\n… ${cut} huruf dilewati …\n${said.slice(-TAIL)}` : said;
    // Dilihat dulu: "timeout" di sebagian distro memberi kode 124 juga saat dihentikan pengguna.
    return {code, text: skip?.is_cancelled() ? `${text}\n(Pengguna menghentikan perintah ini. Jangan diulang begitu saja; cari tahu kenapa lama, atau pakai cara lain.)` : code === 124 ? `${text}\n(dihentikan setelah ${secs} detik)` : text};
}

// Lingkungan tanpa rahasia dan tanpa pengaturan git yang menyelinap lewat variabel.
export const clean = () => Object.fromEntries(GLib.listenv().filter(v => !/KEY|TOKEN|SECRET|PASSW|^GIT_/i.test(v)).map(v => [v, GLib.getenv(v)]));

// Program tanpa shell. Hasil: teks keluarannya; gagal = kesalahan. env: menggantikan seluruh lingkungannya. whole: sertakan semua keluarannya di kesalahannya.
export async function run(argv, {cwd = GLib.get_home_dir(), ok = [0], env = null, input = null, whole = false} = {}) {
    const l = new Gio.SubprocessLauncher({flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE | (input === null ? 0 : Gio.SubprocessFlags.STDIN_PIPE)});
    l.set_cwd(cwd);
    if (env) l.set_environ(Object.entries(env).map(([k, v]) => `${k}=${v}`));
    const p = l.spawnv(argv), [out, err] = await p.communicate_utf8_async(input, null);
    if (!p.get_if_exited() || !ok.includes(p.get_exit_status())) throw new Error((whole ? `${out}\n${err}`.trim() : err.trim().split('\n').at(-1)) || `${argv[0]} gagal`);
    return out;
}
