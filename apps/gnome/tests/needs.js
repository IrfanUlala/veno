// Tes penilaian kebutuhan dengan komputer karangan.
// gjs -m apps/gnome/tests/needs.js
import {exit} from 'system';
import {assess, installer, osRelease, verdict} from '../agent/needs.js';

let n = 0;
const eq = (a, b, m) => { n++; if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)}`); };
const ok = (v, m) => { n++; if (!v) throw new Error(m); };
const full = {os: {ID: 'fedora'}, desktop: 'GNOME', session: 'wayland', shell: '50.7', wants: ['50'], installed: true, enabled: true, alive: true, firefox: true, browser: 'Firefox', browserId: 'org.mozilla.firefox.desktop', atspi: true, fts: true, keyring: true, online: true, brain: 'Claude', lack: null, claude: true, bwrap: true, pdf: true, speech: true};
const see = more => { const g = assess({...full, ...more}); return {v: verdict(g), item: name => g.flatMap(x => x.items).find(i => i.name === name)}; };
try {
    eq(verdict(assess(full)), {ok: true, title: 'Kebutuhan utama terpenuhi', text: 'Tidak ada yang perlu dipasang.'}, 'lengkap');
    ok(assess(full).flatMap(g => g.items).every(i => i.state === 'baik' && !i.fix && !i.command), 'yang terpenuhi tanpa saran');
    let r = see({firefox: false, browser: 'Chrome', pdf: false});
    ok(r.v.ok && r.v.text === 'Boleh dilengkapi: Firefox, Pembaca PDF.' && r.item('Firefox').command === 'sudo dnf install firefox' && r.item('Firefox').now.includes('Chrome'), 'yang boleh dilengkapi tidak dianggap rusak');
    r = see({desktop: 'KDE', shell: '', alive: false}); ok(!r.v.ok && r.item('Desktop GNOME').now === 'Desktop ini KDE' && r.item('Desktop GNOME').fix.includes('tetap bisa mengobrol') && !r.item('Tubuh Veno di desktop'), 'desktop lain');
    r = see({shell: '51.0', alive: false}); ok(r.item('Versi GNOME').state === 'kurang' && r.item('Versi GNOME').now.includes('untuk GNOME 50'), 'versi GNOME tidak cocok');
    ok(see({alive: false, enabled: false}).item('Tubuh Veno di desktop').command === 'gnome-extensions enable symbiote@venoslime' && see({alive: false, installed: false}).item('Tubuh Veno di desktop').fix.includes('install-symbiote.sh') && see({alive: false}).item('Tubuh Veno di desktop').fix.startsWith('Keluar lalu masuk'), 'tubuh: tiga sebab yang berbeda');
    ok(see({brain: ''}).item('Otak yang dipilih').page === 'brain' && see({lack: 'kunci API belum diisi'}).item('Otak yang dipilih').now === 'Claude: kunci API belum diisi', 'otak');
    eq([['ubuntu', 'debian'], ['debian', ''], ['manjaro', 'arch'], ['opensuse-tumbleweed', 'opensuse suse'], ['nixos', '']].map(([ID, ID_LIKE]) => installer({ID, ID_LIKE}, 'firefox')), ['sudo apt install firefox', 'sudo apt install firefox-esr', 'sudo pacman -S firefox', 'sudo zypper install MozillaFirefox', null], 'perintah per distribusi');
    ok(see({os: {ID: 'nixos'}, bwrap: false}).item('Pengurung perintah').fix.includes('bubblewrap'), 'distribusi tidak dikenal: nama paketnya saja');
    eq(osRelease('ID=fedora\nNAME="Fedora Linux"\n# x\nID_LIKE=\'a b\''), {ID: 'fedora', NAME: 'Fedora Linux', ID_LIKE: 'a b'}, 'os-release');
    print(`${n} pemeriksaan kebutuhan lolos`);
} catch (e) { printerr(`${e}\n${e.stack}`); exit(1); }
