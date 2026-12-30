// Isi konteks sebuah percakapan: semua yang dibawa ke model bila pesan berikutnya dikirim sekarang.
import Gtk from 'gi://Gtk?version=4.0';
import Adw from 'gi://Adw?version=1';
import {homeOf, rootOf} from './projects.js';
import {short} from './agent/loop.js';
import {describe} from './agent/tools.js';
import {textRow} from './row.js';
import {pressed, sheet} from './sheet.js';

const MANY = 60, LONG = 20000; // pesan dan huruf yang ditampilkan, supaya dialognya tetap ringan
const PARTS = {
    proyek: ['Rangkuman dan catatan proyek', 'Beserta sesi terakhir di proyek ini'],
    petunjuk: ['Petunjuk proyek', 'AGENTS.md dan CLAUDE.md'],
    ingatan: ['Ingatan', 'Umum dan khusus proyek ini'],
    pelajaran: ['Pelajaran', 'Dari pekerjaan sebelumnya di proyek ini'],
    ringkasan: ['Ringkasan percakapan', 'Pengganti pesan lama yang sudah diringkas'],
    dasar: ['Petunjuk dasar Veno', 'Peran, aturan, dan cara kerja'],
    alat: ['Daftar alat', 'Yang bisa dipanggil modelnya'],
};

// Isinya baru dibuat saat dibuka.
function opened(title, subtitle, text) {
    const row = textRow(Adw.ExpanderRow, {title, subtitle, title_lines: 1, subtitle_lines: 1});
    let made = false;
    row.connect('notify::expanded', () => {
        if (made) return;
        made = true;
        const label = new Gtk.Label({label: text.length > LONG ? `${text.slice(0, LONG)}\n… (${text.length - LONG} huruf lagi tidak ditampilkan)` : text || '(kosong)', wrap: true, wrap_mode: 2, xalign: 0, selectable: true, margin_top: 10, margin_bottom: 10, margin_start: 12, margin_end: 12});
        row.add_row(new Gtk.ListBoxRow({child: label, activatable: false}));
    });
    return row;
}

// page: ChatPage
export function contextSheet(page) {
    const {app} = page, {chat} = page.shown, d = app.agent.load(chat), view = new Adw.PreferencesPage(), about = n => `sekitar ${short(n)} token`, home = homeOf(chat);
    const put = (title, description, rows) => { const g = new Adw.PreferencesGroup({title, description}); for (const r of rows) g.add(r); view.add(g); };
    const s = sheet('Konteks sesi ini', view), talk = d.pesan.reduce((n, m) => n + m.token, 0);
    s.dialog.content_width = 620; s.dialog.content_height = 680;

    const bar = new Gtk.ProgressBar({fraction: d.persen / 100, margin_top: 4, margin_bottom: 4});
    bar.update_property([Gtk.AccessibleProperty.LABEL], ['Penuhnya percakapan']);
    put(`Sekitar ${short(d.token)} token`, `Dibawa ke model setiap kali Anda mengirim pesan. Percakapannya ${d.persen}% dari batas sebelum diringkas otomatis. Hitungannya perkiraan.${app.active?.id === 'claude' ? ' Claude Code menyimpan sesinya sendiri, jadi yang sebenarnya bisa berbeda.' : ''}`, [bar]);

    const order = Object.keys(PARTS), parts = [...d.bagian].sort((a, b) => order.indexOf(a.jenis) - order.indexOf(b.jenis));
    put('Selalu dibawa', '', parts.map(b => opened(PARTS[b.jenis][0], `${about(b.token)} · ${PARTS[b.jenis][1]}`, b.teks)));

    const args = {}; for (const m of chat.messages) for (const q of m.calls ?? []) args[q.id] = q.args;
    const rows = d.pesan.slice(-MANY).map(m => {
        const calls = (m.calls ?? []).map(q => describe(q.name, q.args)), who = m.role === 'tool' ? describe(m.name, args[m.id]) : m.auto ? 'Pemeriksaan otomatis' : m.role === 'user' ? 'Anda' : 'Veno';
        const text = [m.text, calls.length ? `Memanggil alat:\n${calls.map(c => `- ${c}`).join('\n')}` : ''].filter(Boolean).join('\n\n');
        return opened(who.replace(/\s+/g, ' '), `${about(m.token)} · ${text.replace(/\s+/g, ' ').slice(0, 120)}`, text);
    });
    const notes = [d.pesan.length ? `${d.pesan.length} pesan, ${about(talk)}, termasuk hasil alat.` : 'Belum ada pesan.', d.pesan.length > MANY ? `Yang tampil ${MANY} terakhir.` : '', d.ringkas ? `${d.ringkas} pesan sebelumnya sudah diringkas.` : ''];
    put('Percakapan', notes.filter(Boolean).join(' '), rows);

    const more = [];
    if (d.pesan.some(m => m.role === 'assistant') && !page.shown.cancel) more.push(pressed('Ringkas percakapan ini', () => { s.close(); page.send({said: '/compact'}); }, {start_icon_name: 'view-refresh-symbolic'}));
    if (home && page.mode === 'work') more.push(pressed('Buka halaman proyek', () => { s.close(); app.showProject(rootOf(home)); }, {start_icon_name: 'folder-symbolic'}));
    if (more.length) put('', '', more);
    s.dialog.present(app.win);
    return {...s, view};
}
