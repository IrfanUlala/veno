// Memindahkan obrolan umum ke sebuah proyek, supaya permintaan tentang kode tidak berhenti karena alat berkasnya tidak ada.
import GLib from 'gi://GLib';
import {S, T} from './def.js';

const known = ctx => ctx.app?.projects?.() ?? [];
// ctx.move hanya ada di jendela; Telegram dan tugas terjadwal punya caranya sendiri.
export const can = ({mode, settings, move, quiet}) => mode === 'chat' && !!move && !quiet && settings.get_boolean('allow-work');

export const tools = ctx => !can(ctx) ? [] : [
    T('buka_proyek', `Memindahkan percakapan ini ke folder sebuah proyek, supaya kamu mendapat alat untuk membaca, mengubah, dan menjalankan kodenya. Proyek yang dikenal: ${known(ctx).map(p => p.name).join(', ') || '(belum ada)'}.${ctx.app?.source ? ` Kode dan tampilanmu sendiri ada di proyek "${ctx.app.source}".` : ''}`,
        {nama: S('Nama proyeknya, atau letak lengkap foldernya bila pengguna menyebutkannya')}),
];
export const say = {buka_proyek: a => `Membuka proyek ${a.nama}`};
export const aim = {buka_proyek: a => GLib.path_get_basename(String(a.nama ?? ''))};

export const run = {
    async buka_proyek({nama}, ctx, {yes, no, refused, problem}) {
        if (!can(ctx)) return no('Percakapan ini tidak bisa dipindahkan ke proyek.');
        const want = nama.trim(), q = want.toLowerCase(), all = known(ctx), path = want.startsWith('~/') ? `${GLib.get_home_dir()}${want.slice(1)}` : want;
        const same = all.filter(p => p.name.toLowerCase() === q || p.root === path), near = same.length || !q || GLib.path_is_absolute(path) ? same : all.filter(p => p.name.toLowerCase().includes(q) || q.includes(p.name.toLowerCase()));
        if (!GLib.path_is_absolute(path) && near.length !== 1) return no(`${near.length ? `Yang cocok lebih dari satu: ${near.map(p => p.name).join(', ')}` : `Tidak ada proyek bernama "${want}". Yang dikenal: ${all.map(p => p.name).join(', ') || '(belum ada)'}`}. Tanyakan kepada pengguna yang mana.`);
        const root = near.length === 1 ? near[0].root : GLib.canonicalize_filename(path, null), bad = problem(root);
        if (bad) return no(bad);
        if (await ctx.approve({title: `Lanjutkan di proyek ${GLib.path_get_basename(root)}?`, detail: root, note: 'Percakapan ini dipindahkan ke proyek itu, lalu Veno bisa membaca berkas di foldernya. Perintah dan perubahan tetap menunggu persetujuan Anda.'}) === 'no') return refused;
        ctx.move(root);
        return yes('Percakapan ini pindah ke proyek itu begitu jawabanmu selesai, dan pekerjaannya otomatis dilanjutkan di sana dengan alat berkas. Tutup sekarang dengan satu kalimat pendek; jangan memanggil alat lain.');
    },
};
