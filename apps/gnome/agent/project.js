// Obrolan umum mendapat alat berkas dan terminal di sini: memilih folder kerja, atau pindah ke sebuah proyek untuk pekerjaan kode.
import GLib from 'gi://GLib';
import {S, T} from './def.js';
import {caged, run as command} from './run.js';

const known = ctx => ctx.app?.projects?.() ?? [];
// ctx.move hanya ada di jendela; Telegram dan tugas terjadwal punya caranya sendiri.
export const can = ({mode, settings, move, quiet}) => mode === 'chat' && !!move && !quiet && settings.get_boolean('allow-work');
// Boleh memakai alat berkas dan terminal: di proyek, atau di obrolan umum setelah foldernya disetujui.
export const local = ctx => ctx.mode === 'work' ? ctx.settings.get_boolean('allow-work') : can(ctx);
// Folder yang sedang dipakai obrolan umum: {root, edits, runs}. Izinnya hanya untuk folder itu, tidak ikut ke proyek.
export const desk = ctx => ctx.mode === 'chat' ? ctx.session?.desk ?? null : null;
const D = GLib.UserDirectory, PLACES = [[/^(downloads?|unduhan)$/i, D.DIRECTORY_DOWNLOAD], [/^(documents?|dokumen)$/i, D.DIRECTORY_DOCUMENTS], [/^(videos?)$/i, D.DIRECTORY_VIDEOS], [/^(pictures?|gambar)$/i, D.DIRECTORY_PICTURES], [/^(music|musik)$/i, D.DIRECTORY_MUSIC], [/^(desktop)$/i, D.DIRECTORY_DESKTOP]];

export const tools = ctx => !can(ctx) ? [] : [
    T('pakai_folder', 'Memilih folder tempat alat berkas dan "jalankan" (terminal) bekerja di obrolan ini. Panggil sekali sebelum memakainya, dan lagi bila perlu folder lain. Pilih folder tersempit yang memuat semua yang diperlukan. Pengguna menyetujuinya dulu.',
        {letak: S('Letak lengkap foldernya, misalnya "~/Downloads", atau nama umumnya: downloads, dokumen, video, gambar, musik, desktop')}),
    T('buka_proyek', `Memindahkan percakapan ini ke folder sebuah proyek, supaya kamu mendapat alat untuk membaca, mengubah, dan menjalankan kodenya. Proyek yang dikenal: ${known(ctx).map(p => p.name).join(', ') || '(belum ada)'}.${ctx.app?.source ? ` Kode dan tampilanmu sendiri ada di proyek "${ctx.app.source}".` : ''}`,
        {nama: S('Nama proyeknya, atau letak lengkap foldernya bila pengguna menyebutkannya')}),
];
export const say = {pakai_folder: a => `Bekerja di folder ${a.letak}`, buka_proyek: a => `Membuka proyek ${a.nama}`};
export const aim = {pakai_folder: a => GLib.path_get_basename(String(a.letak ?? '')), buka_proyek: a => GLib.path_get_basename(String(a.nama ?? ''))};

export const run = {
    async pakai_folder({letak}, ctx, {yes, no, refused, problem}) {
        if (!can(ctx)) return no('Alat berkas tidak tersedia di percakapan ini.');
        const want = letak.trim(), known = PLACES.find(([name]) => name.test(want)), named = known ? GLib.get_user_special_dir(known[1]) : want.replace(/^~(?=\/|$)/, GLib.get_home_dir());
        if (!named || !GLib.path_is_absolute(named)) return no('Sebutkan letak lengkap foldernya, diawali "~/" atau "/".');
        const root = (await command(['realpath', '-m', '--', named])).replace(/\n$/, ''), bad = problem(root);
        if (bad) return no(bad);
        if (/\/\./.test(root)) return no('Folder tersembunyi berisi pengaturan dan data aplikasi, jadi tidak dipakai dari obrolan umum.');
        const ready = `Folder kerjanya sekarang ${root}. Letak berkas relatif terhadapnya. Berkas yang tampak rahasia (kunci, cookie, kredensial) sengaja kosong di terminal.`;
        if (desk(ctx)?.root === root) return yes(ready);
        const closed = ctx.settings.get_boolean('sandbox') && caged();
        const said = await ctx.approve({title: 'Bekerja di folder ini?', detail: root, note: `Veno bisa melihat dan mengubah isinya tanpa bertanya lagi. ${closed ? 'Perintah terminal terkurung: hanya folder ini yang bisa diubah, tanpa internet.' : 'Perintah terminal berjalan tanpa pengurung, jadi masing-masing tetap ditanyakan.'} Perubahan oleh perintah terminal tidak bisa diurungkan. Menghapus dan memakai internet selalu ditanyakan lagi.`,
        });
        if (said === 'no') return refused;
        ctx.session.desk = {root, edits: true, runs: closed};
        return yes(ready);
    },
    async buka_proyek({nama}, ctx, {yes, no, refused, problem}) {
        if (!can(ctx)) return no('Percakapan ini tidak bisa dipindahkan ke proyek.');
        const want = nama.trim(), q = want.toLowerCase(), all = known(ctx), path = want.startsWith('~/') ? `${GLib.get_home_dir()}${want.slice(1)}` : want;
        const same = all.filter(p => p.name.toLowerCase() === q || p.root === path), near = same.length || !q || GLib.path_is_absolute(path) ? same : all.filter(p => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()));
        if (!GLib.path_is_absolute(path) && near.length !== 1) return no(`${near.length ? `Yang cocok lebih dari satu: ${near.map(p => p.name).join(', ')}` : `Tidak ada proyek bernama "${want}". Yang dikenal: ${all.map(p => p.name).join(', ') || '(belum ada)'}`}. Tanyakan kepada pengguna yang mana.`);
        const root = near.length === 1 ? near[0].root : GLib.canonicalize_filename(path, null), bad = problem(root);
        if (bad) return no(bad);
        if (await ctx.approve({title: `Lanjutkan di proyek ${GLib.path_get_basename(root)}?`, lisan: ['proyek', GLib.path_get_basename(root)], detail: root, note: 'Percakapan ini dipindahkan ke proyek itu, lalu Veno bisa membaca berkas di foldernya. Perintah dan perubahan tetap menunggu persetujuan Anda.'}) === 'no') return refused;
        ctx.move(root);
        return yes('Percakapan ini pindah ke proyek itu begitu jawabanmu selesai, dan pekerjaannya otomatis dilanjutkan di sana dengan alat berkas. Tutup sekarang dengan satu kalimat pendek; jangan memanggil alat lain.');
    },
};
