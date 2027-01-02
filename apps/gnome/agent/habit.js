// Kebiasaan: menyimpan cara kerja yang terbukti berhasil sebagai skill, dan menjadwalkan permintaan.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import {looksSecret} from '../store.js';
import {S, T} from './def.js';
import {REPEAT, when} from './schedule.js';

export const tools = ({app, quiet}) => [
    ...app?.skills?.own && !quiet ? [T('simpan_skill', 'Menyimpan cara kerja yang baru saja terbukti berhasil sebagai skill, supaya lain kali tidak perlu mencari caranya lagi. Tawarkan hanya untuk pekerjaan yang kemungkinan berulang, atau bila pengguna memintanya. Pengguna menyetujui isinya.',
        {nama: S('Nama pendek, huruf kecil dan tanda hubung'), kapan: S('Satu kalimat: kapan skill ini dipakai'), isi: S('Langkah-langkahnya dalam Markdown, termasuk hal yang ternyata tidak berhasil. Tanpa data pribadi')})] : [],
    ...app?.schedule && !quiet ? [T('jadwal', 'Membuat, melihat, atau menghapus permintaan yang dijalankan nanti saat Veno terbuka atau berjalan di latar. Saat itu pengguna tidak menonton, jadi aksi yang butuh persetujuan tidak akan dijalankan.',
        {aksi: S('"buat" wajib dengan isi, jam, dan ulang. "hapus" wajib dengan nomor. "lihat" tanpa isian lain', {enum: ['buat', 'lihat', 'hapus']}), isi: S('Permintaannya, lengkap dan bisa dipahami tanpa percakapan ini'), jam: S('Jam mulai, misalnya 07:30'), ulang: S('Pengulangannya', {enum: Object.keys(REPEAT)}),
            tanggal: S('YYYY-MM-DD. Untuk "sekali" di hari tertentu, atau contoh hari untuk "mingguan"'), nomor: S('Nomor jadwal dari aksi "lihat"')}, ['aksi'])] : [],
];
export const say = {simpan_skill: a => `Menyimpan skill ${a.nama}`, jadwal: a => a.aksi === 'buat' ? `Menjadwalkan "${a.isi}" pukul ${a.jam}` : a.aksi === 'hapus' ? `Menghapus jadwal nomor ${a.nomor}` : 'Melihat jadwal'};
export const aim = {simpan_skill: a => a.nama, jadwal: a => a.aksi === 'buat' ? `buat ${a.ulang} ${a.jam}` : a.aksi === 'hapus' ? `hapus ${a.nomor}` : a.aksi};
export const run = {
    async simpan_skill({nama, kapan, isi}, {app, work, approve, begin, settings}, {yes, no, refused}) {
        const id = nama.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40), dir = `${app.skills.own}/${id}`, path = `${dir}/SKILL.md`;
        if (!id || isi.trim().length < 40) return no('Nama atau isinya terlalu pendek untuk berguna.');
        if (work && !work.guard.worked) return no('Belum ada yang terbukti berhasil di giliran ini. Skill hanya dibuat dari cara yang sudah dicoba.');
        if (looksSecret(`${kapan} ${isi}`)) return no('Isinya tampak memuat kata sandi atau kunci.');
        const had = GLib.file_test(path, GLib.FileTest.EXISTS), old = had ? GLib.file_get_contents(path)[1] : null, text = `---\nname: ${id}\ndescription: ${kapan.replace(/\s+/g, ' ').trim().slice(0, 300)}\n---\n\n${isi.trim()}\n`;
        if (await approve({title: `${had ? 'Ganti' : 'Simpan'} skill "${id}"?`, detail: text, note: 'Veno akan membaca dan mengikutinya saat tugasnya cocok. Bisa dimatikan di halaman Kemampuan.'}) === 'no') return refused;
        begin();
        GLib.mkdir_with_parents(dir, 0o700); GLib.file_set_contents(path, text);
        const list = settings.get_strv('skills');
        if (!list.includes(id)) settings.set_strv('skills', [...list, id]);
        app.skills.rescan();
        return {...yes(`Skill "${id}" tersimpan dan aktif.`), undo: () => {
            if (had) GLib.file_set_contents(path, old); else { Gio.File.new_for_path(path).delete(null); GLib.rmdir(dir); settings.set_strv('skills', settings.get_strv('skills').filter(s => s !== id)); }
            app.skills.rescan();
        }};
    },
    async jadwal(args, {app, approve, begin}, {yes, no, refused}) {
        const {items} = app.schedule, lack = {buat: ['isi', 'jam', 'ulang'], hapus: ['nomor']}[args.aksi]?.filter(k => !String(args[k] ?? '').trim());
        if (lack?.length) return no(`Aksi "${args.aksi}" masih butuh isian: ${lack.join(', ')}.`);
        if (args.aksi === 'lihat') return yes(items.map((i, n) => `${n + 1}. ${when(i)}: ${i.isi}`).join('\n') || 'Belum ada jadwal.');
        if (args.aksi === 'hapus') {
            const i = items[Number(args.nomor) - 1];
            if (!i) return no('Nomor itu tidak ada.');
            begin(); app.schedule.remove(i.id);
            return {...yes(`Dihapus: ${i.isi}`), undo: () => app.schedule._save([...app.schedule.items, i])};
        }
        if (await approve({title: 'Buat jadwal ini?', detail: args.isi, note: `${REPEAT[args.ulang]}, pukul ${args.jam}${args.tanggal ? `, ${args.tanggal}` : ''}. Memakai otak yang aktif saat itu.`}) === 'no') return refused;
        begin();
        try { const i = app.schedule.add(args); return {...yes(`Terjadwal: ${when(i)}.${app.settings.get_boolean('background') ? '' : ' Jadwal hanya berjalan selama Veno terbuka; pengguna bisa menyalakan "Berjalan di latar" di halaman Aktivitas.'}`), undo: () => app.schedule.remove(i.id)}; } catch (e) { return no(e.message); }
    },
};
