// Kebutuhan Veno di komputer ini: apa yang ada, apa yang kurang, akibatnya, dan cara melengkapinya. Hanya membaca; tidak memasang apa pun.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {run} from './run.js';

const EXT = 'symbiote@venoslime';
// Nama paket per keluarga distribusi. Yang tidak dikenal hanya diberi nama umumnya.
const FAMILY = [['dnf', /fedora|rhel|centos/, 'sudo dnf install'], ['apt', /debian|ubuntu/, 'sudo apt install'], ['pacman', /arch/, 'sudo pacman -S'], ['zypper', /suse/, 'sudo zypper install']];
const PACKAGES = {
    firefox: {dnf: 'firefox', apt: 'firefox', pacman: 'firefox', zypper: 'MozillaFirefox'},
    bwrap: {dnf: 'bubblewrap', apt: 'bubblewrap', pacman: 'bubblewrap', zypper: 'bubblewrap'},
    pdf: {dnf: 'poppler-utils', apt: 'poppler-utils', pacman: 'poppler', zypper: 'poppler-tools'},
    atspi: {dnf: 'python3-gobject at-spi2-core', apt: 'python3-gi gir1.2-atspi-2.0 at-spi2-core', pacman: 'python-gobject at-spi2-core', zypper: 'python3-gobject typelib-1_0-Atspi-2_0 at-spi2-core'},
    speech: {dnf: 'speech-dispatcher espeak-ng', apt: 'speech-dispatcher espeak-ng', pacman: 'speech-dispatcher espeak-ng', zypper: 'speech-dispatcher espeak-ng'},
    keyring: {dnf: 'gnome-keyring', apt: 'gnome-keyring', pacman: 'gnome-keyring', zypper: 'gnome-keyring'},
};
export function installer(os, what) {
    const id = `${os.ID ?? ''} ${os.ID_LIKE ?? ''}`.toLowerCase(), f = FAMILY.find(([, r]) => r.test(id));
    if (!f) return null;
    const name = what === 'firefox' && os.ID === 'debian' ? 'firefox-esr' : PACKAGES[what][f[0]];
    return `${f[2]} ${name}`;
}
export const osRelease = text => Object.fromEntries(text.split('\n').map(l => l.match(/^(\w+)=(["']?)(.*)\2$/)).filter(Boolean).map(m => [m[1], m[3]]));

const has = (...names) => names.some(p => GLib.find_program_in_path(p));
const bus = (name, path, iface, method, args) => new Promise(done => Gio.DBus.session.call(name, path, iface, method, args, null, Gio.DBusCallFlags.NO_AUTO_START, 3000, null, (c, r) => { try { done(c.call_finish(r).recursiveUnpack()); } catch { done(null); } }));
const works = async args => { try { return (await run(['timeout', '10', 'python3', '-I', '-c', args])).trim() === 'ok'; } catch { return false; } };

// Keadaan komputer ini, tanpa penilaian.
export async function gather(app) {
    let os = {}, wants = [];
    try { os = osRelease(new TextDecoder().decode(GLib.file_get_contents('/etc/os-release')[1])); } catch { /* bukan distribusi yang umum */ }
    const spots = [GLib.get_user_data_dir(), ...GLib.get_system_data_dirs()].map(d => `${d}/gnome-shell/extensions/${EXT}/metadata.json`), at = spots.find(p => GLib.file_test(p, GLib.FileTest.EXISTS));
    if (at) try { wants = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(at)[1]))['shell-version'] ?? []; } catch { /* rusak: dianggap tidak menyebut versi */ }
    const [shell, info, names, names2, atspi, fts] = await Promise.all([
        bus('org.gnome.Shell', '/org/gnome/Shell', 'org.freedesktop.DBus.Properties', 'Get', new GLib.Variant('(ss)', ['org.gnome.Shell', 'ShellVersion'])),
        bus('org.gnome.Shell', '/org/gnome/Shell', 'org.gnome.Shell.Extensions', 'GetExtensionInfo', new GLib.Variant('(s)', [EXT])),
        bus('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames', null), bus('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListActivatableNames', null),
        works('import gi\ngi.require_version("Atspi","2.0")\nfrom gi.repository import Atspi\nprint("ok")'), works('import sqlite3\nsqlite3.connect(":memory:").execute("create virtual table t using fts5(a)")\nprint("ok")')]);
    const apps = Gio.AppInfo.get_all().map(a => a.get_id() ?? ''), web = Gio.AppInfo.get_default_for_uri_scheme('https');
    return {
        os, desktop: GLib.getenv('XDG_CURRENT_DESKTOP') ?? '', session: GLib.getenv('XDG_SESSION_TYPE') ?? '', shell: shell?.[0] ?? '', wants, installed: !!at, enabled: info?.[0]?.state === 1, alive: app.desktop.alive,
        firefox: has('firefox', 'firefox-esr') || apps.some(a => /firefox/i.test(a)), browser: web?.get_display_name() ?? '', browserId: web?.get_id() ?? '', atspi, fts, keyring: [...names?.[0] ?? [], ...names2?.[0] ?? []].includes('org.freedesktop.secrets'),
        online: Gio.NetworkMonitor.get_default().network_available, brain: app.active?.name ?? '', lack: app.brainMissing(), claude: !!app.programs.claude, bwrap: has('bwrap'), pdf: has('pdftotext'), speech: has('spd-say', 'espeak-ng'),
    };
}

// Penilaian. state: 'baik', 'kurang' (ada bagian Veno yang tidak jalan), atau 'saran' (boleh tidak ada).
// why: gunanya. fix: cara melengkapi. command: perintah untuk disalin. page: halaman Veno yang mengaturnya.
export function assess(f) {
    const gnome = /gnome/i.test(f.desktop) || !!f.shell, fit = !f.wants.length || f.wants.includes(f.shell.split('.')[0]), get = what => { const c = installer(f.os, what); return c ? {command: c, fix: 'Salin perintahnya, lalu jalankan di terminal.'} : {fix: `Pasang lewat pengelola paket sistem Anda: ${PACKAGES[what].dnf}.`}; };
    const row = (name, ok, now, why, more = {}, need = true) => ({name, state: ok ? 'baik' : need ? 'kurang' : 'saran', now, why, ...ok ? {} : more});
    return [
        {title: 'Sistem', items: [
            row('Desktop GNOME', gnome, gnome ? `GNOME ${f.shell || '(versinya tidak terbaca)'}${f.session ? `, ${f.session}` : ''}` : `Desktop ini ${f.desktop || 'tidak dikenal'}`, 'Tubuh Veno, membuka dan memindah jendela, mengklik, mengetik, dan mengisi formulir berjalan lewat GNOME Shell.', {fix: 'Di desktop lain Veno tetap bisa mengobrol, mencari dan membaca web, mengingat, dan mengerjakan berkas di mode tugas. Untuk selebihnya, masuk ke sesi GNOME.'}),
            ...gnome ? [
                row('Versi GNOME', fit, fit ? `Cocok${f.wants.length ? ` dengan ekstensi Veno (GNOME ${f.wants.join(', ')})` : ''}` : `GNOME ${f.shell}, sedangkan ekstensi Veno untuk GNOME ${f.wants.join(', ')}`, 'Ekstensi GNOME hanya dimuat di versi yang didukungnya.', {fix: 'Tunggu pembaruan Veno untuk versi GNOME ini.'}),
                row('Tubuh Veno di desktop', f.alive, f.alive ? 'Aktif' : !f.installed ? 'Ekstensinya belum terpasang' : !f.enabled ? 'Terpasang, tetapi belum dinyalakan' : 'Menyala, tetapi belum menjawab', 'Tubuh ini juga tangan Veno: semua aksi di jendela lain lewat sini, termasuk persetujuan di layar dan tombol darurat.',
                    !f.installed ? {fix: 'Jalankan gnome-extension/install-symbiote.sh dari folder kode Veno, lalu keluar dan masuk lagi ke sesi.'} : !f.enabled ? {command: `gnome-extensions enable ${EXT}`, fix: 'Jalankan perintahnya di terminal. Bila belum muncul, keluar dan masuk lagi ke sesi.'} : {fix: 'Keluar lalu masuk lagi ke sesi.'}),
            ] : [],
            row('Penyimpan kunci', f.keyring, f.keyring ? 'Tersedia' : 'Tidak ada layanan keyring', 'Kunci API dan token disimpan di keyring sistem, bukan di berkas. Tidak perlu bila otaknya Claude Code.', get('keyring'), false),
            row('Internet', f.online, f.online ? 'Tersambung' : 'Tidak tersambung', 'Untuk otak yang berjalan di luar komputer ini dan untuk mencari di web.', {fix: 'Sambungkan komputer ini ke internet.'}),
        ]},
        {title: 'Otak', items: [
            row('Otak yang dipilih', !!f.brain && !f.lack, !f.brain ? 'Belum dipilih' : f.lack ? `${f.brain}: ${f.lack}` : f.brain, 'Tanpa otak Veno tidak bisa menjawab atau bekerja.', {fix: 'Pilih dan lengkapi salah satu di halaman Otak.', page: 'brain'}),
            row('Claude Code', f.claude, f.claude ? 'Terpasang' : 'Tidak ada', 'Cara termudah memakai Claude: cukup login, tanpa kunci API. Boleh tidak ada bila memakai otak lain.', {fix: 'Ikuti petunjuk pemasangan resminya di claude.com/claude-code, lalu login.'}, false),
        ]},
        {title: 'Memakai aplikasi lain', items: [
            row('Firefox', f.firefox, f.firefox ? `Terpasang${/firefox/i.test(f.browserId) ? ', peramban bawaan' : f.browser ? `. Peramban bawaannya ${f.browser}` : ''}` : f.browser ? `Belum terpasang. Yang ada: ${f.browser}` : 'Belum terpasang', 'Mengisi formulir web secara langsung baru diuji di Firefox. Di peramban lain hasilnya belum tentu sama.', get('firefox'), false),
            row('Pembaca isi jendela', f.atspi, f.atspi ? 'Siap' : 'python3-gobject atau at-spi2-core belum ada', 'Dipakai untuk mengetahui tombol, kolom, dan teks di jendela lain.', get('atspi')),
        ]},
        {title: 'Tambahan', items: [
            row('Pengurung perintah', f.bwrap, f.bwrap ? 'Terpasang' : 'bubblewrap belum ada', 'Perintah terminal di mode tugas dijalankan terkurung, sehingga tidak bisa menyentuh berkas di luar folder kerja.', get('bwrap'), false),
            row('Pencarian obrolan dan dokumen', f.fts, f.fts ? 'Siap' : 'SQLite di Python tidak mendukung FTS5', 'Untuk mencari di obrolan lama dan folder dokumen.', {fix: 'Pasang Python 3 dari paket resmi sistem Anda.'}, false),
            row('Pembaca PDF', f.pdf, f.pdf ? 'Terpasang' : 'poppler belum ada', 'Supaya isi PDF ikut bisa dicari.', get('pdf'), false),
            row('Suara', f.speech, f.speech ? 'Terpasang' : 'Mesin suara belum ada', 'Supaya Veno bisa membacakan jawabannya.', get('speech'), false),
        ]},
    ];
}
export const verdict = groups => {
    const all = groups.flatMap(g => g.items), bad = all.filter(i => i.state === 'kurang'), tip = all.filter(i => i.state === 'saran');
    return {ok: !bad.length, title: bad.length ? `${bad.length} kebutuhan belum terpenuhi` : 'Kebutuhan utama terpenuhi', text: bad.length ? `Yang perlu dibenahi: ${bad.map(i => i.name).join(', ')}.` : tip.length ? `Boleh dilengkapi: ${tip.map(i => i.name).join(', ')}.` : 'Tidak ada yang perlu dipasang.'};
};
