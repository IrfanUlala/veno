// Pemeriksaan diri: keadaan komponen, dan kesalahan yang berulang di log. Kode biasa, tanpa model dan tanpa token.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {T} from './def.js';

Gio._promisify(Gio.SocketClient.prototype, 'connect_to_host_async', 'connect_to_host_finish');

const WHY = [['tidak tersambung', /tidak bisa menghubungi|tidak aktif|connection|network|offline/i], ['waktu habis', /timed? ?out|terlalu lama|dihentikan setelah/i], ['tidak ditemukan', /tidak ada|tidak ditemukan|not found|no such/i], ['tidak diizinkan', /permission|izin|denied|di luar folder/i], ['isian keliru', /isian|harus/i]];
// Jenis kesalahannya saja; teks aslinya bisa memuat hal pribadi.
export const reason = text => WHY.find(([, r]) => r.test(text))?.[0] ?? 'lain';

const MEANING = {berputar: 'Otaknya mengulang-ulang melihat layar yang sama tanpa hasil baru. Biasanya karena alat yang ia butuhkan tidak ada.', 'tidak tersambung': 'Server atau programnya tidak bisa dihubungi: belum menyala, alamatnya keliru, atau jaringannya putus.', 'waktu habis': 'Pekerjaannya tidak selesai dalam batas waktunya.', 'tidak ditemukan': 'Yang dituju tidak ada, misalnya berkas, program, atau unsur di layar.', 'tidak diizinkan': 'Ditolak karena izinnya kurang atau letaknya di luar folder yang boleh disentuh.', 'isian keliru': 'Otaknya memanggil alat dengan isian yang salah atau kurang.'};
export const meaning = sebab => MEANING[sebab] ?? 'Jenisnya tidak dikenali.';

// Kegagalan yang sama paling sedikit min kali dalam beberapa hari terakhir. Berputar tanpa hasil cukup sekali: satu kali saja sudah menghabiskan banyak token.
export function repeats(entries, {days = 7, min = 3, now = Date.now()} = {}) {
    const since = new Date(now - days * 864e5).toISOString(), all = new Map();
    for (const e of entries) {
        if (e.waktu < since || e.tahap !== 'selesai' && e.tahap !== 'tugas') continue;
        const alat = e.tahap === 'tugas' ? 'menyelesaikan tugas' : e.alat, bad = e.tahap === 'tugas' ? (e.hasil === 'terhenti' || e.sebab === 'berputar') && e.sebab : e.hasil === 'gagal' && e.kode === undefined;
        const key = `${alat}|${e.sebab ?? 'lain'}`, a = all.get(key) ?? {key, alat, sebab: e.sebab ?? 'lain', kali: 0, akhir: '', daftar: []};
        if (bad) all.set(key, {...a, kali: a.kali + 1, akhir: e.waktu, daftar: [...a.daftar, e]});
    }
    // Yang setelah itu berhasil tiga kali berturut-turut dianggap sudah pulih.
    // Tugas dinilai per otak, karena otak lain yang menjawab tidak membuktikan apa-apa. Berputar bukan soal sambungan, jadi tidak pulih dengan cara ini.
    const tasks = p => p.sebab !== 'berputar' && [...new Set(p.daftar.map(e => e.model))].every(m => { const last = p.daftar.findLast(e => e.model === m).waktu; return entries.filter(e => e.tahap === 'tugas' && e.model === m && e.waktu > last && /^(selesai|bertanya)$/.test(e.hasil)).length >= 3; });
    const well = p => p.daftar[0].tahap === 'tugas' ? tasks(p) : entries.filter(e => e.tahap === 'selesai' && e.alat === p.alat && e.waktu > p.akhir && e.hasil === 'berhasil').length >= 3;
    return [...all.values()].filter(p => p.kali >= (p.sebab === 'berputar' ? 1 : min) && !well(p)).sort((a, b) => b.kali - a.kali);
}

// Yang diabaikan pengguna baru muncul lagi bila bertambah parah.
export const known = (probs, settings) => { const skip = new Map(settings.get_strv('ignored-problems').map(l => { const i = l.lastIndexOf('\t'); return [l.slice(0, i), Number(l.slice(i + 1))]; })); return probs.filter(p => p.kali > (skip.get(p.key) ?? 0)); };

// Apakah ada yang menjawab di alamat itu. Hanya membuka sambungan; tidak ada yang dikirim.
export async function answers(url) {
    try {
        const u = GLib.Uri.parse(url, GLib.UriFlags.NONE), port = u.get_port() > 0 ? u.get_port() : u.get_scheme() === 'https' ? 443 : 80;
        (await new Gio.SocketClient({timeout: 3}).connect_to_host_async(u.get_host(), port, null)).close(null);
        return true;
    } catch { return false; }
}

const has = name => !!GLib.find_program_in_path(name);
// app: VenoWindow. Hasil: [{nama, ok, saran}]
export async function checkup(app) {
    const out = [], put = (nama, ok, saran = '') => out.push({nama, ok, saran: ok ? '' : saran}), lack = app.brainMissing?.();
    put('Tubuh di desktop', app.desktop.alive, 'Nyalakan ekstensi Veno, lalu keluar dan masuk lagi ke sesi.');
    if (app.desktop.alive) try { put('Versi tubuhnya', (await app.desktop.windows())[0]?.id !== undefined || !(await app.desktop.windows()).length, 'Ekstensinya versi lama. Keluar lalu masuk lagi ke sesi.'); } catch (e) { put('Versi tubuhnya', false, e.message); }
    put('Otak', !!app.active && !lack, app.active ? `${app.active.name}: ${lack}.` : 'Pilih otak di halaman Otak.');
    if (app.active?.url) put(`${app.active.name} menjawab`, await answers(app.urlOf(app.active)), 'Programnya belum menyala.');
    try { put('Pembaca isi jendela', Gio.DBus.session.call_sync('org.a11y.Bus', '/org/a11y/bus', 'org.freedesktop.DBus.Properties', 'Get', new GLib.Variant('(ss)', ['org.a11y.Status', 'IsEnabled']), null, 0, 2000, null).recursiveUnpack()[0], 'Menyala sendiri saat pertama kali dipakai. Aplikasi yang sudah terbuka perlu dibuka ulang.'); } catch { put('Pembaca isi jendela', false, 'Pasang at-spi2-core.'); }
    put('Pengurung perintah (bwrap)', has('bwrap'), 'Pasang bubblewrap supaya perintah terminal berjalan terkurung.');
    put('Pembaca PDF', has('pdftotext'), 'Pasang poppler-utils supaya PDF bisa dicari.');
    if (app.links) for (const s of app.links.state()) put(`Server ${s.name}`, !s.trouble, s.trouble ?? '');
    return out;
}
export const report = (parts, probs) => `${parts.map(p => `${p.ok ? 'Baik' : 'MASALAH'}: ${p.nama}${p.saran ? `. ${p.saran}` : ''}`).join('\n')}\n\n${probs.length ? `Kegagalan berulang seminggu terakhir:\n${probs.map(p => `- ${p.alat}: ${p.kali} kali, ${p.sebab}, terakhir ${p.akhir.slice(0, 10)}`).join('\n')}` : 'Tidak ada kegagalan berulang seminggu terakhir.'}`;

export const tools = ({app}) => app?.checkup ? [T('periksa_diri', 'Memeriksa keadaanmu sendiri: tubuh di desktop, otak, program pembantu, dan kegagalan yang berulang di log. Pakai bila pengguna bertanya kenapa sesuatu tidak jalan.')] : [];
export const say = {periksa_diri: () => 'Memeriksa diri'};
export const aim = {};
export const run = {periksa_diri: async (_a, {app, activity}, {yes}) => yes(report(await app.checkup(), repeats(activity?.list() ?? [])))};
