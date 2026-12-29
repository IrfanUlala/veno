// Jadwal: kapan sebuah permintaan dijalankan lagi. Berkasnya hanya bisa dibaca pemiliknya.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

export const REPEAT = {sekali: 'Sekali', harian: 'Setiap hari', 'hari kerja': 'Senin sampai Jumat', mingguan: 'Setiap minggu'};
const LATE = 12 * 3600; // yang terlewat lebih lama dari ini, misalnya karena laptop mati, tidak dijalankan lagi

// Waktu berikutnya setelah now (detik unix), atau null bila sudah tidak ada. date: YYYY-MM-DD.
export function nextRun({jam, ulang, tanggal = ''}, now) {
    const [h, m] = jam.split(':').map(Number), start = GLib.DateTime.new_from_unix_local(now), day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(tanggal);
    const first = day && GLib.DateTime.new_local(+day[1], +day[2], +day[3], h, m, 0);
    if (tanggal && !first) return null;
    if (ulang === 'sekali' && first) return first.to_unix() > now ? first.to_unix() : null;
    for (let i = 0; i < 9; i++) {
        const d = start.add_days(i), at = GLib.DateTime.new_local(d.get_year(), d.get_month(), d.get_day_of_month(), h, m, 0);
        if (!at || at.to_unix() <= now || ulang === 'hari kerja' && at.get_day_of_week() > 5 || ulang === 'mingguan' && first && at.get_day_of_week() !== first.get_day_of_week()) continue;
        return at.to_unix();
    }
    return null;
}

export class Schedule {
    constructor(path = null) {
        Object.assign(this, {path, items: [], watchers: new Set()});
        try { if (path) this.items = JSON.parse(new TextDecoder().decode(GLib.file_get_contents(path)[1])).filter(i => i.id && i.isi && REPEAT[i.ulang] && /^\d\d:\d\d$/.test(i.jam)); } catch { /* belum ada */ }
    }
    _save(items) {
        if (this.path) { GLib.mkdir_with_parents(GLib.path_get_dirname(this.path), 0o700); Gio.File.new_for_path(this.path).replace_contents(new TextEncoder().encode(JSON.stringify(items)), null, false, Gio.FileCreateFlags.PRIVATE | Gio.FileCreateFlags.REPLACE_DESTINATION, null); }
        this.items = items;
        for (const f of this.watchers) f();
    }
    // Hasil: jadwalnya, atau kesalahan yang bisa dibaca pengguna.
    add({isi, jam, ulang = 'sekali', tanggal = ''}, now = Date.now() / 1000) {
        const t = /^(\d{1,2})[:.](\d\d)$/.exec(String(jam).trim());
        if (!isi?.trim()) throw new Error('Isi jadwalnya kosong.');
        if (!t || t[1] > 23 || t[2] > 59) throw new Error('Jamnya harus seperti 07:30.');
        if (!REPEAT[ulang]) throw new Error('Pengulangannya tidak dikenal.');
        if (this.items.length >= 30) throw new Error('Jadwalnya sudah 30. Hapus dulu yang tidak dipakai.');
        const item = {id: GLib.uuid_string_random().slice(0, 8), isi: isi.trim().slice(0, 1000), jam: `${t[1].padStart(2, '0')}:${t[2]}`, ulang, tanggal};
        item.next = nextRun(item, now);
        if (!item.next) throw new Error('Waktu itu sudah lewat atau tanggalnya tidak sah.');
        this._save([...this.items, item]);
        return item;
    }
    remove(id) { this._save(this.items.filter(i => i.id !== id)); }
    // Yang waktunya tiba. Waktu berikutnya disimpan sebelum dijalankan, jadi tidak pernah berjalan dua kali.
    due(now = Date.now() / 1000) {
        const ready = this.items.filter(i => i.next && i.next <= now);
        if (ready.length) this._save(this.items.flatMap(i => { if (!ready.includes(i)) return [i]; const next = i.ulang === 'sekali' ? null : nextRun(i, now); return next ? [{...i, next}] : []; }));
        return ready.filter(i => now - i.next <= LATE);
    }
}
const DAYS = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
// Harinya disebut, karena "Senin sampai Jumat, 30/12" pernah dibaca model sebagai Jumat tanggal 30.
export function when(i) { const d = i.next && GLib.DateTime.new_from_unix_local(i.next); return `${REPEAT[i.ulang]} pukul ${i.jam}${d ? ` (berikutnya ${DAYS[d.get_day_of_week() - 1]} ${d.format('%d/%m/%Y')})` : ''}`; }
